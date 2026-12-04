export type 管理反馈状态 = 'dai_chu_li' | 'chu_li_zhong' | 'yi_hui_fu' | 'yi_guan_bi';

export const 管理反馈状态清单: readonly 管理反馈状态[] = ['dai_chu_li', 'chu_li_zhong', 'yi_hui_fu', 'yi_guan_bi'];

export type 反馈通知方式 = 'zhan_nei_tong_zhi' | 'wei_jie_ru';

export interface 反馈附加列 {
  readonly 别名: string;
  readonly 表达式: string;
}

export interface 反馈产品 {
  readonly 标识: string;
  readonly 名称: string;
  readonly 简称: string;
  readonly 来源库: string;
  readonly 表: string;
  readonly 编号列: string;
  readonly 用户列: string;
  readonly 时间表达式: string;
  readonly 分类列: string;
  readonly 内容列: string;
  readonly 状态列: string;
  readonly 回复读取表达式: string;
  readonly 回复列: string | null;
  readonly 回复时间列: string | null;
  readonly 更新时间列: string | null;
  readonly 设备表达式: string | null;
  readonly 附加列: readonly 反馈附加列[];
  readonly 状态映射: Readonly<Record<管理反馈状态, string>>;
  readonly 原生状态别名: Readonly<Record<string, 管理反馈状态>>;
  readonly 排除状态: readonly string[];
  readonly 可回复原生状态: readonly string[];
  readonly 通知方式: 反馈通知方式;
  readonly 用户端地址: string;
}

const 恋爱吧: 反馈产品 = {
  标识: 'lianaiba',
  名称: '和我恋爱吧',
  简称: '恋爱吧',
  来源库: 'HeWoLianAiBa',
  表: '"意见反馈"',
  编号列: '"ID"',
  用户列: '"用户ID"',
  时间表达式: '"创建时间"',
  分类列: '"分类"',
  内容列: '"正文"',
  状态列: '"状态"',
  回复读取表达式: '"管理备注"',
  回复列: '"管理备注"',
  回复时间列: null,
  更新时间列: '"更新时间"',
  设备表达式: '"设备信息"',
  附加列: [
    { 别名: '满意度', 表达式: '"满意度"' },
    { 别名: '页面标识', 表达式: '"页面标识"' },
    { 别名: '标签', 表达式: '"标签"' },
    { 别名: '消息引用', 表达式: 'jsonb_array_length("消息引用")' },
    { 别名: '表情包引用', 表达式: 'jsonb_array_length("表情包引用")' },
  ],
  状态映射: {
    dai_chu_li: 'xinJian',
    chu_li_zhong: 'chuLiZhong',
    yi_hui_fu: 'yiJieJue',
    yi_guan_bi: 'yiJuJue',
  },
  原生状态别名: {},
  排除状态: ['yiCheHui'],
  可回复原生状态: ['xinJian', 'chuLiZhong'],
  通知方式: 'zhan_nei_tong_zhi',
  用户端地址: 'https://hewolianaiba.xuanruimu.top',
};

const GTA6: 反馈产品 = {
  标识: 'gta6',
  名称: '燃烧之陨·GTA6',
  简称: 'GTA6',
  来源库: 'GTA6',
  表: '"GTA6玩家反馈"',
  编号列: '"编号"',
  用户列: '"用户id"',
  时间表达式: 'to_timestamp("服务器时间" / 1000.0)',
  分类列: '"类别"',
  内容列: '"正文"',
  状态列: '"状态"',
  回复读取表达式: 'COALESCE("管理员回复", \'\')',
  回复列: '"管理员回复"',
  回复时间列: '"回复时间"',
  更新时间列: null,
  设备表达式: null,
  附加列: [
    { 别名: '联系方式', 表达式: '"联系"' },
    { 别名: '画面编号', 表达式: '"画面"' },
    { 别名: '客户端时间', 表达式: 'to_timestamp("客户端时间" / 1000.0)' },
  ],
  状态映射: {
    dai_chu_li: '待处理',
    chu_li_zhong: '处理中',
    yi_hui_fu: '已回复',
    yi_guan_bi: '已关闭',
  },
  原生状态别名: { 已收到: 'dai_chu_li' },
  排除状态: [],
  可回复原生状态: ['已收到', '待处理', '处理中'],
  通知方式: 'wei_jie_ru',
  用户端地址: 'https://gta6.xuanruimu.top',
};

export const 反馈产品表: readonly 反馈产品[] = [恋爱吧, GTA6];

export const 反馈产品标识清单: readonly string[] = 反馈产品表.map((项) => 项.标识);

export function 取反馈产品(键: string): 反馈产品 | undefined {
  return 反馈产品表.find((项) => 项.标识 === 键);
}

export function 取产品名称(键: string): string {
  return 取反馈产品(键)?.名称 ?? 键;
}

export function 取原生状态(产品: 反馈产品, 状态: 管理反馈状态): string {
  return 产品.状态映射[状态];
}

export function 是管理反馈状态(值: string): 值 is 管理反馈状态 {
  return (管理反馈状态清单 as readonly string[]).includes(值);
}

export function 生成反馈直达链接(公网地址: string, 产品标识: string, 反馈编号: string): string {
  const 基 = 公网地址.replace(/\/+$/, '');
  return `${基}/fan-kui?fan_kui=${encodeURIComponent(`${产品标识}:${反馈编号}`)}`;
}
