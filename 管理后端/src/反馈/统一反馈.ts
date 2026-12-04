import type { 查询池, 查询结果 } from '../数据库';
import { 日志 } from '../日志';
import {
  取原生状态,
  是管理反馈状态,
  反馈产品表,
  取产品名称,
  type 管理反馈状态,
  type 反馈产品,
} from './产品注册表';

export const 反馈列表列 =
  '"编号", "产品", "产品名称", "提交人", "提交时间", "分类", "内容", "状态", "回复", "回复时间"';

export interface 反馈列表条件 {
  产品?: string;
  状态?: string[];
  开始时间?: string;
  结束时间?: string;
  关键词?: string;
  页码: number;
  每页条数: number;
  偏移量: number;
}

export interface 反馈行 {
  编号: string;
  产品: string;
  产品名称: string;
  提交人: string | null;
  用户ID: string;
  提交时间: string;
  分类: string;
  内容: string;
  状态: string;
  回复: string;
  回复时间: string | null;
}

export interface 反馈历史项 {
  动作: string;
  目标状态: string | null;
  回复内容: string | null;
  管理员ID: string | null;
  创建时间: string;
}

export interface 反馈详情 extends 反馈行 {
  设备: Record<string, unknown> | null;
  附加: Record<string, unknown> | null;
  历史: 反馈历史项[];
}

export interface 反馈统计 {
  待处理: number;
  总数: number;
  按产品: Array<{ 键: string; 名称: string; 总数: number; 待处理: number }>;
  按状态: Record<管理反馈状态, number>;
  趋势: Array<{ 日期: string; 数量: number }>;
}

export interface 回复结果 {
  编号: string;
  产品: string;
  状态: string;
  回复: string;
  回复时间: string;
  用户可见: boolean;
  通知方式: string;
}

export interface 操作者信息 {
  管理员ID: string | null;
  IP: string;
}

function 字面(值: string): string {
  return `'${值.replace(/'/g, "''")}'`;
}

function 状态投影(产品: 反馈产品): string {
  const 分支: string[] = [];
  for (const [管理, 原生] of Object.entries(产品.状态映射)) {
    if (原生 !== 管理) {
      分支.push(`WHEN ${字面(原生)} THEN ${字面(管理)}`);
    }
  }
  for (const [原生, 管理] of Object.entries(产品.原生状态别名)) {
    分支.push(`WHEN ${字面(原生)} THEN ${字面(管理)}`);
  }
  return `CASE ${产品.状态列} ${分支.join(' ')} ELSE ${字面('dai_chu_li')} END`;
}

function 排除投影(产品: 反馈产品): string {
  if (产品.排除状态.length === 0) {
    return 'TRUE';
  }
  return `${产品.状态列} <> ALL(ARRAY[${产品.排除状态.map(字面).join(', ')}]::text[])`;
}

function 投影(产品: 反馈产品): string {
  return [
    `SELECT ${产品.编号列}::text AS "编号",`,
    `${字面(产品.标识)}::text AS "产品",`,
    `${字面(产品.名称)}::text AS "产品名称",`,
    `NULL::text AS "提交人",`,
    `${产品.用户列}::text AS "用户ID",`,
    `${产品.时间表达式} AS "提交时间",`,
    `${产品.分类列}::text AS "分类",`,
    `${产品.内容列}::text AS "内容",`,
    `${状态投影(产品)}::text AS "状态",`,
    `${产品.回复读取表达式}::text AS "回复",`,
    `NULL::timestamptz AS "回复时间"`,
    `FROM ${产品.表}`,
    `WHERE ${排除投影(产品)}`,
  ].join('\n');
}

function 全部投影(产品清单: readonly 反馈产品[]): string {
  return 产品清单.map(投影).join('\nUNION ALL\n');
}

function 转义模糊(值: string): string {
  return 值.replace(/[\\%_]/g, (字符) => `\\${字符}`);
}

interface 条件拼装 {
  子句: string;
  参数: unknown[];
}

function 拼条件(条件: 反馈列表条件): 条件拼装 {
  const 片段: string[] = [];
  const 参数: unknown[] = [];
  if (条件.产品 !== undefined) {
    参数.push(条件.产品);
    片段.push(`"产品" = $${参数.length}`);
  }
  if (条件.状态 !== undefined && 条件.状态.length > 0) {
    参数.push(条件.状态);
    片段.push(`"状态" = ANY($${参数.length}::text[])`);
  }
  if (条件.开始时间 !== undefined) {
    参数.push(条件.开始时间);
    片段.push(`"提交时间" >= $${参数.length}`);
  }
  if (条件.结束时间 !== undefined) {
    参数.push(条件.结束时间);
    片段.push(`"提交时间" <= $${参数.length}`);
  }
  if (条件.关键词 !== undefined && 条件.关键词.length > 0) {
    参数.push(`%${转义模糊(条件.关键词)}%`);
    片段.push(`("内容" ILIKE $${参数.length} ESCAPE '\\' OR "编号" ILIKE $${参数.length} ESCAPE '\\')`);
  }
  return { 子句: 片段.length > 0 ? `WHERE ${片段.join(' AND ')}` : '', 参数 };
}

function 显示时间(值: unknown): string {
  if (值 instanceof Date) {
    return 值.toISOString();
  }
  return typeof 值 === 'string' ? 值 : '';
}

function 掩码手机号(手机号: string): string {
  if (!/^1[3-9]\d{9}$/.test(手机号)) {
    return '';
  }
  return `${手机号.slice(0, 3)}****${手机号.slice(7)}`;
}

async function 取提交人映射(池: 查询池, 用户编号: string[]): Promise<Map<string, string>> {
  const 映射 = new Map<string, string>();
  const 有效 = [...new Set(用户编号.filter((项) => /^[0-9a-fA-F-]{36}$/.test(项)))];
  if (有效.length === 0) {
    return 映射;
  }
  try {
    const 结果 = await 池.query('SELECT "ID", "用户名", "手机号" FROM "用户" WHERE "ID" = ANY($1::uuid[])', [有效]);
    for (const 行 of 结果.rows) {
      const 编号 = String(行['ID']);
      const 用户名 = typeof 行['用户名'] === 'string' ? 行['用户名'].trim() : '';
      const 手机号 = typeof 行['手机号'] === 'string' ? 掩码手机号(行['手机号']) : '';
      映射.set(编号, 用户名.length > 0 ? 用户名 : 手机号);
    }
  } catch (错误) {
    日志.警告('统一反馈', '提交人名称查询失败，列表降级为只显示编号', {
      错误: 错误 instanceof Error ? 错误.message : String(错误),
    });
  }
  return 映射;
}

async function 取回复时间映射(池: 查询池, 编号清单: string[]): Promise<Map<string, string>> {
  const 映射 = new Map<string, string>();
  if (编号清单.length === 0) {
    return 映射;
  }
  try {
    const 结果 = await 池.query(
      'SELECT "反馈ID", "创建时间" FROM "反馈处理记录" WHERE "动作" = $1 AND "反馈ID" = ANY($2::text[]) ORDER BY "创建时间" DESC',
      ['hui_fu', 编号清单],
    );
    for (const 行 of 结果.rows) {
      const 编号 = String(行['反馈ID']);
      if (!映射.has(编号)) {
        映射.set(编号, 显示时间(行['创建时间']));
      }
    }
  } catch (错误) {
    日志.警告('统一反馈', '回复时间查询失败，列表降级为不带回复时间', {
      错误: 错误 instanceof Error ? 错误.message : String(错误),
    });
  }
  return 映射;
}

function 归一行(行: Record<string, unknown>): 反馈行 {
  return {
    编号: String(行['编号'] ?? ''),
    产品: String(行['产品'] ?? ''),
    产品名称: String(行['产品名称'] ?? 取产品名称(String(行['产品'] ?? ''))),
    提交人: typeof 行['提交人'] === 'string' && 行['提交人'].length > 0 ? 行['提交人'] : null,
    用户ID: String(行['用户ID'] ?? ''),
    提交时间: 显示时间(行['提交时间']),
    分类: String(行['分类'] ?? ''),
    内容: String(行['内容'] ?? ''),
    状态: String(行['状态'] ?? 'dai_chu_li'),
    回复: String(行['回复'] ?? ''),
    回复时间: 显示时间(行['回复时间']) || null,
  };
}

export async function 查询反馈列表(
  池: 查询池,
  条件: 反馈列表条件,
): Promise<{ 行: 反馈行[]; 总数: number }> {
  const 产品清单 = 条件.产品 === undefined ? 反馈产品表 : 反馈产品表.filter((项) => 项.标识 === 条件.产品);
  if (产品清单.length === 0) {
    return { 行: [], 总数: 0 };
  }
  const 主体 = 全部投影(产品清单);
  const { 子句, 参数 } = 拼条件(条件);
  const 总数结果 = await 池.query(`WITH 反馈 AS (${主体}) SELECT COUNT(*) AS "总数" FROM 反馈 ${子句}`, [...参数]);
  const 总数 = Number(总数结果.rows[0]?.['总数'] ?? 0);
  const 分页参数 = [...参数, 条件.每页条数, 条件.偏移量];
  const 列表结果 = await 池.query(
    `WITH 反馈 AS (${主体}) SELECT ${反馈列表列}, "用户ID" FROM 反馈 ${子句} ORDER BY "提交时间" DESC, "编号" DESC LIMIT $${分页参数.length - 1} OFFSET $${分页参数.length}`,
    分页参数,
  );
  const 行列表 = 列表结果.rows.map(归一行);
  const [提交人映射, 回复时间映射] = await Promise.all([
    取提交人映射(池, 行列表.map((行) => 行.用户ID)),
    取回复时间映射(池, 行列表.map((行) => 行.编号)),
  ]);
  for (const 行 of 行列表) {
    行.提交人 = 提交人映射.get(行.用户ID) ?? null;
    行.回复时间 = 行.回复时间 ?? 回复时间映射.get(行.编号) ?? null;
  }
  return { 行: 行列表, 总数 };
}

export async function 查询反馈详情(池: 查询池, 产品: 反馈产品, 编号: string): Promise<反馈详情 | null> {
  const 附加 = 产品.附加列.map((项) => `${字面(项.别名)}, ${项.表达式}`).join(', ');
  const 设备 = 产品.设备表达式 === null ? 'NULL::jsonb' : `${产品.设备表达式} AS "设备"`;
  const 结果 = await 池.query(
    `SELECT ${产品.编号列}::text AS "编号", ${字面(产品.标识)}::text AS "产品", NULL::text AS "提交人", ${产品.用户列}::text AS "用户ID",
       ${产品.时间表达式} AS "提交时间", ${产品.分类列}::text AS "分类", ${产品.内容列}::text AS "内容",
       ${状态投影(产品)}::text AS "状态", ${产品.回复读取表达式}::text AS "回复", NULL::timestamptz AS "回复时间",
       ${设备}, jsonb_build_object(${附加}) AS "附加"
     FROM ${产品.表} WHERE ${产品.编号列}::text = $1 LIMIT 1`,
    [编号],
  );
  if (结果.rows.length === 0) {
    return null;
  }
  const 基础 = 归一行(结果.rows[0]);
  const 提交人映射 = await 取提交人映射(池, [基础.用户ID]);
  基础.提交人 = 提交人映射.get(基础.用户ID) ?? null;
  const 历史结果 = await 池.query(
    'SELECT "动作", "目标状态", "回复内容", "管理员ID", "创建时间" FROM "反馈处理记录" WHERE "产品" = $1 AND "反馈ID" = $2 ORDER BY "创建时间" DESC LIMIT 50',
    [产品.标识, 编号],
  );
  const 历史: 反馈历史项[] = 历史结果.rows.map((行) => ({
    动作: String(行['动作']),
    目标状态: 行['目标状态'] === null ? null : String(行['目标状态']),
    回复内容: 行['回复内容'] === null ? null : String(行['回复内容']),
    管理员ID: 行['管理员ID'] === null ? null : String(行['管理员ID']),
    创建时间: 显示时间(行['创建时间']),
  }));
  const 设备值 = 结果.rows[0]['设备'];
  const 附加值 = 结果.rows[0]['附加'];
  return {
    ...基础,
    回复时间: 历史.find((项) => 项.动作 === 'hui_fu')?.创建时间 ?? null,
    设备: 设备值 !== null && typeof 设备值 === 'object' ? (设备值 as Record<string, unknown>) : null,
    附加: 附加值 !== null && typeof 附加值 === 'object' ? (附加值 as Record<string, unknown>) : null,
    历史,
  };
}

export async function 查询反馈统计(池: 查询池): Promise<反馈统计> {
  const 主体 = 全部投影(反馈产品表);
  const 状态结果 = await 池.query(`WITH 反馈 AS (${主体}) SELECT "产品", "状态", COUNT(*) AS "数量" FROM 反馈 GROUP BY "产品", "状态"`);
  const 按状态: Record<管理反馈状态, number> = {
    dai_chu_li: 0,
    chu_li_zhong: 0,
    yi_hui_fu: 0,
    yi_guan_bi: 0,
  };
  const 产品计数 = new Map<string, { 总数: number; 待处理: number }>();
  for (const 行 of 状态结果.rows) {
    const 状态 = String(行['状态']);
    const 数量 = Number(行['数量'] ?? 0);
    const 产品标识 = String(行['产品']);
    if (是管理反馈状态(状态)) {
      按状态[状态] += 数量;
    }
    const 当前 = 产品计数.get(产品标识) ?? { 总数: 0, 待处理: 0 };
    当前.总数 += 数量;
    if (状态 === 'dai_chu_li') {
      当前.待处理 += 数量;
    }
    产品计数.set(产品标识, 当前);
  }
  const 趋势结果 = await 池.query(
    `WITH 反馈 AS (${主体}) SELECT to_char(date_trunc('day', "提交时间"), 'YYYY-MM-DD') AS "日期", COUNT(*) AS "数量" FROM 反馈 WHERE "提交时间" >= NOW() - INTERVAL '14 days' GROUP BY 1 ORDER BY 1`,
  );
  const 趋势 = 趋势结果.rows.map((行) => ({ 日期: String(行['日期']), 数量: Number(行['数量'] ?? 0) }));
  const 按产品 = 反馈产品表.map((项) => ({
    键: 项.标识,
    名称: 项.名称,
    总数: 产品计数.get(项.标识)?.总数 ?? 0,
    待处理: 产品计数.get(项.标识)?.待处理 ?? 0,
  }));
  return {
    待处理: 按状态.dai_chu_li,
    总数: 按状态.dai_chu_li + 按状态.chu_li_zhong + 按状态.yi_hui_fu + 按状态.yi_guan_bi,
    按产品,
    按状态,
    趋势,
  };
}

type 查询查 = (文本: string, 参数?: unknown[]) => Promise<查询结果>;

async function 单行(查: 查询查, 文本: string, 参数: unknown[]): Promise<Record<string, unknown> | null> {
  const 结果 = await 查(文本, 参数);
  return 结果.rows.length > 0 ? 结果.rows[0] : null;
}

async function 通知表可写关联反馈ID(查: 查询查): Promise<boolean> {
  try {
    const 行 = await 单行(
      查,
      "SELECT 1 AS \"有\" FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '通知' AND column_name = '关联反馈ID' LIMIT 1",
      [],
    );
    return 行 !== null;
  } catch {
    return false;
  }
}

function 写通知语句(有关联列: boolean): string {
  const 列 = 有关联列
    ? '("发送者ID", "接收者ID", "标题", "内容", "关联反馈ID")'
    : '("发送者ID", "接收者ID", "标题", "内容")';
  const 占位 = 有关联列 ? '($1, $2, $3, $4, $5)' : '($1, $2, $3, $4)';
  return `INSERT INTO "通知" ${列} VALUES ${占位}`;
}

async function 写处理记录(
  查: 查询查,
  产品: 反馈产品,
  编号: string,
  动作: string,
  目标状态: string,
  回复内容: string | null,
  操作者: 操作者信息,
): Promise<void> {
  await 查(
    'INSERT INTO "反馈处理记录" ("产品", "反馈ID", "动作", "目标状态", "回复内容", "管理员ID") VALUES ($1, $2, $3, $4, $5, $6)',
    [产品.标识, 编号, 动作, 目标状态, 回复内容, 操作者.管理员ID],
  );
}

async function 写审计(
  查: 查询查,
  事件类型: string,
  产品: 反馈产品,
  编号: string,
  目标状态: string,
  操作者: 操作者信息,
): Promise<void> {
  await 查('INSERT INTO "审计日志" ("用户ID", "IP", "事件类型", "详情", "类型") VALUES ($1, $2, $3, $4::jsonb, $5)', [
    操作者.管理员ID,
    操作者.IP,
    事件类型,
    JSON.stringify({ 产品: 产品.标识, 反馈编号: 编号, 目标状态, 操作管理员: 操作者.管理员ID }),
    'guan_li',
  ]);
}

async function 走事务<T>(池: 查询池, 体: (查: 查询查) => Promise<T>): Promise<T> {
  if (池.用事务) {
    return 池.用事务((查) => 体(查));
  }
  return 体((文本, 参数) => 池.query(文本, 参数));
}

export interface 回复入参 {
  产品: 反馈产品;
  编号: string;
  内容: string;
  操作者: 操作者信息;
}

export async function 回复反馈(池: 查询池, 入参: 回复入参): Promise<回复结果 | null> {
  const { 产品, 编号, 内容, 操作者 } = 入参;
  const 原生状态 = 取原生状态(产品, 'yi_hui_fu');
  const 时间列 = [产品.回复时间列 === null ? null : `${产品.回复时间列} = NOW()`, 产品.更新时间列 === null ? null : `${产品.更新时间列} = NOW()`]
    .filter((项): 项 is string => 项 !== null);
  const 设置 = [`${产品.状态列} = $1`, `${产品.回复列} = $2`, ...时间列].join(', ');
  const 已回复 = await 走事务(池, async (查) => {
    const 更新 = await 查(
      `UPDATE ${产品.表} SET ${设置} WHERE ${产品.编号列}::text = $3 AND ${产品.状态列} = ANY($4::text[]) RETURNING ${产品.编号列}::text AS "编号"`,
      [原生状态, 内容, 编号, 产品.可回复原生状态],
    );
    if ((更新.rowCount ?? 0) === 0) {
      return null;
    }
    let 已发通知 = false;
    if (产品.通知方式 === 'zhan_nei_tong_zhi') {
      const 作者 = await 单行(查, `SELECT ${产品.用户列}::text AS "用户ID" FROM ${产品.表} WHERE ${产品.编号列}::text = $1 LIMIT 1`, [编号]);
      const 接收者 = typeof 作者?.['用户ID'] === 'string' ? String(作者['用户ID']) : '';
      if (接收者.length > 0) {
        const 有关联列 = await 通知表可写关联反馈ID(查);
        const 参数: unknown[] = [操作者.管理员ID, 接收者, '你的意见反馈有新回复', 内容];
        if (有关联列) {
          参数.push(编号);
        }
        await 查(写通知语句(有关联列), 参数);
        已发通知 = true;
      }
    }
    await 写处理记录(查, 产品, 编号, 'hui_fu', 'yi_hui_fu', 内容, 操作者);
    await 写审计(查, 'guan_li_hui_fu_fan_kui', 产品, 编号, 'yi_hui_fu', 操作者);
    return { 已通知: 已发通知 };
  });
  if (已回复 === null) {
    return null;
  }
  日志.信息('统一反馈', '管理员回复反馈', { 产品: 产品.标识, 反馈编号: 编号, 用户可见: 产品.通知方式 === 'zhan_nei_tong_zhi' });
  return {
    编号,
    产品: 产品.标识,
    状态: 'yi_hui_fu',
    回复: 内容,
    回复时间: new Date().toISOString(),
    用户可见: 产品.通知方式 === 'zhan_nei_tong_zhi',
    通知方式: 产品.通知方式,
  };
}

export interface 改状态入参 {
  产品: 反馈产品;
  编号: string;
  状态: 管理反馈状态;
  操作者: 操作者信息;
}

export async function 修改反馈状态(池: 查询池, 入参: 改状态入参): Promise<反馈行 | null> {
  const { 产品, 编号, 状态, 操作者 } = 入参;
  const 原生 = 取原生状态(产品, 状态);
  const 设置 = [`${产品.状态列} = $1`, 产品.更新时间列 === null ? null : `${产品.更新时间列} = NOW()`]
    .filter((项): 项 is string => 项 !== null)
    .join(', ');
  const 更新 = await 走事务(池, async (查) => {
    const 结果 = await 查(
      `UPDATE ${产品.表} SET ${设置} WHERE ${产品.编号列}::text = $2 AND ${产品.状态列} <> ALL(ARRAY[${(产品.排除状态.length > 0 ? 产品.排除状态 : ['__无__']).map(字面).join(', ')}]::text[]) RETURNING ${产品.编号列}::text AS "编号"`,
      [原生, 编号],
    );
    if ((结果.rowCount ?? 0) === 0) {
      return null;
    }
    await 写处理记录(查, 产品, 编号, 'gai_zhuang_tai', 状态, null, 操作者);
    await 写审计(查, 'guan_li_fan_kui_gai_zhuang_tai', 产品, 编号, 状态, 操作者);
    return 结果.rows[0];
  });
  if (更新 === null) {
    return null;
  }
  日志.信息('统一反馈', '管理员修改反馈状态', { 产品: 产品.标识, 反馈编号: 编号, 状态 });
  const 详情 = await 查询反馈详情(池, 产品, 编号);
  return 详情;
}

export interface 新反馈候选 {
  产品: 反馈产品;
  编号: string;
  提交时间: string;
  分类: string;
  内容: string;
}

export async function 扫描新反馈(池: 查询池, 产品: 反馈产品, 起始时间: string, 上限: number): Promise<新反馈候选[]> {
  const 结果 = await 池.query(
    `SELECT ${产品.编号列}::text AS "编号", ${产品.时间表达式} AS "提交时间", ${产品.分类列}::text AS "分类", ${产品.内容列}::text AS "内容"
     FROM ${产品.表} WHERE ${产品.时间表达式} >= $1 ORDER BY ${产品.时间表达式} ASC LIMIT $2`,
    [起始时间, 上限],
  );
  const 候选: 新反馈候选[] = [];
  for (const 行 of 结果.rows) {
    if (候选.length >= 上限) {
      break;
    }
    候选.push({
      产品,
      编号: String(行['编号'] ?? ''),
      提交时间: 显示时间(行['提交时间']),
      分类: String(行['分类'] ?? ''),
      内容: String(行['内容'] ?? ''),
    });
  }
  return 候选.sort((甲, 乙) => (甲.提交时间 < 乙.提交时间 ? -1 : 甲.提交时间 > 乙.提交时间 ? 1 : 0));
}
