import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const 视图目录 = 'src/views';

/** 取每个 async 函数体：从 `async function 名(` 起，按大括号配平截断，避免跨函数误配 */
function 拆函数(源: string): Map<string, string> {
  const 结果 = new Map<string, string>();
  const 起始 = /async function ([A-Za-z\u4e00-\u9fa5_][\w\u4e00-\u9fa5]*)\s*\(/g;
  let 命中: RegExpExecArray | null = 起始.exec(源);
  while (命中 !== null) {
    const 函数名 = 命中[1];
    const 体起点 = 源.indexOf('{', 命中.index + 命中[0].length);
    if (体起点 < 0) {
      break;
    }
    let 深度 = 0;
    let 结束 = 体起点;
    for (let 位 = 体起点; 位 < 源.length; 位 += 1) {
      if (源[位] === '{') 深度 += 1;
      if (源[位] === '}') {
        深度 -= 1;
        if (深度 === 0) {
          结束 = 位;
          break;
        }
      }
    }
    结果.set(函数名, 源.slice(体起点, 结束 + 1));
    起始.lastIndex = 结束 + 1;
    命中 = 起始.exec(源);
  }
  return 结果;
}

/**
 * 同一视图里并发的请求必须各自持有独立错误状态。
 * 执行请求 用错误闸门批次作废旧请求，两次调用共用一个状态时先发起的那次
 * finally 不再被允许回落加载态，界面会永久停在「加载中」。
 */
export function 找共用错误状态(源: string): string[] {
  const 违例: string[] = [];
  const 函数表 = 拆函数(源);
  const 并发块 = /Promise\.all\s*[<(]\s*\[([\s\S]*?)\]\s*\)/g;
  let 命中: RegExpExecArray | null = 并发块.exec(源);
  while (命中 !== null) {
    const 调用名 = [...命中[1].matchAll(/([A-Za-z\u4e00-\u9fa5_][\w\u4e00-\u9fa5]*)\s*\(/g)].map((项) => 项[1]);
    const 状态用过 = new Map<string, string>();
    for (const 名 of 调用名) {
      const 体 = 函数表.get(名);
      if (体 === undefined) {
        continue;
      }
      const 状态 = /执行请求\(\s*([A-Za-z\u4e00-\u9fa5_][\w\u4e00-\u9fa5]*)\s*,/.exec(体);
      if (状态 === null) {
        continue;
      }
      const 键 = 状态[1];
      const 已有 = 状态用过.get(键);
      if (已有 !== undefined) {
        违例.push(`并发调用的 ${已有} 与 ${名} 共用错误状态 ${键}`);
      }
      状态用过.set(键, 名);
    }
    命中 = 并发块.exec(源);
  }
  return 违例;
}

describe('FP-18 并发请求不得共用错误状态', () => {
  it('所有视图里并发发起的请求各自持独立错误状态', () => {
    const 违例: string[] = [];
    for (const 文件 of fs.readdirSync(视图目录).filter((名: string) => 名.endsWith('.vue'))) {
      const 源 = fs.readFileSync(`${视图目录}/${文件}`, 'utf8');
      for (const 条 of 找共用错误状态(源)) {
        违例.push(`${文件}：${条}`);
      }
    }
    expect(违例).toEqual([]);
  });

  it('反证：同一 Promise.all 内两个函数共用一个状态必须判红，独立状态放行', () => {
    const 坏 = `
async function 拉列表() {
  await 执行请求(列表错误状态, 加载中, 列表任务, () => undefined, 拉列表);
}
async function 拉统计() {
  await 执行请求(列表错误状态, undefined, 统计任务, () => undefined, 拉统计);
}
onMounted(async () => { await Promise.all([拉列表(), 拉统计()]); });
`;
    expect(找共用错误状态(坏)).toHaveLength(1);

    const 好 = 坏.replace('执行请求(列表错误状态, undefined', '执行请求(统计错误状态, undefined');
    expect(找共用错误状态(好)).toEqual([]);
  });
});
