import crypto from 'node:crypto';
import type { 查询池 } from '../数据库';
import type { 缓存客户端 } from '../缓存';
import { 日志 } from '../日志';
import { 反馈产品表, 生成反馈直达链接, type 反馈产品 } from './产品注册表';
import { 扫描新反馈, type 新反馈候选 } from './统一反馈';
import {
  收件人掩码,
  发送反馈短信,
  短信通道完整,
  短信通道缺失项,
  type 短信通道配置,
  type 短信发送结果,
} from './短信';
import type { 反馈短信素材 } from '../配置/新反馈短信';

/**
 * 通知方式：
 * - `ri-zhi`（默认）：本账号是个人主体、没有短信资质，通知固定降级为分级日志，
 *   新反馈在管理端仍以「待处理」徽标与计数呈现；不假发、不抛错、不阻断反馈功能。
 * - `duan-xin`：企业主体补齐资质/签名/模板后才启用，代码不用改，只换这个开关。
 */
export type 通知方式 = 'ri-zhi' | 'duan-xin';

export interface 轮询选项 {
  池: 查询池;
  缓存: 缓存客户端;
  短信配置: 短信通道配置;
  公网地址: string;
  间隔毫秒: number;
  通知方式: 通知方式;
}

const 游标前缀 = 'guan_li_fan_kui_you_biao:';
const 去重前缀 = 'guan_li_fan_kui_tong_zhi:';
const 单次上限 = 20;
const 已见上限 = 500;
/** 单条反馈对单个收件人的发送尝试上限：1 次首发 + 2 次重试，超过就落失败、不再纠缠 */
const 重试上限 = 3;
const 退避毫秒 = [800, 2400];
const 去重存活秒 = 7 * 24 * 60 * 60;
/** 失败标记只留 24 小时：够排障，又不至于让一次抖动永久堵住这条反馈 */
const 失败存活秒 = 24 * 60 * 60;

const 已见 = new Set<string>();

function 记录已见(键: string): void {
  if (已见.size >= 已见上限) {
    const 最旧 = 已见.values().next().value;
    if (最旧 !== undefined) {
      已见.delete(最旧);
    }
  }
  已见.add(键);
}

function 毫秒文本(毫秒: number): string {
  return new Date(毫秒).toISOString();
}

function 等待(毫秒: number): Promise<void> {
  return new Promise((解析) => setTimeout(解析, 毫秒));
}

/** 收件人指纹：键里只放摘要，既避免掩码撞车，又不把完整号码写进 Redis */
function 收件人指纹(收件人: string): string {
  return crypto.createHash('sha256').update(String(收件人).trim(), 'utf8').digest('hex').slice(0, 12);
}

/** 同一产品同一条反馈对同一个收件人只通知一次；键落 Redis，进程重启也不会重复发 */
function 去重键(产品: 反馈产品, 编号: string, 收件人: string): string {
  return `${去重前缀}${产品.标识}:${编号}:${收件人指纹(收件人)}`;
}

function 组装素材(选项: 轮询选项, 产品: 反馈产品, 项: 新反馈候选): 反馈短信素材 {
  return {
    产品名称: 产品.名称,
    编号: 项.编号,
    提交时间: 项.提交时间,
    分类: 项.分类,
    正文: 项.内容,
    链接: 生成反馈直达链接(选项.公网地址, 产品.标识, 项.编号),
  };
}

interface 发送汇总 {
  cheng_gong: boolean
  qing_qiu_id: string
  失败原因: string
  失败类型: string
}

async function 带重试发送(
  选项: 轮询选项,
  收件人: string,
  素材: 反馈短信素材,
  产品: 反馈产品,
  编号: string,
): Promise<发送汇总> {
  let 最后: 短信发送结果 = {
    cheng_gong: false,
    lei_xing: '不可重试',
    zhuang_tai: 0,
    ti_shi: '未发起发送',
  };
  for (let 次 = 1; 次 <= 重试上限; 次 += 1) {
    最后 = await 发送反馈短信(选项.短信配置, 收件人, 素材);
    if (最后.cheng_gong) {
      return { cheng_gong: true, qing_qiu_id: 最后.hui_zhi.qing_qiu_id, 失败原因: '', 失败类型: '' };
    }
    const 可再试 = 最后.lei_xing === '可重试' && 次 < 重试上限;
    if (!可再试) {
      break;
    }
    日志.警告('新反馈通知', '新反馈短信发送失败，按上限重试', {
      产品: 产品.标识,
      反馈编号: 编号,
      收件人: 收件人掩码(收件人),
      第几次: 次,
      上限: 重试上限,
      错误: 最后.ti_shi,
    });
    await 等待(退避毫秒[次 - 1] ?? 退避毫秒[退避毫秒.length - 1]);
  }
  return {
    cheng_gong: false,
    qing_qiu_id: '',
    失败原因: 最后.ti_shi,
    失败类型: 最后.lei_xing,
  };
}

export async function 扫描一轮(选项: 轮询选项): Promise<number> {
  const 开始毫秒 = Date.now();
  const 起始时间 = 毫秒文本(开始毫秒 - 2000);
  const 通道 =
    选项.通知方式 !== 'duan-xin'
      ? { jiu_xu: false, 缺失: [] as string[] }
      : 短信通道完整(选项.短信配置)
        ? { jiu_xu: true, 缺失: [] as string[] }
        : { jiu_xu: false, 缺失: 短信通道缺失项(选项.短信配置) };
  let 发出数 = 0;

  for (const 产品 of 反馈产品表) {
    const 游标键 = `${游标前缀}${产品.标识}`;
    let 上次: string | null;
    try {
      上次 = await 选项.缓存.get(游标键);
    } catch (错误) {
      日志.警告('新反馈轮询', '读取游标失败，本轮跳过', {
        产品: 产品.标识,
        错误: 错误 instanceof Error ? 错误.message : String(错误),
      });
      continue;
    }
    if (上次 === null) {
      await 选项.缓存.set(游标键, 起始时间, 0).catch(() => undefined);
      continue;
    }

    let 候选: 新反馈候选[];
    try {
      候选 = await 扫描新反馈(选项.池, 产品, 上次, 单次上限);
    } catch (错误) {
      日志.警告('新反馈轮询', '扫描新反馈失败，下轮重试', {
        产品: 产品.标识,
        错误: 错误 instanceof Error ? 错误.message : String(错误),
      });
      continue;
    }

    const 新项 = 候选.filter((项) => 项.编号.length > 0 && !已见.has(`${产品.标识}:${项.编号}`));
    if (新项.length > 0 && !通道.jiu_xu) {
      // 降级也要吭声：说清是什么方式、影响多少条，绝不假装发成功
      日志.警告('新反馈通知', '新反馈通知降级为只写日志，管理员不会收到短信', {
        级别: '告警',
        通知方式: 选项.通知方式,
        缺失配置: 通道.缺失,
        产品: 产品.标识,
        数量: 新项.length,
      });
    }

    for (const 项 of 新项) {
      const 素材 = 组装素材(选项, 产品, 项);
      if (!通道.jiu_xu) {
        日志.信息('新反馈通知', '新反馈已记账（仅日志，不发短信）', {
          通知方式: 选项.通知方式,
          产品: 产品.标识,
          反馈编号: 项.编号,
          分类: 项.分类,
          提交时间: 项.提交时间,
          直达链接: 素材.链接,
        });
        记录已见(`${产品.标识}:${项.编号}`);
        continue;
      }

      for (const 收件人 of 选项.短信配置.收件人) {
        const 键 = 去重键(产品, 项.编号, 收件人);
        let 抢到: boolean;
        try {
          抢到 = await 选项.缓存.setNx(键, '发送中', 去重存活秒);
        } catch (错误) {
          日志.警告('新反馈通知', '去重键写入失败，本轮跳过该收件人', {
            产品: 产品.标识,
            反馈编号: 项.编号,
            收件人: 收件人掩码(收件人),
            错误: 错误 instanceof Error ? 错误.message : String(错误),
          });
          continue;
        }
        if (!抢到) {
          日志.信息('新反馈通知', '该反馈对此收件人已通知过，跳过', {
            产品: 产品.标识,
            反馈编号: 项.编号,
            收件人: 收件人掩码(收件人),
          });
          continue;
        }

        const 汇总 = await 带重试发送(选项, 收件人, 素材, 产品, 项.编号);
        if (汇总.cheng_gong) {
          发出数 += 1;
          await 选项.缓存.set(键, `已发出:${汇总.qing_qiu_id}`, 去重存活秒).catch(() => undefined);
          日志.信息('新反馈通知', '新反馈短信已发出', {
            产品: 产品.标识,
            反馈编号: 项.编号,
            收件人: 收件人掩码(收件人),
            请求编号: 汇总.qing_qiu_id,
          });
          continue;
        }

        await 选项.缓存
          .set(键, `发送失败:${汇总.失败类型}:${汇总.失败原因.slice(0, 80)}`, 失败存活秒)
          .catch(() => undefined);
        if (汇总.失败类型 === '通道未就绪') {
          日志.警告('新反馈通知', '短信通道在发送方未就绪，反馈未能通知到管理员', {
            级别: '告警',
            产品: 产品.标识,
            反馈编号: 项.编号,
            收件人: 收件人掩码(收件人),
            错误: 汇总.失败原因,
          });
        } else {
          日志.错误('新反馈通知', '新反馈短信重试耗尽，放弃本条', {
            产品: 产品.标识,
            反馈编号: 项.编号,
            收件人: 收件人掩码(收件人),
            尝试次数: 重试上限,
            错误: 汇总.失败原因,
          });
        }
      }
      记录已见(`${产品.标识}:${项.编号}`);
    }

    await 选项.缓存.set(游标键, 起始时间, 0).catch(() => undefined);
  }
  return 发出数;
}

export function 启动新反馈轮询(选项: 轮询选项): () => void {
  let 停止 = false;
  let 定时器: ReturnType<typeof setTimeout> | null = null;

  const 排下一轮 = (): void => {
    if (停止) {
      return;
    }
    定时器 = setTimeout(() => {
      void 跑一轮();
    }, 选项.间隔毫秒);
  };

  const 跑一轮 = async (): Promise<void> => {
    if (停止) {
      return;
    }
    try {
      await 扫描一轮(选项);
    } catch (错误) {
      日志.错误('新反馈轮询', '轮询异常', { 错误: 错误 instanceof Error ? 错误.message : String(错误) });
    }
    const 定时 = 定时器;
    if (定时 !== null) {
      clearTimeout(定时);
    }
    排下一轮();
  };

  const 通道就绪 = 选项.通知方式 === 'duan-xin' && 短信通道完整(选项.短信配置);
  日志.信息('新反馈轮询', '新反馈轮询已启动', {
    间隔秒: Math.round(选项.间隔毫秒 / 1000),
    通知方式: 选项.通知方式,
    短信通道: 通道就绪 ? '已配置' : '未启用',
    收件人数: 选项.短信配置.收件人.length,
  });
  if (选项.通知方式 !== 'duan-xin') {
    日志.警告('新反馈通知', '本账号无短信资质，新反馈只写日志并在管理端以待处理呈现', {
      级别: '告警',
      通知方式: 选项.通知方式,
    });
  }
  定时器 = setTimeout(() => {
    void 跑一轮();
  }, 3000);
  return () => {
    停止 = true;
    if (定时器 !== null) {
      clearTimeout(定时器);
      定时器 = null;
    }
  };
}
