import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { 创建模拟池, 创建测试应用, 签发管理令牌, 授权头 } from './测试辅助';

const 编号 = '0a1b2c3d-0000-4000-8000-000000000001';

function 建应用() {
  const { 池, 查询记录 } = 创建模拟池((文本) => {
    if (文本.includes('SELECT "管理员"')) {
      return [{ 管理员: true, 运营: false, 审核员: false }];
    }
    if (文本.includes('COUNT(*)')) {
      return [{ 总数: '1' }];
    }
    if (文本.includes('FROM "用户" u')) {
      return [{
        ID: 编号,
        手机号: '+8613900000002',
        用户名: '测试超级管理员',
        昵称: '',
        管理员: true,
        运营: false,
        审核员: false,
      }];
    }
    return [];
  });
  return { 应用: 创建测试应用({ 池: 池 }).应用, 查询记录 };
}

describe('FP-17 账号手机号掩码', () => {
  it('E.164 手机号在列表与详情里都掩码，解密接口才回明文', async () => {
    const { 应用 } = 建应用();
    const 头 = 授权头(签发管理令牌());

    const 列表 = await request(应用).get('/api/guan-li/zhang-hao-lie-biao').set(头);
    expect(列表.status).toBe(200);
    expect(列表.body.shu_ju[0].手机号).toBe('139****0002');

    const 详情 = await request(应用).get(`/api/guan-li/zhang-hao-xiang-qing/${编号}`).set(头);
    expect(详情.status).toBe(200);
    expect(详情.body.shu_ju.手机号).toBe('139****0002');

    const 解密 = await request(应用).get(`/api/guan-li/zhang-hao-jie-mi/${编号}`).set(头);
    expect(解密.status).toBe(200);
    expect(解密.body.shu_ju.手机号).toBe('+8613900000002');
  });
});
