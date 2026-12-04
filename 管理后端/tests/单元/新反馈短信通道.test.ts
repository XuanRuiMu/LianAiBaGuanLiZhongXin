import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const 轮询源码 = readFileSync(resolve(__dirname, '../../src/反馈/新反馈轮询.ts'), 'utf8');
const 短信源码 = readFileSync(resolve(__dirname, '../../src/反馈/短信.ts'), 'utf8');
const 配置源码 = readFileSync(resolve(__dirname, '../../src/配置.ts'), 'utf8');
const 模板源码 = readFileSync(resolve(__dirname, '../../src/配置/新反馈短信.ts'), 'utf8');

describe('新反馈通知走短信的防回归守卫', () => {
  it('通知通道里不再有 SMTP/邮件实现', () => {
    for (const 源码 of [轮询源码, 短信源码, 配置源码]) {
      expect(源码).not.toContain('nodemailer');
      expect(源码).not.toContain('SMTP_');
      expect(源码).not.toContain('发送反馈邮件');
    }
  });

  it('发送只经内部接口，凭据不外带', () => {
    expect(短信源码).toContain("'/nei-bu/duan-xin/tong-zhi'");
    expect(短信源码).toContain("'x-nei-bu-ling-pai'");
    expect(短信源码).not.toContain('ALIYUN_ACCESS_KEY');
    expect(短信源码).not.toMatch(/LTAI[0-9A-Za-z]{8,}/);
    expect(短信源码).not.toContain('dysmsapi');
  });

  it('去重走 Redis SET NX，重试有硬上限', () => {
    expect(轮询源码).toContain('setNx');
    expect(轮询源码).toMatch(/const 重试上限 = \d+/);
    expect(轮询源码).toContain('guan_li_fan_kui_tong_zhi:');
  });

  it('日志只写掩码手机号，模板文案在配置文件而非逻辑里', () => {
    expect(短信源码).toContain('收件人掩码');
    expect(轮询源码).toContain('收件人掩码(收件人)');
    expect(模板源码).toContain('模板变量');
    // 文案变量名不得写死在轮询逻辑里
    expect(轮询源码).not.toContain('chan_pin');
  });

  it('降级必须是显式告警而不是静默', () => {
    expect(轮询源码).toContain('级别: \'告警\'');
    expect(轮询源码).toContain('新反馈通知降级为只写日志');
  });

  it('个人主体默认只写日志，不碰短信接口', () => {
    expect(轮询源码).toContain("选项.通知方式 !== 'duan-xin'");
    expect(轮询源码).toContain('新反馈已记账（仅日志，不发短信）');
  });
});
