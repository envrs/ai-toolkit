import { createHash } from 'node:crypto';
import type { RepoIndex } from './types';

export function sha256(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

/** Order-independent hash over file path+content pairs. */
export function computeRootHash(
  files: Array<{ path: string; sha256: string }>,
): string {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : 1));
  const h = createHash('sha256');
  for (const f of sorted) h.update(`${f.path}:${f.sha256}\n`);
  return h.digest('hex');
}

/** Semantic equality for incremental-vs-full index comparison in tests. */
export function indexesEquivalent(
  a: RepoIndex,
  b: RepoIndex,
): {
  equivalent: boolean;
  differences: string[];
} {
  const differences: string[] = [];
  const byPath = <T extends { path: string }>(xs: T[]) =>
    new Map(xs.map(x => [x.path, x]));

  const aFiles = byPath(a.files);
  const bFiles = byPath(b.files);
  for (const [p, fa] of aFiles) {
    const fb = bFiles.get(p);
    if (!fb) differences.push(`file missing in B: ${p}`);
    else if (fa.sha256 !== fb.sha256)
      differences.push(`file hash differs: ${p}`);
  }
  for (const p of bFiles.keys())
    if (!aFiles.has(p)) differences.push(`file missing in A: ${p}`);

  const key = (s: { name: string; path: string; startLine: number }) =>
    `${s.path}#${s.startLine}#${s.name}`;
  const aSyms = new Set(a.symbols.map(key));
  const bSyms = new Set(b.symbols.map(key));
  for (const s of aSyms)
    if (!bSyms.has(s)) differences.push(`symbol missing in B: ${s}`);
  for (const s of bSyms)
    if (!aSyms.has(s)) differences.push(`symbol missing in A: ${s}`);

  const keyI = (i: { fromPath: string; specifier: string; line: number }) =>
    `${i.fromPath}#${i.line}#${i.specifier}`;
  const aImps = new Set(a.imports.map(keyI));
  const bImps = new Set(b.imports.map(keyI));
  for (const i of aImps)
    if (!bImps.has(i)) differences.push(`import missing in B: ${i}`);
  for (const i of bImps)
    if (!aImps.has(i)) differences.push(`import missing in A: ${i}`);

  const keyP = (p: { name: string; path: string }) => `${p.path}#${p.name}`;
  const aPkgs = new Set(a.packages.map(keyP));
  const bPkgs = new Set(b.packages.map(keyP));
  for (const p of aPkgs)
    if (!bPkgs.has(p)) differences.push(`package missing in B: ${p}`);
  for (const p of bPkgs)
    if (!aPkgs.has(p)) differences.push(`package missing in A: ${p}`);

  return { equivalent: differences.length === 0, differences };
}
