import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import {
  创建测试应用,
  签发管理令牌,
  授权头,
  创建模拟池,
  创建模拟缓存,
  默认行,
  测试用户编号,
  type 记录查询,
} from './测试辅助';

/**
 * 拆库后账号域表在项目库里是 postgres_fdw 同名外部表：
 * 带目标的 ON CONFLICT 不支持（实测 42P10），列已搬到用户恋爱资料。
 */

const 后端根 = path.resolve(__dirname, '..', '..');
const 账号源 = fs.readFileSync(path.join(后端根, 'src', '路由', '账号.ts'), 'utf8');
const 封禁源 = fs.readFileSync(path.join(后端根, 'src', '路由', '封禁.ts'), 'utf8');
const 建号源 = fs.readFileSync(path.join(后端根, 'scripts', '建测试超管账号.ts'), 'utf8');

function 取语句(记录: 记录查询[], 前缀: string): string[] {
  return 记录.filter((项) => 项.文本.startsWith(前缀)).map((项) => 项.文本);
}

function 封禁处理器(更新行数: (本次: number) => number, 插入行数: number) {
  let 更新次数 = 0;
  return (文本: string, 参数: unknown[]): Record<string, unknown>[] => {
    if (文本.includes('SELECT "管理员", "运营", "审核员"')) {
      return [{ 管理员: true, 运营: false, 审核员: false }];
    }
    if (文本.startsWith('UPDATE "账号封禁"')) {
      更新次数 += 1;
      return 更新行数(更新次数) > 0 ? [{ 用户ID: 参数[0] }] : [];
    }
    if (文本.startsWith('INSERT INTO "账号封禁"')) {
      return 插入行数 > 0 ? [{ 用户ID: 参数[0] }] : [];
    }
    return 默认行(文本);
  };
}

describe('拆库后写适配：禁带目标 ON CONFLICT，账号列改读用户恋爱资料', () => {
  it('账号列表与详情统一从 用户恋爱资料 别名 z 取 默认性别/人设标签，不再读 用户 这两列', async () => {
    const 自备 = 创建模拟池((文本) => 默认行(文本));
    const { 应用 } = 创建测试应用({ 池: 自备.池 });
    const 头 = 授权头(签发管理令牌());
    expect((await request(应用).get('/api/guan-li/zhang-hao-lie-biao').set(头)).status).toBe(200);
    expect((await request(应用).get(`/api/guan-li/zhang-hao-xiang-qing/${测试用户编号}`).set(头)).status).toBe(200);
    const 列表语句 = 自备.查询记录.filter((项) => 项.文本.includes('z."默认性别"'));
    expect(列表语句.length).toBeGreaterThan(0);
    for (const 项 of 列表语句) {
      expect(项.文本).toContain('LEFT JOIN "用户恋爱资料" z ON z."用户ID" = u."ID"');
      expect(项.文本).not.toContain('u."默认性别"');
      expect(项.文本).not.toContain('u."人设标签"');
    }
    expect(账号源).toContain('z."默认性别"');
    expect(账号源).toContain('z."人设标签"');
  });

  it('封禁首次落库：UPDATE 影响 0 行才 INSERT，语句里没有带目标的 ON CONFLICT', async () => {
    const 自备 = 创建模拟池(封禁处理器(() => 0, 1));
    const { 应用 } = 创建测试应用({ 池: 自备.池, 缓存: 创建模拟缓存().缓存, 写上限: 200 });
    const 头 = 授权头(签发管理令牌());
    const 响应 = await request(应用).post('/api/guan-li/feng-jin').set(头).send({ yong_hu_id: 测试用户编号, yuan_yin: 'fan-zuo-bi' });
    expect(响应.status).toBe(201);
    expect(取语句(自备.查询记录, 'UPDATE "账号封禁"')).toHaveLength(1);
    expect(取语句(自备.查询记录, 'INSERT INTO "账号封禁"')).toHaveLength(1);
    for (const 项 of 自备.查询记录) {
      expect(项.文本).not.toMatch(/ON CONFLICT\s*\(\s*"用户ID"\s*\)/);
    }
    expect(封禁源).not.toMatch(/ON CONFLICT\s*\(\s*"用户ID"\s*\)/);
  });

  it('封禁已存在：只走 UPDATE 递增，不再 INSERT', async () => {
    const 自备 = 创建模拟池(封禁处理器(() => 1, 1));
    const { 应用 } = 创建测试应用({ 池: 自备.池, 缓存: 创建模拟缓存().缓存, 写上限: 200 });
    const 头 = 授权头(签发管理令牌());
    expect((await request(应用).post('/api/guan-li/feng-jin').set(头).send({ yong_hu_id: 测试用户编号, yuan_yin: 'fan-zuo-bi' })).status).toBe(201);
    expect(取语句(自备.查询记录, 'UPDATE "账号封禁"')).toHaveLength(1);
    expect(取语句(自备.查询记录, 'INSERT INTO "账号封禁"')).toHaveLength(0);
  });

  it('并发撞号：INSERT 被 DO NOTHING 吞掉后补一次 UPDATE，违规次数只加一', async () => {
    const 自备 = 创建模拟池(封禁处理器(() => 0, 0));
    const { 应用 } = 创建测试应用({ 池: 自备.池, 缓存: 创建模拟缓存().缓存, 写上限: 200 });
    const 头 = 授权头(签发管理令牌());
    expect((await request(应用).post('/api/guan-li/feng-jin').set(头).send({ yong_hu_id: 测试用户编号, yuan_yin: 'fan-zuo-bi' })).status).toBe(201);
    const 更新语句 = 取语句(自备.查询记录, 'UPDATE "账号封禁"');
    expect(更新语句).toHaveLength(2);
    for (const 语句 of 更新语句) {
      expect(语句).toContain('"违规次数" = "违规次数" + 1');
    }
    expect(取语句(自备.查询记录, 'INSERT INTO "账号封禁"')).toHaveLength(1);
  });

  it('建测试超管账号先查重、再插，冲突口径不依赖带目标的 ON CONFLICT', async () => {
    expect(建号源).toContain('SELECT 1 AS "已存在" FROM "用户"');
    expect(建号源).toContain('ON CONFLICT DO NOTHING');
    expect(建号源).not.toMatch(/ON CONFLICT\s*\(\s*"手机号"\s*\)/);
  });
});
