import { Router, type Request, type Response, type RequestHandler } from 'express';
import { 取文案 } from '../文案';
import { 成功响应, 失败响应 } from '../响应';
import { 错误码 } from '../错误码';
import { 日志 } from '../日志';
import {
  取可选字符串,
  取必填字符串,
  解析分页,
  解析时间范围,
  校验失败,
  校验白名单,
  参数错误提示,
} from '../校验';
import type { 查询池 } from '../数据库';
import type { 认证请求 } from '../中间件/认证';
import { 取真实IP } from '../真实IP';
import { 响应依赖缺失 } from '../错误归一化';
import { 封禁审核操作门禁 as 封禁审核门禁 } from '../中间件/管理员';
import {
  反馈产品标识清单,
  反馈产品表,
  取反馈产品,
  是管理反馈状态,
  type 管理反馈状态,
} from '../反馈/产品注册表';
import { 查询反馈列表, 查询反馈详情, 查询反馈统计, 回复反馈, 修改反馈状态 } from '../反馈/统一反馈';

function 取池(请求: Request): 查询池 | undefined {
  return (请求.app.locals as { 池?: 查询池 }).池;
}

const 编号形态 = /^[A-Za-z0-9_-]{1,64}$/;
const 关键词上限 = 50;
const 回复上限 = 1000;

function 取编号(原始: unknown): string {
  const 值 = 取可选字符串(原始);
  if (值 === undefined || !编号形态.test(值)) {
    throw new 校验失败(参数错误提示('bian_hao'));
  }
  return 值;
}

function 取状态清单(原始: unknown): 管理反馈状态[] | undefined {
  const 值 = 取可选字符串(原始);
  if (值 === undefined) {
    return undefined;
  }
  const 清单 = 值
    .split(',')
    .map((项) => 项.trim())
    .filter((项) => 项.length > 0);
  if (清单.length === 0) {
    return undefined;
  }
  return 清单.map((项) => {
    if (!是管理反馈状态(项)) {
      throw new 校验失败(参数错误提示('fan_kui_zhuang_tai'));
    }
    return 项;
  });
}

export function 创建反馈路由(写限流: RequestHandler): Router {
  const 路由 = Router();

  路由.get('/fan-kui/chan-pin', (_请求: Request, 响应: Response): void => {
    成功响应(
      响应,
      反馈产品表.map((项) => ({ 标识: 项.标识, 名称: 项.名称, 通知方式: 项.通知方式 })),
    );
  });

  路由.get('/fan-kui/tong-ji', async (请求: Request, 响应: Response): Promise<void> => {
    const 池 = 取池(请求);
    if (!池) {
      响应依赖缺失(响应, '统一反馈', '数据库', 请求);
      return;
    }
    成功响应(响应, await 查询反馈统计(池));
  });

  路由.get('/fan-kui', async (请求: Request, 响应: Response): Promise<void> => {
    const 池 = 取池(请求);
    if (!池) {
      响应依赖缺失(响应, '统一反馈', '数据库', 请求);
      return;
    }
    const 查询 = 请求.query as Record<string, unknown>;
    const 产品原始 = 取可选字符串(查询['chan_pin']);
    const 产品 = 产品原始 === undefined ? undefined : 校验白名单('chan_pin', 产品原始, 反馈产品标识清单);
    const 状态 = 取状态清单(查询['fan_kui_zhuang_tai']);
    const 时间 = 解析时间范围(查询);
    const { 页码, 每页条数, 偏移量 } = 解析分页(查询);
    const 关键词原文 = 取可选字符串(查询['guan_jian_ci']);
    if (关键词原文 !== undefined && Array.from(关键词原文).length > 关键词上限) {
      throw new 校验失败(参数错误提示('guan_jian_ci'));
    }
    const 结果 = await 查询反馈列表(池, {
      产品,
      状态,
      开始时间: 时间.开始,
      结束时间: 时间.结束,
      关键词: 关键词原文,
      页码,
      每页条数,
      偏移量,
    });
    成功响应(响应, 结果.行, { ye_ma: 页码, mei_ye_tiao_shu: 每页条数, zong_shu: 结果.总数 });
  });

  路由.get('/fan-kui/:chanPin/:bianHao', async (请求: Request, 响应: Response): Promise<void> => {
    const 池 = 取池(请求);
    if (!池) {
      响应依赖缺失(响应, '统一反馈', '数据库', 请求);
      return;
    }
    const 产品标识 = 校验白名单('chan_pin', String(请求.params['chanPin'] ?? ''), 反馈产品标识清单);
    const 编号 = 取编号(请求.params['bianHao']);
    const 产品 = 取反馈产品(产品标识);
    if (!产品) {
      失败响应(响应, 404, 取文案('反馈', '未找到'), 错误码.记录未找到);
      return;
    }
    const 详情 = await 查询反馈详情(池, 产品, 编号);
    if (详情 === null) {
      失败响应(响应, 404, 取文案('反馈', '未找到'), 错误码.记录未找到);
      return;
    }
    成功响应(响应, 详情);
  });

  路由.post('/fan-kui/hui-fu', 写限流, 封禁审核门禁, async (请求: Request, 响应: Response): Promise<void> => {
    const 池 = 取池(请求);
    if (!池) {
      响应依赖缺失(响应, '统一反馈', '数据库', 请求);
      return;
    }
    const 正文 = (请求.body ?? {}) as Record<string, unknown>;
    const 产品标识 = 校验白名单('chan_pin', 取可选字符串(正文['chan_pin']) ?? '', 反馈产品标识清单);
    const 编号 = 取编号(正文['bian_hao']);
    const 内容 = 取必填字符串(取可选字符串(正文['nei_rong']), 'nei_rong', 回复上限);
    const 产品 = 取反馈产品(产品标识);
    if (!产品 || 产品.回复列 === null) {
      失败响应(响应, 404, 取文案('反馈', '未找到'), 错误码.记录未找到);
      return;
    }
    const 操作者 = (请求 as 认证请求).登录用户;
    const 结果 = await 回复反馈(池, {
      产品,
      编号,
      内容,
      操作者: { 管理员ID: 操作者?.yongHuId ?? null, IP: 取真实IP(请求) ?? '' },
    });
    if (结果 === null) {
      失败响应(响应, 400, 取文案('反馈', '状态不受理'), 错误码.参数有误);
      return;
    }
    成功响应(响应, 结果);
  });

  路由.post('/fan-kui/zhuang-tai', 写限流, 封禁审核门禁, async (请求: Request, 响应: Response): Promise<void> => {
    const 池 = 取池(请求);
    if (!池) {
      响应依赖缺失(响应, '统一反馈', '数据库', 请求);
      return;
    }
    const 正文 = (请求.body ?? {}) as Record<string, unknown>;
    const 产品标识 = 校验白名单('chan_pin', 取可选字符串(正文['chan_pin']) ?? '', 反馈产品标识清单);
    const 编号 = 取编号(正文['bian_hao']);
    const 状态原文 = 取可选字符串(正文['fan_kui_zhuang_tai']) ?? '';
    if (!是管理反馈状态(状态原文)) {
      throw new 校验失败(参数错误提示('fan_kui_zhuang_tai'));
    }
    const 产品 = 取反馈产品(产品标识);
    if (!产品) {
      失败响应(响应, 404, 取文案('反馈', '未找到'), 错误码.记录未找到);
      return;
    }
    const 操作者 = (请求 as 认证请求).登录用户;
    const 更新后 = await 修改反馈状态(池, {
      产品,
      编号,
      状态: 状态原文,
      操作者: { 管理员ID: 操作者?.yongHuId ?? null, IP: 取真实IP(请求) ?? '' },
    });
    if (更新后 === null) {
      失败响应(响应, 400, 取文案('反馈', '状态不受理'), 错误码.参数有误);
      return;
    }
    日志.信息('统一反馈', '反馈状态已更新', { 产品: 产品标识, 反馈编号: 编号, 状态: 状态原文 });
    成功响应(响应, 更新后);
  });

  return 路由;
}
