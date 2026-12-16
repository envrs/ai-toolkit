import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface AitkConfig {
  apiUrl: string;
  token?: string;
}

const DEFAULT_API_URL = 'http://localhost:8787';

function projectConfigPath(): string {
  return join(process.cwd(), '.aitk', 'config.json');
}

function userConfigPath(): string {
  const base = process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config');
  return join(base, 'aitk', 'config.json');
}

function readJson(path: string): Partial<AitkConfig> | undefined {
  try {
    if (!existsSync(path)) return undefined;
    return JSON.parse(readFileSync(path, 'utf8')) as Partial<AitkConfig>;
  } catch {
    return undefined;
  }
}

export function loadConfig(): AitkConfig {
  const project = readJson(projectConfigPath());
  const user = readJson(userConfigPath());
  return {
    apiUrl:
      process.env.AITK_API_URL ??
      project?.apiUrl ??
      user?.apiUrl ??
      DEFAULT_API_URL,
    token: process.env.AITK_API_TOKEN ?? project?.token ?? user?.token,
  };
}

export function initConfig(apiUrl: string = DEFAULT_API_URL): string {
  const dir = join(process.cwd(), '.aitk');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'config.json');
  writeFileSync(path, JSON.stringify({ apiUrl }, null, 2) + '\n');
  return path;
}
