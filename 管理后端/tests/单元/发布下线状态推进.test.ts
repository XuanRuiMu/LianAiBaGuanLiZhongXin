import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { 创建测试应用, 签发管理令牌, 授权头 } from './测试辅助';

const 编号 = '0a1b2c3d-0000-4000-8000-000000000001';

async function 发(路径段: string, 动作: string) {
  const { 应用, 查询记录 } = 创建测试应用();
  const 响应 = await request(应用)
    .post(`/api/guan-li/${路径段}-fa-bu`)
    .set(授权头(签发管理令牌()))
    .send({ mu_biao_id: 编号, dong_zuo: 动作, que_ren: true });
  return { 响应, 查询记录 };
}

function 更新参数(查询记录: Array<{ 文本: string; 参数: unknown[] }>, 表: string): unknown[] {
  const 更新 = 查询记录.find((项) => 项.文本.startsWith(`UPDATE "${表}"`));
  expect(更新, `${表} 没有发起状态推进`).toBeDefined();
  return 更新?.参数 ?? [];
}

describe('FP-17 发布下线状态推进', () => {
  it('实验发布落在运行中，结束就必须从运行中推进', async () => {
    const 发放 = await 发('shi-yan', 'fa_bu');
    expect(发放.响应.status).toBe(200);
    expect(更新参数(发放.查询记录, '实验').slice(0, 3)).toEqual([编号, 'yun_xing_zhong', 'yi_tong_guo']);

    const 结束 = await 发('shi-yan', 'jie_shu');
    expect(结束.响应.status).toBe(200);
    expect(更新参数(结束.查询记录, '实验').slice(0, 3)).toEqual([编号, 'yi_jie_shu', 'yun_xing_zhong']);
  });

  it('活动结束从进行中推进，公告下线从已发布推进', async () => {
    const 活动 = await 发('huo-dong', 'jie_shu');
    expect(活动.响应.status).toBe(200);
    expect(更新参数(活动.查询记录, '活动').slice(0, 3)).toEqual([编号, 'yi_jie_shu', 'jin_xing_zhong']);

    const 公告 = await 发('gong-gao', 'xia_xian');
    expect(公告.响应.status).toBe(200);
    expect(更新参数(公告.查询记录, '公告').slice(0, 3)).toEqual([编号, 'yi_xia_xian', 'yi_fa_bu']);
  });

  it('公告没有结束动作：状态推进表查不到就不发包，回 400', async () => {
    const { 响应, 查询记录 } = await 发('gong-gao', 'jie_shu');
    expect(响应.status).toBe(400);
    expect(查询记录.some((项) => 项.文本.startsWith('UPDATE "公告"'))).toBe(false);
  });
});
