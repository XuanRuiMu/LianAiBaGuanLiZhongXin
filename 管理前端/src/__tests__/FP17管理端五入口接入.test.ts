import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { 路由表 } from '../router/路由表';
import { 使用登录仓库 } from '../stores/登录';
import { 账号文案 } from '../文案/账号';
import { 审计文案 } from '../文案/审计';
import { 审核文案 } from '../文案/审核';

const 已处理 = { yi_chu_li: true };

vi.mock('../api/探针', () => ({
  就绪检查: vi.fn().mockResolvedValue({ zhuang_tai: 'jiu_xu', jiu_xu: true, kui: [] }),
}));

vi.mock('../api/会话', () => ({
  我的身份: vi.fn().mockResolvedValue({ yong_hu_id: 'yi', jiao_se: 'chao_guan', neng_li: ['cha_kan', 'gao_we'] }),
  管理登录: vi.fn(),
  刷新管理令牌: vi.fn().mockRejectedValue(new Error('wei-deng-lu')),
  管理登出: vi.fn().mockResolvedValue({ yi_tui_chu: true }),
}));

vi.mock('../api/管理', () => ({
  账号列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  账号详情: vi.fn().mockResolvedValue({
    ID: '0a1b2c3d-0000-0000-0000-000000000001',
    手机号: '138****0000',
    用户名: 'xuan-rui-mu',
    昵称: '玄锐暮',
  }),
  解密手机号: vi.fn().mockResolvedValue({
    ID: '0a1b2c3d-0000-0000-0000-000000000001',
    手机号: '+8613800000001',
    用户名: 'xuan-rui-mu',
    昵称: '玄锐暮',
  }),
  授予角色: vi.fn(),
  回收角色: vi.fn(),
  接管角色: vi.fn(),
  结束接管: vi.fn(),
  聊天消息: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  好友消息: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  记忆列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  对话摘要列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  关键事件列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  接管记录列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  评估列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  思考记录列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  思考记录详情: vi.fn().mockResolvedValue({}),
  思考说明: vi.fn().mockResolvedValue({}),
  封禁记录: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  写入封禁: vi.fn(),
  账号封禁列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  解封账号: vi.fn(),
  审核申诉: vi.fn(),
  审计日志: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  审计保留: vi.fn().mockResolvedValue({ zong_shu: 0 }),
  导出审计: vi.fn().mockResolvedValue({
    shui_yin: 'dao_chu_shui_yin:yi:2026-12-04T00:00:00.000Z:SP-2026-001',
    shen_pi_dan: 'SP-2026-001',
    lie_biao: [{ ID: 'shen-ji-1', 用户ID: 'yi', IP: '127.0.0.1', 事件类型: 'guan_li_jie_mi_shou_ji_hao', 详情: { 动作明细: 'ming-xi' }, 类型: 'guan_li', 创建时间: '2026-12-04 10:00:00' }],
  }),
  注册统计: vi.fn().mockResolvedValue({ lie_biao: [] }),
  消息统计: vi.fn().mockResolvedValue({ lie_biao: [] }),
  好感度统计: vi.fn().mockResolvedValue({}),
  留存统计: vi.fn().mockResolvedValue({ lie_biao: [] }),
  用量统计: vi.fn().mockResolvedValue({ lie_biao: [] }),
  埋点字典: vi.fn().mockResolvedValue({}),
  指标概览: vi.fn(),
  审核列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
  审核新建: vi.fn(),
  审核初审: vi.fn(),
  审核复审: vi.fn(),
  审核多项处理: vi.fn(),
  审核发布: vi.fn().mockResolvedValue(已处理),
  处理记录列表: vi.fn().mockResolvedValue({ 行: [], 分页: undefined }),
}));

const 接口 = await import('../api/管理');

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();
  使用登录仓库().设置身份('chao_guan', ['cha_kan', 'gao_we']);
});

function 取按钮(包装: ReturnType<typeof mount>, 文本: string) {
  return 包装.findAll('button').find((项) => 项.text() === 文本);
}

describe('FP-17 管理中心五入口接入', () => {
  it('审核运营：公告页签的发布与下线都先过确认层，确认后按白名单路径提交', async () => {
    const { default: 审核运营页 } = await import('../views/审核运营.vue');
    const 包装 = mount(审核运营页);
    await flushPromises();
    await 取按钮(包装, 审核文案.公告标签)?.trigger('click');
    await flushPromises();

    await 包装.find('[data-testid="fa-bu-mu-biao"]').setValue('0a1b2c3d-0000-0000-0000-000000000002');
    await 包装.find('[data-testid="fa-bu-an-niu"]').trigger('click');
    expect(包装.find('[data-testid="shen-he-que-ren-ceng"]').exists()).toBe(true);
    expect(接口.审核发布).not.toHaveBeenCalled();
    await 包装.find('[data-testid="que-ren-que-ren"]').trigger('click');
    await flushPromises();
    expect(接口.审核发布).toHaveBeenCalledWith('gong_gao', {
      mu_biao_id: '0a1b2c3d-0000-0000-0000-000000000002',
      dong_zuo: 'fa_bu',
      que_ren: true,
    });

    await 包装.find('[data-testid="xia-xian-an-niu"]').trigger('click');
    await 包装.find('[data-testid="que-ren-que-ren"]').trigger('click');
    await flushPromises();
    expect(接口.审核发布).toHaveBeenLastCalledWith('gong_gao', {
      mu_biao_id: '0a1b2c3d-0000-0000-0000-000000000002',
      dong_zuo: 'xia_xian',
      que_ren: true,
    });
  });

  it('审核运营：活动与实验页签给出结束动作，取消确认不发请求', async () => {
    const { default: 审核运营页 } = await import('../views/审核运营.vue');
    const 包装 = mount(审核运营页);
    await flushPromises();
    await 取按钮(包装, 审核文案.活动标签)?.trigger('click');
    await flushPromises();

    await 包装.find('[data-testid="fa-bu-mu-biao"]').setValue('0a1b2c3d-0000-0000-0000-000000000003');
    await 包装.find('[data-testid="jie-shu-an-niu"]').trigger('click');
    await 包装.find('[data-testid="que-ren-qu-xiao"]').trigger('click');
    await flushPromises();
    expect(接口.审核发布).not.toHaveBeenCalled();

    await 包装.find('[data-testid="jie-shu-an-niu"]').trigger('click');
    await 包装.find('[data-testid="que-ren-que-ren"]').trigger('click');
    await flushPromises();
    expect(接口.审核发布).toHaveBeenCalledWith('huo_dong', {
      mu_biao_id: '0a1b2c3d-0000-0000-0000-000000000003',
      dong_zuo: 'jie_shu',
      que_ren: true,
    });
  });

  it('账号详情：解密手机号必须确认，确认后显示明文并提示成功', async () => {
    const 路由器 = createRouter({ history: createMemoryHistory(), routes: 路由表 });
    await 路由器.push('/zhang-hao/0a1b2c3d-0000-0000-0000-000000000001');
    await 路由器.isReady();
    const { default: 账号详情页 } = await import('../views/账号详情.vue');
    const 包装 = mount(账号详情页, { global: { plugins: [路由器] } });
    await flushPromises();
    expect(包装.text()).toContain('138****0000');
    expect(包装.text()).not.toContain('+8613800000001');

    await 包装.find('[data-testid="jie-mi-shou-ji-hao"]').trigger('click');
    expect(包装.find('[data-testid="jie-mi-que-ren-ceng"]').exists()).toBe(true);
    expect(接口.解密手机号).not.toHaveBeenCalled();
    await 包装.find('[data-testid="que-ren-que-ren"]').trigger('click');
    await flushPromises();
    expect(接口.解密手机号).toHaveBeenCalledWith('0a1b2c3d-0000-0000-0000-000000000001');
    expect(包装.text()).toContain('+8613800000001');
    expect(包装.text()).toContain(账号文案.解密成功);
  });

  it('审计日志：缺审批单不发请求，带审批单确认后导出并回显水印', async () => {
    const 下载 = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: 下载, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    const 点击 = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const { default: 审计日志页 } = await import('../views/审计日志.vue');
    const 包装 = mount(审计日志页);
    await flushPromises();

    await 包装.find('[data-testid="dao-chu-shen-ji"]').trigger('click');
    await flushPromises();
    expect(接口.导出审计).not.toHaveBeenCalled();
    expect(包装.text()).toContain(审计文案.缺少审批单);

    await 包装.find('[data-testid="shen-pi-dan-bian-hao"]').setValue('SP-2026-001');
    await 包装.find('[data-testid="dao-chu-shen-ji"]').trigger('click');
    expect(包装.find('[data-testid="dao-chu-que-ren-ceng"]').exists()).toBe(true);
    expect(接口.导出审计).not.toHaveBeenCalled();
    await 包装.find('[data-testid="que-ren-que-ren"]').trigger('click');
    await flushPromises();

    expect(接口.导出审计).toHaveBeenCalledWith(expect.objectContaining({ shen_pi_dan: 'SP-2026-001' }));
    expect(包装.text()).toContain(审计文案.导出成功);
    expect(包装.find('[data-testid="dao-chu-shui-yin"]').text()).toContain('SP-2026-001');
    expect(下载).toHaveBeenCalledTimes(1);
    点击.mockRestore();
  });

});
