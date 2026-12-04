import type { 查询池 } from '../数据库';
import type { 缓存客户端 } from '../缓存';
import { 日志 } from '../日志';
import { 反馈产品表, 生成反馈直达链接 } from './产品注册表';
import { 扫描新反馈 } from './统一反馈';
import { 发送反馈邮件, 邮件配置完整, type 邮件配置 } from './邮件';

export interface 轮询选项 {
  池: 查询池;
  缓存: 缓存客户端;
  邮件配置: 邮件配置;
  公网地址: string;
  间隔毫秒: number;
}

const 游标前缀 = 'guan_li_fan_kui_you_biao:';
const 单次上限 = 20;
const 已见上限 = 500;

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

export async function 扫描一轮(选项: 轮询选项): Promise<number> {
  const 开始毫秒 = Date.now();
  const 起始时间 = 毫秒文本(开始毫秒 - 2000);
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
    let 候选;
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
    if (新项.length > 0 && !邮件配置完整(选项.邮件配置)) {
      日志.警告('新反馈轮询', '检测到新反馈但邮件通道未配置，先记账不外发', {
        产品: 产品.标识,
        数量: 新项.length,
      });
    }
    for (const 项 of 新项) {
      if (邮件配置完整(选项.邮件配置)) {
        try {
          await 发送反馈邮件(选项.邮件配置, {
            产品名称: 产品.名称,
            编号: 项.编号,
            提交时间: 项.提交时间,
            分类: 项.分类,
            正文: 项.内容,
            链接: 生成反馈直达链接(选项.公网地址, 产品.标识, 项.编号),
          });
          发出数 += 1;
          日志.信息('新反馈轮询', '新反馈邮件已发出', { 产品: 产品.标识, 反馈编号: 项.编号 });
        } catch (错误) {
          日志.错误('新反馈轮询', '新反馈邮件发送失败', {
            产品: 产品.标识,
            反馈编号: 项.编号,
            错误: 错误 instanceof Error ? 错误.message : String(错误),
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

  日志.信息('新反馈轮询', '新反馈邮件轮询已启动', {
    间隔秒: Math.round(选项.间隔毫秒 / 1000),
    邮件通道: 邮件配置完整(选项.邮件配置) ? '已配置' : '未配置',
  });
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
