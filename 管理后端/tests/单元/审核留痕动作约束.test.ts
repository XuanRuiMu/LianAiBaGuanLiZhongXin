import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { 审核动作白名单 } from '../../src/校验';

const 迁移目录 = path.resolve(__dirname, '../../../../和我恋爱吧/HouDuan/QianYi/migrations');

function 取动作约束(): string[] {
  for (const 文件名 of fs.readdirSync(迁移目录).filter((项) => 项.endsWith('.sql')).sort().reverse()) {
    const 源 = fs.readFileSync(path.join(迁移目录, 文件名), 'utf8');
    const 块 = /ADD CONSTRAINT "审核留痕_动作合法"\s+CHECK \("动作" IN \(([^)]+)\)\)/s.exec(源)?.[1] ?? '';
    if (块.length > 0) {
      return [...块.matchAll(/'([^']+)'/g)].map((匹) => 匹[1]);
    }
  }
  throw new Error('迁移目录里找不到 审核留痕_动作合法 约束，护栏拒绝空转');
}

describe('FP-17 发布下线留痕动作约束', () => {
  it('库层动作白名单与后端 审核动作白名单 单源一致', () => {
    expect(取动作约束().sort()).toEqual([...审核动作白名单].sort());
  });

  it('发布、下线、结束都在白名单内，不允许出现未登记动作', () => {
    const 约束 = 取动作约束();
    for (const 动作 of ['fa_bu', 'xia_xian', 'jie_shu']) {
      expect(约束, `发布下线写 ${动作} 会撞约束`).toContain(动作);
    }
    expect(约束.filter((项) => !(审核动作白名单 as readonly string[]).includes(项))).toEqual([]);
  });
});
