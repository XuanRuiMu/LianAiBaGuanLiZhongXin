import { 创建前端错误, 解析包络, 请求实例, 前端错误码, type 分页信息, type 响应包装 } from './请求';
import { 通用文案 } from '../文案/通用';

export type 分页查询 = {
  ye_ma?: number;
  mei_ye_tiao_shu?: number;
};

export type 列表结果<行> = {
  行: 行[];
  分页?: 分页信息;
};

export type 表格行 = Record<string, unknown>;

export type 账号查询 = 分页查询 & {
  guan_jian_ci?: string;
  shou_ji_hao?: string;
};

export type 聊天查询 = 分页查询 & {
  yong_hu_id?: string;
  jiao_se_id?: string;
  fa_song_fang?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
  pai_xu?: string;
};

export type 好友聊天查询 = 分页查询 & {
  fa_song_zhe_id?: string;
  jie_shou_zhe_id?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
};

export type 思考查询 = 分页查询 & {
  yong_hu_id?: string;
  jiao_se_id?: string;
};

export type 接管记录查询 = 分页查询 & {
  guan_li_yuan_id?: string;
  jiao_se_id?: string;
};

export type 封禁记录查询 = 分页查询 & {
  ip?: string;
};

export type 思考记录查询 = 分页查询 & {
  yong_hu_id?: string;
  jiao_se_id?: string;
  shi_jian?: string;
};

export type 思考记录行 = 表格行 & {
  摘要?: unknown;
  原文长度?: unknown;
};

export type 封禁写入 = {
  yong_hu_id?: string;
  ip?: string;
  yuan_yin: string;
  ji_bie?: string;
  yan_zhong_cheng_du?: string;
  jie_feng_shi_jian?: string;
};

export type 审计查询 = 分页查询 & {
  shi_jian_lei_xing?: string;
  yong_hu_id?: string;
  lei_xing?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
};

export type 思考说明 = {
  you_du_li_si_kao_chi_jiu_hua_biao: boolean;
  sheng_ming: string;
  hui_fang_zhun_ze: string;
  shi_shi_shi_jian: string[];
  shi_shi_shuo_ming: string;
  dan_tiao_jie_duan_zi_fu_shu: number;
  yi_chi_jiu_hua_cha_xun: string[];
  dai_bu_chong_shuo_ming: string;
  dai_bu_chong: string[];
};

export type 健康状态 = {
  zhuang_tai: string;
  shi_jian: string;
};

export type 指标状态 = Record<string, unknown>;

export type 审核查询 = 分页查询 & {
  zhuang_tai?: string;
  chao_shi?: string;
};

export type 审核新建 = {
  bei_ju_bao_yong_hu_id?: string;
  bei_ju_bao_nei_rong_id?: string;
  yuan_yin?: string;
  biao_ti?: string;
  nei_rong?: string;
  ming_cheng?: string;
  miao_shu?: string;
  you_xian_ji?: string;
  zhi_pai_ren_id?: string;
  ding_shi_fa_bu?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
  hu_chi_zu?: string;
  /** 规则16：服务端要求高危写带二次确认，'true'/'1' 一律视为未确认 */
  que_ren?: boolean;
};

export type 审核评审 = {
  mu_biao_id: string;
  tong_guo: boolean;
  bei_zhu?: string;
  /** 规则16：服务端要求高危写带二次确认，'true'/'1' 一律视为未确认 */
  que_ren?: boolean;
};

export type 审核多项处理 = {
  mu_biao_ids: string[];
  lun_ci: string;
  tong_guo: boolean;
  /** 规则16：服务端要求高危写带二次确认，'true'/'1' 一律视为未确认 */
  que_ren?: boolean;
};

export type 处理记录查询 = 分页查询 & {
  mu_biao_lei_xing?: string;
  mu_biao_id?: string;
};

export type 封禁写入结果 = {
  yi_chu_li: boolean;
};

async function 取列表<行>(
  路径: string,
  查询: Record<string, string | number | boolean | undefined> = {},
): Promise<列表结果<行>> {
  const 响应: 响应包装 = await 请求实例.get(路径, { params: 查询 });
  const 解析 = 解析包络<行[]>(响应.data);
  return { 行: 解析.数据, 分页: 解析.分页 };
}

async function 取详情<行>(路径: string, 查询: Record<string, string | number | boolean | undefined> = {}): Promise<行> {
  const 响应: 响应包装 = await 请求实例.get(路径, { params: 查询 });
  return 解析包络<行>(响应.data).数据;
}

export function 健康检查(): Promise<健康状态> {
  return 取详情<健康状态>('/api/jian-kang');
}

export function 账号列表(查询: 账号查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/zhang-hao-lie-biao', { ...查询 });
}

export function 账号详情(用户编号: string): Promise<表格行> {
  return 取详情<表格行>(`/api/guan-li/zhang-hao-xiang-qing/${用户编号}`);
}

export function 聊天消息(查询: 聊天查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/xiao-xi', { ...查询 });
}

export function 好友消息(查询: 好友聊天查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/hao-you-xiao-xi', { ...查询 });
}

export function 记忆列表(查询: 思考查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/ji-yi', { ...查询 });
}

export function 对话摘要列表(查询: 思考查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/dui-hua-zhai-yao', { ...查询 });
}

export function 关键事件列表(查询: 思考查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/guan-jian-shi-jian', { ...查询 });
}

export function 接管记录列表(查询: 接管记录查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/duo-she-ri-zhi', { ...查询 });
}

export function 评估列表(查询: 思考查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/ping-gu', { ...查询 });
}

export function 思考记录列表(查询: 思考记录查询 = {}): Promise<列表结果<思考记录行>> {
  return 取列表<思考记录行>('/api/guan-li/si-kao-ji-lu', { ...查询 });
}

export function 思考记录详情(记录编号: string): Promise<思考记录行> {
  return 取详情<思考记录行>(`/api/guan-li/si-kao-ji-lu/${记录编号}`);
}

export function 思考说明(): Promise<思考说明> {
  return 取详情<思考说明>('/api/guan-li/si-kao-shuo-ming');
}

export function 封禁记录(查询: 封禁记录查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/feng-jin-ji-lu', { ...查询 });
}

export async function 写入封禁(正文: 封禁写入): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/feng-jin', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export type 编号请求 = {
  yong_hu_id: string;
  que_ren?: boolean;
  jiao_se?: string;
};

export type 角色请求 = {
  jiao_se_id: string;
};

export async function 授予角色(正文: 编号请求): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/shou-quan', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 回收角色(正文: 编号请求): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/hui-shou', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 接管角色(正文: 角色请求): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/duo-she', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 结束接管(正文: 角色请求): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/gui-huan', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 账号封禁列表(查询: 分页查询 & { ji_bie?: string; shen_su?: string } = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/zhang-hao-feng-jin', { ...查询 });
}

export async function 解封账号(正文: 编号请求): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/zhang-hao-feng-jin/jie-feng', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 审核申诉(正文: 编号请求 & { tong_guo: boolean }): Promise<封禁写入结果> {
  const 响应: 响应包装 = await 请求实例.post('/api/guan-li/shen-su/shen-he', 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export function 审计日志(查询: 审计查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/shen-ji-ri-zhi', { ...查询 });
}

export function 注册统计(天数?: number): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/zhu-ce', { tian_shu: 天数 });
}

export function 消息统计(天数?: number): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/xiao-xi', { tian_shu: 天数 });
}

export function 好感度统计(): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/hao-gan-du');
}

export function 留存统计(天数?: number): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/liu-cun', { tian_shu: 天数 });
}

export function 用量统计(): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/ai-yong-liang');
}

export function 埋点字典(): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/tong-ji/mai-dian-zi-dian');
}

export function 审计保留(): Promise<表格行> {
  return 取详情<表格行>('/api/guan-li/shen-ji-bao-liu');
}

export function 指标概览(): Promise<指标状态> {
  return 取详情<指标状态>('/api/zhi-biao');
}

const 审核路径段 = new Map<string, string>([
  ['ju_bao', 'ju-bao'],
  ['gong_dan', 'gong-dan'],
  ['gong_gao', 'gong-gao'],
  ['huo_dong', 'huo-dong'],
  ['shi_yan', 'shi-yan'],
]);

/**
 * 审核目标类型白名单入口：命中才给路径段，未命中一律抛错拒绝。
 * 禁止 `?? 目标类型` 原值回落——外部传入的 `../`、`?` 等形态会被拼进 URL 路径段；
 * 用 Map 查找同时避开对象原型链上的同名键（toString 之类）。
 */
function 取审核路径段(目标类型: string): string {
  const 路径段 = 审核路径段.get(目标类型);
  if (路径段 === undefined) {
    throw 创建前端错误(通用文案.请求失败, 前端错误码.本地校验);
  }
  return 路径段;
}

export function 审核列表(目标类型: string, 查询: 审核查询 = {}): Promise<列表结果<表格行>> {
  const 路径段 = 取审核路径段(目标类型);
  return 取列表<表格行>(`/api/guan-li/${路径段}-lie-biao`, { ...查询 });
}

export async function 审核新建(目标类型: string, 正文: 审核新建): Promise<表格行> {
  const 路径段 = 取审核路径段(目标类型);
  const 响应: 响应包装 = await 请求实例.post(`/api/guan-li/${路径段}-xin-jian`, 正文);
  return 解析包络<表格行>(响应.data).数据;
}

export async function 审核初审(目标类型: string, 正文: 审核评审): Promise<封禁写入结果> {
  const 路径段 = 取审核路径段(目标类型);
  const 响应: 响应包装 = await 请求实例.post(`/api/guan-li/${路径段}-yi-shen`, 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 审核复审(目标类型: string, 正文: 审核评审): Promise<封禁写入结果> {
  const 路径段 = 取审核路径段(目标类型);
  const 响应: 响应包装 = await 请求实例.post(`/api/guan-li/${路径段}-er-shen`, 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export async function 审核多项处理(目标类型: string, 正文: 审核多项处理): Promise<表格行> {
  const 路径段 = 取审核路径段(目标类型);
  const 响应: 响应包装 = await 请求实例.post(`/api/guan-li/${路径段}-pi-liang`, 正文);
  return 解析包络<表格行>(响应.data).数据;
}

export type 审核发布正文 = {
  mu_biao_id: string;
  dong_zuo: 'fa_bu' | 'xia_xian' | 'jie_shu';
  /** 规则16：服务端要求高危写带二次确认，'true'/'1' 一律视为未确认 */
  que_ren?: boolean;
};

/** 发布下线只对公告/活动/实验开放，路径段仍由 审核路径段 单点提供，不另起第二份映射 */
const 发布目标类型集: ReadonlySet<string> = new Set(['gong_gao', 'huo_dong', 'shi_yan']);

export async function 审核发布(目标类型: string, 正文: 审核发布正文): Promise<封禁写入结果> {
  if (!发布目标类型集.has(目标类型)) {
    throw 创建前端错误(通用文案.请求失败, 前端错误码.本地校验);
  }
  const 路径段 = 取审核路径段(目标类型);
  const 响应: 响应包装 = await 请求实例.post(`/api/guan-li/${路径段}-fa-bu`, 正文);
  return 解析包络<封禁写入结果>(响应.data).数据;
}

export function 解密手机号(用户编号: string): Promise<表格行> {
  return 取详情<表格行>(`/api/guan-li/zhang-hao-jie-mi/${用户编号}`);
}

export type 审计导出查询 = 分页查询 & {
  shen_pi_dan: string;
  shi_jian_lei_xing?: string;
  yong_hu_id?: string;
  lei_xing?: string;
  kai_shi_shi_jian?: string;
  jie_shu_shi_jian?: string;
};

export type 审计导出结果 = {
  shui_yin: string;
  shen_pi_dan: string;
  lie_biao: 表格行[];
};

export async function 导出审计(查询: 审计导出查询): Promise<审计导出结果> {
  const 响应: 响应包装 = await 请求实例.get('/api/guan-li/shen-ji-dao-chu', { params: { ...查询 } });
  return 解析包络<审计导出结果>(响应.data).数据;
}

export function 处理记录列表(查询: 处理记录查询 = {}): Promise<列表结果<表格行>> {
  return 取列表<表格行>('/api/guan-li/liu-hen', { ...查询 });
}
