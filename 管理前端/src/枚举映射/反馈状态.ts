import { 反馈文案 } from '../文案/反馈';
import { 取族文案, 取选项, type 枚举选项, type 族定义, type 徽标色调 } from './基础';

export type 反馈状态码 = 'dai_chu_li' | 'chu_li_zhong' | 'yi_hui_fu' | 'yi_guan_bi';

export const 反馈状态键表 = {
  dai_chu_li: 反馈文案.状态待处理,
  chu_li_zhong: 反馈文案.状态处理中,
  yi_hui_fu: 反馈文案.状态已回复,
  yi_guan_bi: 反馈文案.状态已关闭,
} as const satisfies Record<反馈状态码, string>;

const 色调表: Record<反馈状态码, 徽标色调> = {
  dai_chu_li: '警',
  chu_li_zhong: '墨',
  yi_hui_fu: '安',
  yi_guan_bi: '墨',
};

export const 反馈状态族: 族定义 = {
  值域: 反馈状态键表,
  空态名: 反馈文案.状态空态,
  色调表,
  底色: '墨',
};

export const 取反馈状态文案 = (状态: unknown): string => 取族文案(反馈状态族, 状态);

export const 反馈状态码清单: readonly 反馈状态码[] = ['dai_chu_li', 'chu_li_zhong', 'yi_hui_fu', 'yi_guan_bi'];

export const 反馈状态选项 = (): ReadonlyArray<枚举选项> => 取选项(反馈状态码清单, 反馈状态键表);
