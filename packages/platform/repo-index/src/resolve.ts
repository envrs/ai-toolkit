import { existsSync } from 'node:fs';
import { join, normalize } from 'node:path';
import type { LanguageId } from './types';

const RESOLVE_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.rs',
  '.go',
];

const RESOLVE_INDEX_FILES = [
  'index.ts',
  'index.tsx',
  'index.js',
  'index.jsx',
  '__init__.py',
  'mod.rs',
];

function toPosix(p: string): string {
  return p.split('\\').join('/');
}

/**
 * Resolves a relative import specifier to a repo-relative posix path.
 * Returns undefined for bare/external specifiers or unresolvable paths.
 */
export function resolveRelativeSpecifier(
  rootDir: string,
  fromPath: string,
  specifier: string,
): string | undefined {
  if (!specifier.startsWith('.')) return undefined;
  const fromDir = fromPath.split('/').slice(0, -1).join('/');
  const base = toPosix(normalize(join(fromDir, specifier)));
  const candidates = [base];
  for (const ext of RESOLVE_EXTENSIONS) candidates.push(base + ext);
  for (const idx of RESOLVE_INDEX_FILES) candidates.push(`${base}/${idx}`);
  for (const candidate of candidates) {
    if (candidate.startsWith('..') || candidate.startsWith('/')) continue;
    if (existsSync(join(rootDir, candidate))) return candidate;
  }
  return undefined;
}

/** Alternate lookup keys for a file path (extensionless forms, package roots). */
export function fileIndexKeys(path: string, language: LanguageId): string[] {
  const keys = [path];
  if (/\.(tsx?|jsx?)$/.test(path)) {
    keys.push(path.replace(/\.(tsx?|jsx?)$/, ''));
  }
  if (language === 'python' && path.endsWith('/__init__.py')) {
    keys.push(path.slice(0, -'/__init__.py'.length));
  }
  return keys;
}
