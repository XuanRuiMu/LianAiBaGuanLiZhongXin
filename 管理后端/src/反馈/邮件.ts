import net from 'node:net';
import tls from 'node:tls';

export interface 邮件配置 {
  主机: string;
  端口: number;
  用户名: string;
  密码: string;
  发件人: string;
  收件人: string[];
}

export interface 反馈邮件内容 {
  产品名称: string;
  编号: string;
  提交时间: string;
  分类: string;
  正文: string;
  链接: string;
}

const 步骤超时毫秒 = 15000;

function 编码主题(文本: string): string {
  return `=?UTF-8?B?${Buffer.from(文本, 'utf8').toString('base64')}?=`;
}

function 折行(文本: string, 宽度 = 76): string {
  const 段: string[] = [];
  for (let 起 = 0; 起 < 文本.length; 起 += 宽度) {
    段.push(文本.slice(起, 起 + 宽度));
  }
  return 段.join('\r\n');
}

function 摘要(正文: string, 上限 = 100): string {
  const 字 = Array.from(正文.replace(/\s+/g, ' ').trim());
  return 字.slice(0, 上限).join('') + (字.length > 上限 ? '…' : '');
}

export function 渲染反馈邮件(内容: 反馈邮件内容): { 主题: string; 正文: string } {
  const 主题 = `【管理中心】${内容.产品名称} 收到新反馈`;
  const 正文 = [
    `产品：${内容.产品名称}`,
    `时间：${内容.提交时间}`,
    `分类：${内容.分类}`,
    `编号：${内容.编号}`,
    '',
    `内容（前 100 字）：${摘要(内容.正文)}`,
    '',
    `直达该条：${内容.链接}`,
  ].join('\r\n');
  return { 主题, 正文 };
}

class 应答读取器 {
  private 缓冲 = '';
  private 等待: { 解析: (值: string) => void; 拒绝: (错误: Error) => void } | null = null;

  constructor(套接字: net.Socket) {
    套接字.on('data', (块) => {
      this.缓冲 += 块.toString('utf8');
      this.尝试交付();
    });
    套接字.on('error', (错误) => this.失败(错误));
    套接字.on('close', () => this.失败(new Error('SMTP 连接已关闭')));
  }

  private 失败(错误: Error): void {
    if (this.等待 !== null) {
      const 当前 = this.等待;
      this.等待 = null;
      当前.拒绝(错误);
    }
  }

  private 尝试交付(): void {
    if (this.等待 === null) {
      return;
    }
    const 行清单 = this.缓冲.split('\r\n');
    for (let 序 = 0; 序 < 行清单.length; 序 += 1) {
      if (/^\d{3} /.test(行清单[序])) {
        const 应答 = 行清单.slice(0, 序 + 1).join('\r\n');
        this.缓冲 = 行清单.slice(序 + 1).join('\r\n');
        const 当前 = this.等待;
        this.等待 = null;
        当前.解析(应答);
        return;
      }
    }
  }

  读(): Promise<string> {
    return new Promise<string>((解析, 拒绝) => {
      this.等待 = { 解析, 拒绝 };
      this.尝试交付();
    });
  }
}

function 状态码(应答: string): number {
  const 匹配 = /^(\d{3})/m.exec(应答.trim());
  return 匹配 === null ? 0 : Number(匹配[1]);
}

async function 等码(读取器: 应答读取器, 期望: readonly number[]): Promise<string> {
  const 应答 = await 读取器.读();
  const 码 = 状态码(应答);
  if (!期望.includes(码)) {
    throw new Error(`SMTP 应答不符合预期：${应答.slice(0, 200)}`);
  }
  return 应答;
}

function 升级TLS(套接字: net.Socket, 主机: string): Promise<tls.TLSSocket> {
  return new Promise<tls.TLSSocket>((解析, 拒绝) => {
    const 安全 = tls.connect({ socket: 套接字, servername: 主机 }, () => 解析(安全));
    安全.once('error', 拒绝);
  });
}

async function 执行会话(配置: 邮件配置, 报文: string): Promise<void> {
  const 连接: net.Socket = await new Promise<net.Socket>((解析, 拒绝) => {
    const 套接字 =
      配置.端口 === 465
        ? tls.connect({ host: 配置.主机, port: 配置.端口, servername: 配置.主机 }, () => 解析(套接字))
        : net.connect({ host: 配置.主机, port: 配置.端口 }, () => 解析(套接字));
    套接字.setTimeout(步骤超时毫秒, () => {
      套接字.destroy(new Error('SMTP 连接超时'));
    });
    套接字.once('error', 拒绝);
  });
  try {
    let 套接字: net.Socket = 连接;
    let 读取器 = new 应答读取器(套接字);
    await 等码(读取器, [220]);
    await 写行(套接字, `EHLO ${配置.主机}`);
    const 问候 = await 等码(读取器, [250]);
    if (配置.端口 !== 465 && 问候.includes('STARTTLS')) {
      await 写行(套接字, 'STARTTLS');
      await 等码(读取器, [220]);
      套接字.removeAllListeners('data');
      const 安全 = await 升级TLS(套接字, 配置.主机);
      套接字 = 安全;
      读取器 = new 应答读取器(套接字);
      await 写行(套接字, `EHLO ${配置.主机}`);
      await 等码(读取器, [250]);
    }
    if (配置.用户名.length > 0) {
      await 写行(套接字, 'AUTH LOGIN');
      await 等码(读取器, [334]);
      await 写行(套接字, Buffer.from(配置.用户名, 'utf8').toString('base64'));
      await 等码(读取器, [334]);
      await 写行(套接字, Buffer.from(配置.密码, 'utf8').toString('base64'));
      await 等码(读取器, [235]);
    }
    await 写行(套接字, `MAIL FROM:<${配置.发件人}>`);
    await 等码(读取器, [250]);
    for (const 收件人 of 配置.收件人) {
      await 写行(套接字, `RCPT TO:<${收件人}>`);
      await 等码(读取器, [250, 251]);
    }
    await 写行(套接字, 'DATA');
    await 等码(读取器, [354]);
    套接字.write(报文.replace(/\r\n\./g, '\r\n..') + '\r\n.\r\n');
    await 等码(读取器, [250]);
    await 写行(套接字, 'QUIT');
  } finally {
    连接.destroy();
  }
}

function 写行(套接字: net.Socket, 行: string): Promise<void> {
  return new Promise<void>((解析, 拒绝) => {
    套接字.write(`${行}\r\n`, (错误) => (错误 ? 拒绝(错误) : 解析()));
  });
}

function 组装报文(配置: 邮件配置, 主题: string, 正文: string): string {
  const 发件箱 = 配置.发件人;
  const 头 = [
    `From: ${编码主题('管理中心')} <${发件箱}>`,
    `To: ${配置.收件人.join(', ')}`,
    `Subject: ${编码主题(主题)}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
  ];
  return `${头.join('\r\n')}\r\n${折行(Buffer.from(正文, 'utf8').toString('base64'))}`;
}

export async function 发送反馈邮件(配置: 邮件配置, 内容: 反馈邮件内容): Promise<void> {
  const { 主题, 正文 } = 渲染反馈邮件(内容);
  await 执行会话(配置, 组装报文(配置, 主题, 正文));
}

export function 邮件配置完整(配置: 邮件配置): boolean {
  return 配置.主机.length > 0 && 配置.发件人.length > 0 && 配置.收件人.length > 0;
}
