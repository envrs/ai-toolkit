import type { LanguageId } from './types';

const EXT_LANGUAGE: Record<string, LanguageId> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  py: 'python',
  pyx: 'python',
  rs: 'rust',
  go: 'go',
  md: 'markdown',
  mdx: 'markdown',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  sh: 'shell',
  bash: 'shell',
};

const CODE_LANGUAGES = new Set<LanguageId>([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'python',
  'rust',
  'go',
]);

export function detectLanguage(path: string): LanguageId {
  const base = path.split('/').pop() ?? path;
  if (base === 'Dockerfile' || base.startsWith('Dockerfile.')) return 'shell';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return 'other';
  return EXT_LANGUAGE[base.slice(dot + 1).toLowerCase()] ?? 'other';
}

export function isCodeLanguage(language: LanguageId): boolean {
  return CODE_LANGUAGES.has(language);
}

export function isTestPath(path: string, language: LanguageId): boolean {
  const base = path.split('/').pop() ?? path;
  if (/\.(test|spec)\.[a-z]+$/.test(base)) return true;
  if (/^test_.*\.py$/.test(base) || /_test\.py$/.test(base)) return true;
  if (language === 'rust' && base.endsWith('_test.rs')) return true;
  if (language === 'go' && base.endsWith('_test.go')) return true;
  if (base === 'conftest.py') return true;
  return /(^|\/)tests?\//.test(path) && isCodeLanguage(language);
}
