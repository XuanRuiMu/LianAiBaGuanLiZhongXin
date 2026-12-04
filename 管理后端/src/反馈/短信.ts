import { 渲染短信模板参数, type 反馈短信素材 } from '../配置/新反馈短信';

/**
 * 新反馈通知短信客户端。
 *
 * 阿里云短信的封装只有一份，在「和我恋爱吧」后端的 `services/短信.ts`；
 * 管理中心不复制签名算法与 AccessKey，只带内部令牌调它的内部接口，
 * 凭据与验签逻辑始终只有一处。
 */
export interface 短信通道配置 {
  内部地址: string;
  内部令牌: string;
  收件人: string[];
}

export interface 短信发送回执 {
  qing_qiu_id: string;
  ye_wu_id: string;
}

export type 短信失败类型 = '通道未就绪' | '可重试' | '不可重试';

export type 短信发送结果 =
  | { cheng_gong: true; hui_zhi: 短信发送回执 }
  | { cheng_gong: false; lei_xing: 短信失败类型; zhuang_tai: number; ti_shi: string };

const 请求路径 = '/nei-bu/duan-xin/tong-zhi';
const 超时毫秒 = 10000;

export function 短信通道完整(配置: 短信通道配置): boolean {
  return 配置.内部地址.trim().length > 0 && 配置.内部令牌.length > 0 && 配置.收件人.length > 0;
}

/** 缺少令牌、地址或收件人时列出缺什么，用于降级告警，绝不打印令牌本身 */
export function 短信通道缺失项(配置: 短信通道配置): string[] {
  const 缺失: string[] = [];
  if (配置.内部地址.trim().length === 0) 缺失.push('DUAN_XIN_NEI_BU_DI_ZHI');
  if (配置.内部令牌.length === 0) 缺失.push('INTERNAL_TOKEN');
  if (配置.收件人.length === 0) 缺失.push('DUAN_XIN_SHOU_JIAN_REN');
  return 缺失;
}

function 取状态码(响应: { ok: boolean; status: number }): number {
  return 响应.status;
}

export async function 发送反馈短信(
  配置: 短信通道配置,
  收件人: string,
  内容: 反馈短信素材,
): Promise<短信发送结果> {
  const 地址 = 配置.内部地址.replace(/\/+$/, '') + 请求路径;
  let 响应: Response;
  try {
    响应 = await fetch(地址, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-nei-bu-ling-pai': 配置.内部令牌,
      },
      body: JSON.stringify({
        shou_ji_hao: 收件人,
        mo_ban_can_shu: 渲染短信模板参数(内容),
      }),
      signal: AbortSignal.timeout(超时毫秒),
    });
  } catch (错误) {
    return {
      cheng_gong: false,
      lei_xing: '可重试',
      zhuang_tai: 0,
      ti_shi: `调用内部短信接口失败：${String(错误 instanceof Error ? 错误.message : 错误).slice(0, 200)}`,
    };
  }

  let 体: { cheng_gong?: boolean; ti_shi?: string; shu_ju?: { qing_qiu_id?: string; ye_wu_id?: string } } = {};
  try {
    体 = (await 响应.json()) as typeof 体;
  } catch {
    体 = {};
  }

  if (取状态码(响应) === 200 && 体.cheng_gong === true) {
    return {
      cheng_gong: true,
      hui_zhi: {
        qing_qiu_id: String(体.shu_ju?.qing_qiu_id ?? ''),
        ye_wu_id: String(体.shu_ju?.ye_wu_id ?? ''),
      },
    };
  }

  // 503 是通道未配置（缺签名/模板/凭据），重试没有意义，交给上层降级告警
  const 状态码 = 取状态码(响应);
  const 常见 = String(体.ti_shi ?? `内部短信接口返回 ${状态码}`).slice(0, 200);
  if (状态码 === 503) {
    return { cheng_gong: false, lei_xing: '通道未就绪', zhuang_tai: 状态码, ti_shi: 常见 };
  }
  if (状态码 === 0 || 状态码 === 502 || 状态码 === 504 || 状态码 >= 500) {
    return { cheng_gong: false, lei_xing: '可重试', zhuang_tai: 状态码, ti_shi: 常见 };
  }
  return { cheng_gong: false, lei_xing: '不可重试', zhuang_tai: 状态码, ti_shi: 常见 };
}

/** 日志与去重键只出现掩码号，绝不写完整手机号（规则14/15） */
export function 收件人掩码(手机号: string): string {
  const 规整 = String(手机号 ?? '').trim();
  if (/^1[3-9]\d{9}$/.test(规整)) {
    return `${规整.slice(0, 3)}****${规整.slice(7)}`;
  }
  const 匹配 = /^\+(\d{1,4})(\d*)$/.exec(规整);
  if (匹配 === null) {
    return '';
  }
  const 尾 = 匹配[2];
  return `+${匹配[1]}${'*'.repeat(4)}${尾.slice(-4)}`;
}
