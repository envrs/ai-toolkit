import { initConfig, loadConfig } from './config';

const USAGE = `aitk — KhulnaSoft AI Toolkit CLI

Usage:
  aitk init [--api-url <url>]           Create .aitk/config.json
  aitk task create --project <id> --repo-id <id> --owner <o> --name <n>
       --base-sha <sha> --objective <text> [--acceptance <text>] [--json]
  aitk task show <task-id> [--json]
  aitk task list --project <id> [--json]
  aitk task cancel <task-id> [--json]
`;

function parseArgs(argv: string[]): {
  flags: Map<string, string>;
  positional: string[];
} {
  const flags = new Map<string, string>();
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags.set(key, next);
        i++;
      } else {
        flags.set(key, 'true');
      }
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

function out(json: boolean, value: unknown): void {
  if (json) {
    console.log(JSON.stringify(value, null, 2));
  } else if (typeof value === 'string') {
    console.log(value);
  } else {
    console.log(JSON.stringify(value));
  }
}

async function api(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: unknown }> {
  const config = loadConfig();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (config.token) headers.authorization = `Bearer ${config.token}`;
  const res = await fetch(`${config.apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as unknown;
  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String(
            (data as { error: { message?: string } }).error.message ??
              res.statusText,
          )
        : res.statusText;
    throw new Error(`${res.status} ${message}`);
  }
  return { status: res.status, data };
}

function requireFlag(flags: Map<string, string>, name: string): string {
  const value = flags.get(name);
  if (!value || value === 'true') {
    throw new Error(`missing required flag --${name}`);
  }
  return value;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const [command, sub] = argv;
  const rest = argv.slice(command === 'task' ? 2 : 1);
  const { flags, positional } = parseArgs(rest);
  const json = flags.has('json');

  if (
    !command ||
    command === '--help' ||
    command === '-h' ||
    command === 'help'
  ) {
    console.log(USAGE);
    return 0;
  }

  if (command === 'init') {
    const path = initConfig(flags.get('api-url'));
    out(json, { created: path });
    return 0;
  }

  if (command === 'task') {
    if (sub === 'create') {
      const { data } = await api('POST', '/v1/tasks', {
        schemaVersion: '1.0',
        projectId: requireFlag(flags, 'project'),
        repository: {
          repositoryId: requireFlag(flags, 'repo-id'),
          provider: flags.get('provider') ?? 'github',
          owner: requireFlag(flags, 'owner'),
          name: requireFlag(flags, 'name'),
          baseSha: requireFlag(flags, 'base-sha'),
        },
        objective: requireFlag(flags, 'objective'),
        acceptanceCriteria: [
          {
            id: 'AC-001',
            description: flags.get('acceptance') ?? 'Objective is satisfied',
            verification: 'manual',
          },
        ],
      });
      out(json, data);
      return 0;
    }
    if (sub === 'show') {
      const id = positional[0];
      if (!id) throw new Error('task id required');
      const { data } = await api('GET', `/v1/tasks/${encodeURIComponent(id)}`);
      out(json, data);
      return 0;
    }
    if (sub === 'list') {
      const projectId = requireFlag(flags, 'project');
      const { data } = await api(
        'GET',
        `/v1/tasks?projectId=${encodeURIComponent(projectId)}`,
      );
      out(json, data);
      return 0;
    }
    if (sub === 'cancel') {
      const id = positional[0];
      if (!id) throw new Error('task id required');
      const { data } = await api(
        'POST',
        `/v1/tasks/${encodeURIComponent(id)}/cancel`,
      );
      out(json, data);
      return 0;
    }
  }

  console.error(`unknown command: ${command} ${sub ?? ''}\n`);
  console.error(USAGE);
  return 2;
}

main()
  .then(code => process.exit(code))
  .catch(error => {
    console.error(
      `aitk: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  });
