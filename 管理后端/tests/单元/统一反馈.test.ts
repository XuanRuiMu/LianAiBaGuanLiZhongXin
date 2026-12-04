import { describe, expect, it } from 'vitest';
import http from 'node:http';
import { 创建模拟池 } from './测试辅助';
import {
  修改反馈状态,
  回复反馈,
  查询反馈列表,
  查询反馈详情,
  查询反馈统计,
  扫描新反馈,
} from '../../src/反馈/统一反馈';
import { 取反馈产品, 生成反馈直达链接 } from '../../src/反馈/产品注册表';
import { 发送反馈短信 } from '../../src/反馈/短信';
import { 渲染短信模板参数 } from '../../src/配置/新反馈短信';
import { 扫描一轮 } from '../../src/反馈/新反馈轮询';

const 恋爱吧 = 取反馈产品('lianaiba');
const GTA6 = 取反馈产品('gta6');

if (恋爱吧 === undefined || GTA6 === undefined) {
  throw new Error('产品注册表缺少恋爱吧或 GTA6，测试无法执行');
}

interface 假行 {
  [键: string]: unknown;
}

function 建反馈池(映射: Array<{ 匹配: RegExp; 行: 假行[]; 影响?: number }>) {
  return 创建模拟池((文本) => {
    for (const 项 of 映射) {
      if (项.匹配.test(文本)) {
        return 项.行;
      }
    }
    return [];
  });
}

describe('统一反馈归一化查询', () => {
  it('列表把两个产品投影成同一形状，筛选、分页与提交人回填都走同一层', async () => {
    const 自备 = 建反馈池([
      { 匹配: /COUNT\(\*\)/, 行: [{ 总数: '2' }] },
      {
        匹配: /WITH 反馈 AS/,
        行: [
          {
            编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3',
            产品: 'lianaiba',
            提交人: null,
            用户ID: 'df7d1be9-e9e2-4294-9554-29626dca09be',
            提交时间: '2026-12-03T07:46:13.451Z',
            分类: 'gongNengYiChang',
            内容: '提交按钮点不动',
            状态: 'dai_chu_li',
            回复: '',
            回复时间: null,
          },
          {
            编号: 'fk_1764834000_1',
            产品: 'gta6',
            提交人: null,
            用户ID: 'df7d1be9-e9e2-4294-9554-29626dca09be',
            提交时间: '2026-12-03T08:00:00.000Z',
            分类: '缺陷',
            内容: '帧率掉到 20',
            状态: 'chu_li_zhong',
            回复: '已收到，正在排查',
            回复时间: null,
          },
        ],
      },
      {
        匹配: /FROM "用户"/,
        行: [{ ID: 'df7d1be9-e9e2-4294-9554-29626dca09be', 用户名: '玄锐暮', 手机号: '13800000000' }],
      },
      {
        匹配: /FROM "反馈处理记录"/,
        行: [{ 反馈ID: 'fk_1764834000_1', 创建时间: '2026-12-03T09:00:00.000Z' }],
      },
    ]);
    const 结果 = await 查询反馈列表(自备.池, {
      产品: undefined,
      状态: ['dai_chu_li', 'chu_li_zhong'],
      开始时间: '2026-12-01T00:00:00.000Z',
      结束时间: '2026-12-04T00:00:00.000Z',
      关键词: '按钮',
      页码: 2,
      每页条数: 20,
      偏移量: 20,
    });
    expect(结果.总数).toBe(2);
    expect(结果.行).toHaveLength(2);
    expect(结果.行[0].产品名称).toBe('和我恋爱吧');
    expect(结果.行[1].产品名称).toBe('燃烧之陨·GTA6');
    for (const 行 of 结果.行) {
      expect(行.提交人).toBe('玄锐暮');
    }
    expect(结果.行[1].回复时间).toBe('2026-12-03T09:00:00.000Z');
    expect(结果.行[0].回复时间).toBeNull();
    const 列表查询 = 自备.查询记录.find((项) => 项.文本.includes('ORDER BY'));
    expect(列表查询?.文本).toContain('UNION ALL');
    expect(列表查询?.文本).toContain('"状态" = ANY($1::text[])');
    expect(列表查询?.文本).toContain('ILIKE $4');
    expect(列表查询?.文本).toContain('LIMIT $5 OFFSET $6');
    // 外层投影必须带出用户ID，否则提交人回填拿不到人，列表整列空白
    expect(列表查询?.文本).toContain('"用户ID" FROM 反馈');
    expect(列表查询?.参数.slice(0, 1)).toEqual([['dai_chu_li', 'chu_li_zhong']]);
    expect(列表查询?.参数.slice(-2)).toEqual([20, 20]);
  });

  it('产品筛选只投影该产品，未知产品不产生任何查询', async () => {
    const 自备 = 建反馈池([
      { 匹配: /COUNT\(\*\)/, 行: [{ 总数: '0' }] },
      { 匹配: /WITH 反馈 AS/, 行: [] },
    ]);
    await 查询反馈列表(自备.池, { 产品: 'lianaiba', 页码: 1, 每页条数: 20, 偏移量: 0 });
    const 列表查询 = 自备.查询记录.find((项) => 项.文本.includes('ORDER BY'));
    expect(列表查询?.文本).toContain('"意见反馈"');
    expect(列表查询?.文本).not.toContain('GTA6玩家反馈');
    const 空池 = 建反馈池([]);
    const 空结果 = await 查询反馈列表(空池.池, { 产品: 'bu_cun_zai', 页码: 1, 每页条数: 20, 偏移量: 0 });
    expect(空结果.总数).toBe(0);
    expect(空池.查询记录).toHaveLength(0);
  });

  it('关键词里的通配符被转义，不做成宽匹配', async () => {
    const 自备 = 建反馈池([
      { 匹配: /COUNT\(\*\)/, 行: [{ 总数: '0' }] },
      { 匹配: /WITH 反馈 AS/, 行: [] },
    ]);
    await 查询反馈列表(自备.池, { 关键词: '100%_a', 页码: 1, 每页条数: 20, 偏移量: 0 });
    const 列表查询 = 自备.查询记录.find((项) => 项.文本.includes('ORDER BY'));
    expect(列表查询?.参数[0]).toBe('%100\\%\\_a%');
  });

  it('详情带设备与历史，历史按时间倒序，回复时间取最近一次回复记录', async () => {
    const 自备 = 建反馈池([
      {
        匹配: /FROM "意见反馈" WHERE/,
        行: [
          {
            编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3',
            产品: 'lianaiba',
            提交人: null,
            用户ID: 'df7d1be9-e9e2-4294-9554-29626dca09be',
            提交时间: '2026-12-03T07:46:13.451Z',
            分类: 'gongNengYiChang',
            内容: '提交按钮点不动',
            状态: 'yi_hui_fu',
            回复: '已修复，请刷新后重试',
            回复时间: null,
            设备: { 平台: 'windows' },
            附加: { 满意度: 3 },
          },
        ],
      },
      { 匹配: /FROM "用户"/, 行: [{ ID: 'df7d1be9-e9e2-4294-9554-29626dca09be', 用户名: null, 手机号: '13800000000' }] },
      {
        匹配: /FROM "反馈处理记录"/,
        行: [
          { 动作: 'hui_fu', 目标状态: 'yi_hui_fu', 回复内容: '已修复，请刷新后重试', 管理员ID: null, 创建时间: '2026-12-03T09:00:00.000Z' },
          { 动作: 'gai_zhuang_tai', 目标状态: 'chu_li_zhong', 回复内容: null, 管理员ID: null, 创建时间: '2026-12-03T08:30:00.000Z' },
        ],
      },
    ]);
    const 详情 = await 查询反馈详情(自备.池, 恋爱吧, 'd4463c35-bf57-4b01-a922-e7c81a1863d3');
    expect(详情).not.toBeNull();
    expect(详情?.提交人).toBe('138****0000');
    expect(详情?.设备).toEqual({ 平台: 'windows' });
    expect(详情?.附加).toEqual({ 满意度: 3 });
    expect(详情?.历史.map((项) => 项.动作)).toEqual(['hui_fu', 'gai_zhuang_tai']);
    expect(详情?.回复时间).toBe('2026-12-03T09:00:00.000Z');
  });

  it('详情查不到行时返回空，不编造记录', async () => {
    const 自备 = 建反馈池([]);
    expect(await 查询反馈详情(自备.池, GTA6, 'fk_1_1')).toBeNull();
  });

  it('统计把两个产品的原生状态归一到四种管理状态，并给产品分布与趋势', async () => {
    const 自备 = 建反馈池([
      {
        匹配: /GROUP BY "产品", "状态"/,
        行: [
          { 产品: 'lianaiba', 状态: 'dai_chu_li', 数量: '1' },
          { 产品: 'lianaiba', 状态: 'yi_hui_fu', 数量: '2' },
          { 产品: 'gta6', 状态: 'dai_chu_li', 数量: '3' },
        ],
      },
      { 匹配: /date_trunc/, 行: [{ 日期: '2026-12-03', 数量: '6' }] },
    ]);
    const 统计 = await 查询反馈统计(自备.池);
    expect(统计.总数).toBe(6);
    expect(统计.待处理).toBe(4);
    expect(统计.按状态.yi_hui_fu).toBe(2);
    expect(统计.按产品).toEqual([
      { 键: 'lianaiba', 名称: '和我恋爱吧', 总数: 3, 待处理: 1 },
      { 键: 'gta6', 名称: '燃烧之陨·GTA6', 总数: 3, 待处理: 3 },
    ]);
    expect(统计.趋势).toEqual([{ 日期: '2026-12-03', 数量: 6 }]);
  });
});

describe('统一反馈写入口', () => {
  const 操作者 = { 管理员ID: '22222222-2222-4222-8222-222222222222', IP: '10.0.0.1' };

  it('恋爱吧回复：更新产品表命中一行后写通知、处理记录与审计', async () => {
    const 自备 = 建反馈池([
      { 匹配: /^UPDATE "意见反馈"/, 行: [{ 编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3' }], 影响: 1 },
      { 匹配: /FROM "意见反馈" WHERE/, 行: [{ 用户ID: 'df7d1be9-e9e2-4294-9554-29626dca09be' }] },
      { 匹配: /information_schema\.columns/, 行: [{ 有: 1 }] },
      { 匹配: /^INSERT INTO "通知"/, 行: [], 影响: 1 },
      { 匹配: /^INSERT INTO "反馈处理记录"/, 行: [], 影响: 1 },
      { 匹配: /^INSERT INTO "审计日志"/, 行: [], 影响: 1 },
    ]);
    const 结果 = await 回复反馈(自备.池, { 产品: 恋爱吧, 编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3', 内容: '已修复，请刷新后重试', 操作者 });
    expect(结果).not.toBeNull();
    expect(结果?.用户可见).toBe(true);
    expect(结果?.通知方式).toBe('zhan_nei_tong_zhi');
    const 更新 = 自备.查询记录.find((项) => 项.文本.startsWith('UPDATE "意见反馈"'));
    expect(更新?.文本).toContain('"状态" = $1');
    expect(更新?.文本).toContain('"管理备注" = $2');
    expect(更新?.文本).toContain('"状态" = ANY($4::text[])');
    expect(更新?.参数[0]).toBe('yiJieJue');
    expect(更新?.参数[3]).toEqual(['xinJian', 'chuLiZhong']);
    const 通知 = 自备.查询记录.find((项) => 项.文本.startsWith('INSERT INTO "通知"'));
    expect(通知?.文本).toContain('"关联反馈ID"');
    expect(通知?.参数[1]).toBe('df7d1be9-e9e2-4294-9554-29626dca09be');
    expect(通知?.参数[2]).toBe('你的意见反馈有新回复');
    expect(通知?.参数[3]).toBe('已修复，请刷新后重试');
    expect(通知?.参数[4]).toBe('d4463c35-bf57-4b01-a922-e7c81a1863d3');
    const 记录 = 自备.查询记录.find((项) => 项.文本.startsWith('INSERT INTO "反馈处理记录"'));
    expect(记录?.参数.slice(0, 5)).toEqual(['lianaiba', 'd4463c35-bf57-4b01-a922-e7c81a1863d3', 'hui_fu', 'yi_hui_fu', '已修复，请刷新后重试']);
    expect(自备.查询记录.some((项) => 项.文本.startsWith('INSERT INTO "审计日志"') && 项.参数.includes('guan_li_hui_fu_fan_kui'))).toBe(true);
  });

  it('未上关联反馈列时通知插入退回四列，不因缺列失败', async () => {
    const 自备 = 建反馈池([
      { 匹配: /^UPDATE "意见反馈"/, 行: [{ 编号: 'x' }], 影响: 1 },
      { 匹配: /FROM "意见反馈" WHERE/, 行: [{ 用户ID: 'df7d1be9-e9e2-4294-9554-29626dca09be' }] },
      { 匹配: /information_schema\.columns/, 行: [] },
      { 匹配: /^INSERT INTO "通知"/, 行: [], 影响: 1 },
      { 匹配: /^INSERT INTO "反馈处理记录"/, 行: [], 影响: 1 },
      { 匹配: /^INSERT INTO "审计日志"/, 行: [], 影响: 1 },
    ]);
    await 回复反馈(自备.池, { 产品: 恋爱吧, 编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3', 内容: '收到', 操作者 });
    const 通知 = 自备.查询记录.find((项) => 项.文本.startsWith('INSERT INTO "通知"'));
    expect(通知?.文本).not.toContain('"关联反馈ID"');
    expect(通知?.参数).toHaveLength(4);
  });

  it('GTA6 回复写回自己的表且如实声明用户端不可见', async () => {
    const 自备 = 建反馈池([
      { 匹配: /^UPDATE "GTA6玩家反馈"/, 行: [{ 编号: 'fk_1_1' }], 影响: 1 },
      { 匹配: /^INSERT INTO "反馈处理记录"/, 行: [], 影响: 1 },
      { 匹配: /^INSERT INTO "审计日志"/, 行: [], 影响: 1 },
    ]);
    const 结果 = await 回复反馈(自备.池, { 产品: GTA6, 编号: 'fk_1_1', 内容: '已知问题，下版本修复', 操作者 });
    expect(结果?.用户可见).toBe(false);
    expect(结果?.通知方式).toBe('wei_jie_ru');
    const 更新 = 自备.查询记录.find((项) => 项.文本.startsWith('UPDATE "GTA6玩家反馈"'));
    expect(更新?.参数[0]).toBe('已回复');
    expect(更新?.参数[1]).toBe('已知问题，下版本修复');
    expect(自备.查询记录.some((项) => 项.文本.startsWith('INSERT INTO "通知"'))).toBe(false);
  });

  it('状态不允许回复时命中 0 行，整笔不落通知也不落记录', async () => {
    const 自备 = 建反馈池([{ 匹配: /^UPDATE/, 行: [], 影响: 0 }]);
    const 结果 = await 回复反馈(自备.池, { 产品: 恋爱吧, 编号: 'x', 内容: '收到', 操作者 });
    expect(结果).toBeNull();
    expect(自备.查询记录).toHaveLength(1);
    expect(自备.查询记录.some((项) => 项.文本.startsWith('INSERT'))).toBe(false);
  });

  it('改状态命中 0 行返回空，已撤回的行不再被改写', async () => {
    const 自备 = 建反馈池([{ 匹配: /^UPDATE/, 行: [], 影响: 0 }]);
    expect(await 修改反馈状态(自备.池, { 产品: 恋爱吧, 编号: 'x', 状态: 'yi_guan_bi', 操作者 })).toBeNull();
    const 更新 = 自备.查询记录[0].文本;
    expect(更新).toContain("'yiCheHui'");
    expect(自备.查询记录[0].参数[0]).toBe('yiJuJue');
  });
});

describe('新反馈扫描与短信通知', () => {
  it('扫描按时间升序、带上限，只投影需要的四列', async () => {
    const 自备 = 建反馈池([
      {
        匹配: /FROM "GTA6玩家反馈" WHERE/,
        行: [
          { 编号: 'fk_2', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '建议', 内容: '加个地图' },
          { 编号: 'fk_1', 提交时间: '2026-12-04T01:00:00.000Z', 分类: '缺陷', 内容: '卡顿' },
        ],
      },
    ]);
    const 结果 = await 扫描新反馈(自备.池, GTA6, '2026-12-04T00:00:00.000Z', 10);
    expect(结果.map((项) => 项.编号)).toEqual(['fk_1', 'fk_2']);
    expect(自备.查询记录[0].文本).toContain('to_timestamp');
    expect(自备.查询记录[0].文本).toContain('LIMIT $2');
  });

  it('短信模板参数按配置映射产品、编号、分类与链接', () => {
    const 参数 = 渲染短信模板参数({
      产品名称: '和我恋爱吧',
      编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3',
      提交时间: '2026-12-03T07:46:13.451Z',
      分类: 'gongNengYiChang',
      正文: '字'.repeat(140),
      链接: 生成反馈直达链接('https://guanli.xuanruimu.top/', 'lianaiba', 'd4463c35-bf57-4b01-a922-e7c81a1863d3'),
    });
    expect(参数.chan_pin).toBe('和我恋爱吧');
    expect(参数.bian_hao).toBe('d4463c35-bf57-4b01-a922-e7c81a1863d3');
    expect(参数.fen_lei).toBe('gongNengYiChang');
    expect(参数.lian_jie).toBe('https://guanli.xuanruimu.top/fan-kui?fan_kui=lianaiba%3Ad4463c35-bf57-4b01-a922-e7c81a1863d3');
    expect(Array.from(渲染短信模板参数({ 产品名称: '产'.repeat(200), 编号: 'x', 提交时间: '', 分类: '', 正文: '', 链接: '' }).chan_pin)).toHaveLength(120);
  });

  it('短信客户端按内部令牌投递，503 判通道未就绪、502 判可重试', async () => {
    const 收到: Array<{ 头: http.IncomingHttpHeaders; 体: string }> = [];
    const 状态 = { 值: 200 };
    const 服务 = http.createServer((请求, 响应) => {
      let 体 = '';
      请求.on('data', (块) => (体 += 块.toString('utf8')));
      请求.on('end', () => {
        收到.push({ 头: 请求.headers, 体 });
        响应.writeHead(状态.值, { 'content-type': 'application/json' });
        响应.end(JSON.stringify({ cheng_gong: true, shu_ju: { qing_qiu_id: 'REQ-1', ye_wu_id: 'BIZ-1' } }));
      });
    });
    await new Promise<void>((解析) => 服务.listen(0, '127.0.0.1', () => 解析()));
    const 端口 = (服务.address() as import('node:net').AddressInfo).port;
    const 配置 = { 内部地址: `http://127.0.0.1:${端口}/`, 内部令牌: 'nei-bu-ling-pai', 收件人: ['16622370059'] };
    const 内容 = {
      产品名称: '和我恋爱吧',
      编号: 'abc',
      提交时间: '2026-12-04T00:00:00.000Z',
      分类: '缺陷',
      正文: '正文',
      链接: 'https://guanli.xuanruimu.top/fan-kui?fan_kui=lianaiba%3Aabc',
    };
    try {
      const 成功 = await 发送反馈短信(配置, '16622370059', 内容);
      expect(成功).toMatchObject({ cheng_gong: true, hui_zhi: { qing_qiu_id: 'REQ-1' } });
      expect(收到[0].头['x-nei-bu-ling-pai']).toBe('nei-bu-ling-pai');
      expect(JSON.parse(收到[0].体)).toMatchObject({ shou_ji_hao: '16622370059', mo_ban_can_shu: { chan_pin: '和我恋爱吧' } });

      状态.值 = 503;
      expect(await 发送反馈短信(配置, '16622370059', 内容)).toMatchObject({ cheng_gong: false, lei_xing: '通道未就绪' });
      状态.值 = 502;
      expect(await 发送反馈短信(配置, '16622370059', 内容)).toMatchObject({ cheng_gong: false, lei_xing: '可重试' });
    } finally {
      服务.close();
    }
  });

  it('扫描一轮：首轮只记游标不发短信，之后只对新增编号发一次', async () => {
    const 缓存表 = new Map<string, string>();
    const 缓存 = {
      get: async (键: string): Promise<string | null> => 缓存表.get(键) ?? null,
      set: async (键: string, 值: string): Promise<unknown> => {
        缓存表.set(键, 值);
        return 'OK';
      },
      del: async (): Promise<unknown> => 0,
      publish: async (): Promise<unknown> => 0,
      setNx: async (键: string, 值: string): Promise<boolean> => {
        if (缓存表.has(键)) {
          return false;
        }
        缓存表.set(键, 值);
        return true;
      },
      subscribe: async (): Promise<() => void> => () => undefined,
    };
    const 自备 = 建反馈池([
      {
        匹配: /FROM "意见反馈" WHERE/,
        行: [{ 编号: 'd4463c35-bf57-4b01-a922-e7c81a1863d3', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '按钮坏了' }],
      },
      { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
    ]);
    const 基础 = { 池: 自备.池, 缓存, 公网地址: 'https://guanli.xuanruimu.top', 间隔毫秒: 60000, 通知方式: 'duan-xin' as const };
    const 未配置 = { 内部地址: 'http://127.0.0.1:9', 内部令牌: '', 收件人: [] as string[] };
    expect(await 扫描一轮({ ...基础, 短信配置: 未配置 })).toBe(0);
    expect(自备.查询记录.filter((项) => 项.文本.startsWith('SELECT') && 项.文本.includes('FROM "意见反馈"'))).toHaveLength(0);
    expect(缓存表.get('guan_li_fan_kui_you_biao:lianaiba')).toBeDefined();
    缓存表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:59:00.000Z');
    expect(await 扫描一轮({ ...基础, 短信配置: 未配置 })).toBe(0);
    expect(自备.查询记录.filter((项) => 项.文本.includes('FROM "意见反馈"'))).toHaveLength(1);
  });
});

describe('新反馈短信去重、重试上限与降级', () => {
  function 建缓存() {
    const 表 = new Map<string, string>();
    return {
      表,
      缓存: {
        get: async (键: string): Promise<string | null> => 表.get(键) ?? null,
        set: async (键: string, 值: string): Promise<unknown> => {
          表.set(键, 值);
          return 'OK';
        },
        del: async (键: string): Promise<unknown> => (表.delete(键) ? 1 : 0),
        publish: async (): Promise<unknown> => 0,
        subscribe: async (): Promise<() => void> => () => undefined,
        setNx: async (键: string, 值: string): Promise<boolean> => {
          if (表.has(键)) {
            return false;
          }
          表.set(键, 值);
          return true;
        },
      },
    };
  }

  async function 建短信服务(状态码: number) {
    const 收到: string[] = [];
    const 服务 = http.createServer((请求, 响应) => {
      let 体 = '';
      请求.on('data', (块) => (体 += 块.toString('utf8')));
      请求.on('end', () => {
        收到.push(体);
        响应.writeHead(状态码, { 'content-type': 'application/json' });
        响应.end(JSON.stringify({ cheng_gong: 状态码 === 200, shu_ju: { qing_qiu_id: 'REQ-1', ye_wu_id: 'BIZ-1' } }));
      });
    });
    await new Promise<void>((解析) => 服务.listen(0, '127.0.0.1', () => 解析()));
    const 端口 = (服务.address() as import('node:net').AddressInfo).port;
    return { 收到, 服务, 配置: { 内部地址: `http://127.0.0.1:${端口}`, 内部令牌: 'ling-pai', 收件人: ['16622370059'] } };
  }

  it('新增反馈发出后写去重键，第二轮同编号不再重发', async () => {
    const { 表, 缓存 } = 建缓存();
    const 短信 = await 建短信服务(200);
    try {
      const 自备 = 建反馈池([
        {
          匹配: /FROM "意见反馈" WHERE/,
          行: [{ 编号: 'fk_1', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '按钮坏了' }],
        },
        { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
      ]);
      表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
      const 基础 = { 池: 自备.池, 缓存, 短信配置: 短信.配置, 公网地址: 'https://guanli.xuanruimu.top', 间隔毫秒: 60000, 通知方式: 'duan-xin' as const };
      expect(await 扫描一轮(基础)).toBe(1);
      expect(短信.收到).toHaveLength(1);
      expect(JSON.parse(短信.收到[0]).shou_ji_hao).toBe('16622370059');
      expect([...表.keys()].some((键) => 键.startsWith('guan_li_fan_kui_tong_zhi:lianaiba:fk_1:') && 表.get(键)!.includes('已发出'))).toBe(true);

      // 游标回拨模拟重扫：去重键在，仍不重发
      表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
      自备.查询记录.length = 0;
      expect(await 扫描一轮(基础)).toBe(0);
      expect(短信.收到).toHaveLength(1);
    } finally {
      短信.服务.close();
    }
  });

  it('发送失败按上限重试 3 次后放弃并落失败标记', async () => {
    const { 表, 缓存 } = 建缓存();
    const 短信 = await 建短信服务(502);
    try {
      const 自备 = 建反馈池([
        {
          匹配: /FROM "意见反馈" WHERE/,
          行: [{ 编号: 'fk_2', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '按钮坏了' }],
        },
        { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
      ]);
      表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
      const 基础 = { 池: 自备.池, 缓存, 短信配置: 短信.配置, 公网地址: 'https://guanli.xuanruimu.top', 间隔毫秒: 60000, 通知方式: 'duan-xin' as const };
      expect(await 扫描一轮(基础)).toBe(0);
      expect(短信.收到).toHaveLength(3);
      expect([...表.keys()].some((键) => 键.startsWith('guan_li_fan_kui_tong_zhi:lianaiba:fk_2:') && 表.get(键)!.includes('发送失败'))).toBe(true);
    } finally {
      短信.服务.close();
    }
  });

  it('发送方 503（通道未就绪）不重试，告警降级', async () => {
    const { 表, 缓存 } = 建缓存();
    const 短信 = await 建短信服务(503);
    try {
      const 自备 = 建反馈池([
        {
          匹配: /FROM "意见反馈" WHERE/,
          行: [{ 编号: 'fk_3', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '按钮坏了' }],
        },
        { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
      ]);
      表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
      const 基础 = { 池: 自备.池, 缓存, 短信配置: 短信.配置, 公网地址: 'https://guanli.xuanruimu.top', 间隔毫秒: 60000, 通知方式: 'duan-xin' as const };
      expect(await 扫描一轮(基础)).toBe(0);
      expect(短信.收到).toHaveLength(1);
      expect([...表.keys()].some((键) => 键.startsWith('guan_li_fan_kui_tong_zhi:lianaiba:fk_3:') && 表.get(键)!.includes('通道未就绪'))).toBe(true);
    } finally {
      短信.服务.close();
    }
  });

  it('本仓缺少令牌或收件人时直接判通道未配置，一个请求都不发', async () => {
    const { 表, 缓存 } = 建缓存();
    const 短信 = await 建短信服务(200);
    try {
      const 自备 = 建反馈池([
        {
          匹配: /FROM "意见反馈" WHERE/,
          行: [{ 编号: 'fk_4', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '按钮坏了' }],
        },
        { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
      ]);
      表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
      const 基础 = { 池: 自备.池, 缓存, 公网地址: 'https://guanli.xuanruimu.top', 间隔毫秒: 60000, 通知方式: 'duan-xin' as const };
      const 无令牌 = { 内部地址: 短信.配置.内部地址, 内部令牌: '', 收件人: ['16622370059'] };
      expect(await 扫描一轮({ ...基础, 短信配置: 无令牌 })).toBe(0);
      const 无收件人 = { 内部地址: 短信.配置.内部地址, 内部令牌: 'ling-pai', 收件人: [] as string[] };
      expect(await 扫描一轮({ ...基础, 短信配置: 无收件人 })).toBe(0);
      expect(短信.收到).toHaveLength(0);
    } finally {
      短信.服务.close();
    }
  });
});

describe('通知方式默认只写日志', () => {
  it('ri-zhi 模式一个新请求都不发，且不抛错', async () => {
    const 缓存表 = new Map<string, string>();
    const 缓存 = {
      get: async (键: string): Promise<string | null> => 缓存表.get(键) ?? null,
      set: async (键: string, 值: string): Promise<unknown> => {
        缓存表.set(键, 值);
        return 'OK';
      },
      del: async (): Promise<unknown> => 0,
      publish: async (): Promise<unknown> => 0,
      subscribe: async (): Promise<() => void> => () => undefined,
      setNx: async (): Promise<boolean> => true,
    };
    const 自备 = 建反馈池([
      {
        匹配: /FROM "意见反馈" WHERE/,
        行: [{ 编号: 'fk_log', 提交时间: '2026-12-04T02:00:00.000Z', 分类: '缺陷', 内容: '只记日志' }],
      },
      { 匹配: /FROM "GTA6玩家反馈" WHERE/, 行: [] },
    ]);
    缓存表.set('guan_li_fan_kui_you_biao:lianaiba', '2026-12-04T01:00:00.000Z');
    const 结果 = await 扫描一轮({
      池: 自备.池,
      缓存,
      短信配置: { 内部地址: 'http://127.0.0.1:9', 内部令牌: 'ling-pai', 收件人: ['16622370059'] },
      公网地址: 'https://guanli.xuanruimu.top',
      间隔毫秒: 60000,
      通知方式: 'ri-zhi',
    });
    expect(结果).toBe(0);
    expect(缓存表.get('guan_li_fan_kui_you_biao:lianaiba')).toBeDefined();
  });
});
