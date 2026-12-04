import { 创建前端错误, 解析包络, 请求实例, 前端错误码, type 分页信息, type 响应包装 } from './请求';
import { 通用文案 } from '../文案/通用';

export type 反馈行 = Record<string, unknown>;

export type 反馈查询 = {
  chan_pin?: string;
  fan_kui_zhuang_tai?: string;
  guan_jian_ci?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
  ye_ma?: number;
  mei_ye_tiao_shu?: number;
};

export type 反馈列表结果 = {
  行: 反馈行[];
  分页?: 分页信息;
};

export type 反馈产品项 = {
  标识: string;
  名称: string;
  通知方式: string;
};

export type 反馈历史项 = {
  动作: string;
  目标状态: string | null;
  回复内容: string | null;
  管理员ID: string | null;
  创建时间: string;
};

export type 反馈详情行 = 反馈行 & {
  设备?: Record<string, unknown> | null;
  附加?: Record<string, unknown> | null;
  历史?: 反馈历史项[];
};

export type 反馈统计结果 = {
  待处理: number;
  总数: number;
  按产品: Array<{ 键: string; 名称: string; 总数: number; 待处理: number }>;
  按状态: Record<string, number>;
  趋势: Array<{ 日期: string; 数量: number }>;
};

export type 回复结果 = {
  编号: string;
  产品: string;
  状态: string;
  回复: string;
  回复时间: string;
  用户可见: boolean;
  通知方式: string;
};

const 产品白名单 = new Set<string>();

export function 登记反馈产品(清单: readonly 反馈产品项[]): void {
  产品白名单.clear();
  for (const 项 of 清单) {
    if (typeof 项.标识 === 'string' && 项.标识.length > 0) {
      产品白名单.add(项.标识);
    }
  }
}

export function 是受登记产品(标识: unknown): boolean {
  return typeof 标识 === 'string' && 产品白名单.has(标识);
}

function 取产品键(标识: unknown): string {
  if (!是受登记产品(标识)) {
    throw 创建前端错误(通用文案.请求失败, 前端错误码.本地校验);
  }
  return 标识 as string;
}

function 取反馈编号(编号: unknown): string {
  if (typeof 编号 !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(编号)) {
    throw 创建前端错误(通用文案.请求失败, 前端错误码.本地校验);
  }
  return 编号;
}

export async function 反馈产品列表(): Promise<反馈产品项[]> {
  const 响应: 响应包装 = await 请求实例.get('/api/guan-li/fan-kui/chan-pin');
  return 解析包络<反馈产品项[]>(响应.data).数据;
}

export async function 反馈列表(查询: 反馈查询 = {}): Promise<反馈列表结果> {
  const 响应: 响应包装 = await 请求实例.get('/api/guan-li/fan-kui', { params: { ...查询 } });
  const 解析 = 解析包络<反馈行[]>(响应.data);
  return { 行: 解析.数据, 分页: 解析.分页 };
}

export async function 反馈详情(产品: unknown, 编号: unknown): Promise<反馈详情行> {
  const 路径 = `/api/guan-li/fan-kui/${encodeURIComponent(取产品键(产品))}/${encodeURIComponent(取反馈编号(编号))}`;
  const 响应: 响应包装 = await 请求实例.get(路径);
  return 解析包络<反馈详情行>(响应.data).数据;
}

export async function 反馈统计(): Promise<反馈统计结果> {
  const 响应: 响应包装 = await 请求实例.get('/api/guan-li/fan-kui/tong-ji');
  return 解析包络<反馈统计结果>(响应.data).数据;
}

export async function 回复反馈(产品: unknown, 编号: unknown, 内容: string): Promise<回复结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/fan-kui/hui-fu', {
    chan_pin: 取产品键(产品),
    bian_hao: 取反馈编号(编号),
    nei_rong: 内容,
  });
  return 解析包络<回复结果>(响应.data).数据;
}

export async function 修改反馈状态(产品: unknown, 编号: unknown, 状态: string): Promise<反馈详情行> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/fan-kui/zhuang-tai', {
    chan_pin: 取产品键(产品),
    bian_hao: 取反馈编号(编号),
    fan_kui_zhuang_tai: 状态,
  });
  return 解析包络<反馈详情行>(响应.data).数据;
}
