import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface IgnoreRules {
  /** Repo-relative path prefixes to skip entirely (vendor, VCS, deps). */
  excludedDirs: string[];
  /** Basename/path patterns for secret material — never indexed. */
  secretPatterns: RegExp[];
  /** Basename patterns flagged as generated output. */
  generatedPatterns: RegExp[];
  /** User .gitignore-derived matchers. */
  gitignore: RegExp[];
}

/** Always-excluded directory names (applied to any path segment). */
const DEFAULT_EXCLUDED_DIRS = [
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.vercel',
  '.cache',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  'vendor',
  'third_party',
  'Pods',
  '.idea',
];

const DEFAULT_SECRET_PATTERNS = [
  /(^|\/)\.env($|\.|\.local|\.production|\.development)/,
  /\.(pem|key|p12|pfx|keystore|jks|asc|gpg)$/i,
  /(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)/,
  /(^|\/)(credentials?|secrets?)\.(json|ya?ml|toml|ini|env)$/i,
  /(^|\/)\.netrc$/,
  /(^|\/)\.npmrc$/,
  /(^|\/)\.pypirc$/,
];

const DEFAULT_GENERATED_PATTERNS = [
  /\.min\.(js|css)$/,
  /\.map$/,
  /\.generated\.[a-z]+$/,
  /(^|\/)generated\//,
  /\.d\.ts$/,
  /(^|\/)dist\//,
  /(^|\/)build\//,
];

function gitignoreLineToRegex(line: string): RegExp | undefined {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return undefined;
  let pattern = trimmed;
  let dirOnly = false;
  if (pattern.endsWith('/')) {
    dirOnly = true;
    pattern = pattern.slice(0, -1);
  }
  const anchored = pattern.includes('/');
  // Escape regex chars except glob syntax.
  let re = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0001')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0001/g, '.*');
  if (!anchored) re = `(^|.*/)${re}`;
  if (dirOnly) re += '(/|$)';
  else re += '($|/)';
  return new RegExp(re);
}

export function loadIgnoreRules(root: string): IgnoreRules {
  const gitignore: RegExp[] = [];
  for (const name of ['.gitignore', '.git/info/exclude']) {
    const file =
      name === '.gitignore' ? join(root, '.gitignore') : join(root, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const re = gitignoreLineToRegex(line);
      if (re) gitignore.push(re);
    }
  }
  // .dockerignore / .npmignore style files also carry intent.
  for (const name of ['.dockerignore', '.npmignore', '.prettierignore']) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const re = gitignoreLineToRegex(line);
      if (re) gitignore.push(re);
    }
  }
  return {
    excludedDirs: DEFAULT_EXCLUDED_DIRS,
    secretPatterns: DEFAULT_SECRET_PATTERNS,
    generatedPatterns: DEFAULT_GENERATED_PATTERNS,
    gitignore,
  };
}

function matchesAny(patterns: RegExp[], path: string): boolean {
  return patterns.some(re => re.test(path));
}

export function isExcludedDir(rules: IgnoreRules, path: string): boolean {
  return path.split('/').some(seg => rules.excludedDirs.includes(seg));
}

export function isSecretPath(rules: IgnoreRules, path: string): boolean {
  return matchesAny(rules.secretPatterns, path);
}

export function isGitignored(rules: IgnoreRules, path: string): boolean {
  return matchesAny(rules.gitignore, path);
}

export function isGeneratedPath(rules: IgnoreRules, path: string): boolean {
  return matchesAny(rules.generatedPatterns, path);
}
