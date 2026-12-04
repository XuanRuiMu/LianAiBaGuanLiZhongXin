import request from 'supertest';
import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { 创建应用, 是否允许源地址 } from '../../src/应用';
import { 创建模拟缓存, 创建模拟池, 默认行, 创建测试应用, 签发管理令牌, 授权头, 是角色查询 } from './测试辅助';
import { 清空管理员缓存 } from '../../src/中间件/管理员';
import crypto from 'node:crypto';

const 手机号 = '13800000000';
const 密码 = 'abcd1234';
const 哈希 = bcrypt.hashSync(密码, 4);

function 建应用(存在用户: boolean) {
  const 模拟池 = 创建模拟池((文本) => {
    if (文本.includes('WHERE "手机号" = ANY($1::text[])')) {
      return 存在用户
        ? [{ ID: '11111111-1111-4111-8111-111111111111', 手机号, 用户名: '测试管理员', 密码哈希: 哈希 }]
        : [];
    }
    return 默认行(文本);
  });
  const 模拟缓存 = 创建模拟缓存();
  const 应用 = 创建应用({ 池: 模拟池.池, 缓存: 模拟缓存.缓存 });
  return { 应用, 缓存表: 模拟缓存.表, 查询记录: 模拟池.查询记录 };
}

describe('YH-121 登录失败限流', () => {
  it('同一对端同一账号连错 5 次后第 6 次直接 429，且带 retryAfterMs', async () => {
    const { 应用, 缓存表 } = 建应用(false);
    for (let 序 = 0; 序 < 5; 序 += 1) {
      const 响应 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 密码 });
      expect(响应.status).toBe(400);
    }
    const 锁后 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 密码 });
    expect(锁后.status).toBe(429);
    expect(Number(锁后.body.retryAfterMs)).toBeGreaterThan(0);
    expect([...缓存表.keys()].some((键) => 键.includes('guan_li_deng_lu_shi_bai:dui-duan:'))).toBe(true);
    expect([...缓存表.keys()].some((键) => 键.includes('guan_li_deng_lu_shi_bai:zhang-hao:'))).toBe(true);
  });

  it('密码错误同样计数，登录成功清空对端与账号两条计数键', async () => {
    const { 应用, 缓存表 } = 建应用(true);
    for (let 序 = 0; 序 < 4; 序 += 1) {
      const 响应 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 'wrong1234' });
      expect(响应.status).toBe(400);
    }
    expect([...缓存表.keys()].filter((键) => 键.startsWith('guan_li_deng_lu_shi_bai:')).length).toBe(2);
    const 成功 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 密码 });
    expect(成功.status).toBe(200);
    expect([...缓存表.keys()].filter((键) => 键.startsWith('guan_li_deng_lu_shi_bai:'))).toEqual([]);
    const 再错 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 'wrong1234' });
    expect(再错.status).toBe(400);
  });

  it('账号库存 E.164，登录按本地号与 +86 两种形态一起查，不留「账号存在却登不上」', async () => {
    const { 应用, 查询记录 } = 建应用(false);
    await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 密码 });
    const 登录查询 = 查询记录.find((条) => 条.文本.includes('FROM "用户" WHERE "手机号"'));
    expect(登录查询).toBeDefined();
    expect(登录查询!.文本).toContain('= ANY($1::text[])');
    expect(登录查询!.参数[0]).toEqual([手机号, `+86${手机号}`]);
  });

  it('无管理角色账号密码正确也 403，不放行任何无 账号权限 行的账号', async () => {
    const 模拟池 = 创建模拟池((文本) => {
      if (文本.includes('WHERE "手机号" = ANY($1::text[])')) {
        return [{ ID: '11111111-1111-4111-8111-111111111111', 手机号, 用户名: '普通用户', 密码哈希: 哈希 }];
      }
      if (是角色查询(文本)) return [];
      return 默认行(文本);
    });
    const 应用 = 创建应用({ 池: 模拟池.池, 缓存: 创建模拟缓存().缓存 });
    清空管理员缓存();
    const 响应 = await request(应用).post('/api/guan-li/deng-lu').send({ shou_ji_hao: 手机号, mi_ma: 密码 });
    expect(响应.status).toBe(403);
  });
});

describe('YH-122 用户编号锚点补登', () => {
  it('管理员首次带令牌访问就在本地锚点表补登 ID，且同一进程后续请求不重复写', async () => {
    const 编号 = crypto.randomUUID();
    const { 应用, 查询记录 } = 创建测试应用();
    const 请求头 = 授权头(签发管理令牌({ yongHuId: 编号 }));
    const 首次 = await request(应用).get('/api/guan-li/zhang-hao-lie-biao').set(请求头);
    expect(首次.status).toBe(200);
    const 补登 = 查询记录.filter((条) => 条.文本.includes('INSERT INTO "用户编号"'));
    expect(补登).toHaveLength(1);
    expect(补登[0].参数).toEqual([编号]);
    await request(应用).get('/api/guan-li/zhang-hao-lie-biao').set(请求头);
    expect(查询记录.filter((条) => 条.文本.includes('INSERT INTO "用户编号"'))).toHaveLength(1);
  });
});

describe('YH-121 源地址闸门与公网部署开关', () => {
  it('默认只放行内网来源，公网地址被拒', () => {
    delete process.env.YUN_XU_GONG_WANG_LAI_YUAN;
    delete process.env.NEI_WANG_BAI_MING_DAN;
    expect(是否允许源地址('127.0.0.1')).toBe(true);
    expect(是否允许源地址('47.86.40.118')).toBe(false);
  });

  it('YUN_XU_GONG_WANG_LAI_YUAN=1 时放行公网来源，内网白名单一旦非空仍以白名单为准', () => {
    process.env.YUN_XU_GONG_WANG_LAI_YUAN = '1';
    delete process.env.NEI_WANG_BAI_MING_DAN;
    expect(是否允许源地址('47.86.40.118')).toBe(true);
    process.env.NEI_WANG_BAI_MING_DAN = '47.86.40.118';
    expect(是否允许源地址('47.86.40.118')).toBe(true);
    expect(是否允许源地址('1.2.3.4')).toBe(false);
    delete process.env.YUN_XU_GONG_WANG_LAI_YUAN;
    delete process.env.NEI_WANG_BAI_MING_DAN;
  });
});
