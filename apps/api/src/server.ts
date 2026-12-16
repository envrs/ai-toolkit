import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { ControlPlane } from '@ai-toolkit/control-plane';
import { TaskNotFoundError } from '@ai-toolkit/control-plane';
import {
  ConcurrencyConflictError,
  InvalidTransitionError,
  ValidationError,
} from '@ai-toolkit/platform-domain';
import type { SubmitTaskRequest } from '@ai-toolkit/platform-contracts';

export interface ApiServerOptions {
  controlPlane: ControlPlane;
  /** When set, /v1/* requests must carry `Authorization: Bearer <token>`. */
  token?: string;
  maxBodyBytes?: number;
}

const MAX_BODY_BYTES = 1024 * 1024;

function send(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(payload);
}

function sendError(
  res: ServerResponse,
  status: number,
  code: string,
  message: string,
): void {
  send(res, status, { error: { code, message } });
}

function readBody(req: IncomingMessage, limit: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve(undefined);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function isAuthorized(
  req: IncomingMessage,
  token: string | undefined,
): boolean {
  if (!token) return true;
  const header = req.headers.authorization;
  return header === `Bearer ${token}`;
}

export function createApiServer(options: ApiServerOptions): Server {
  const { controlPlane } = options;
  const maxBody = options.maxBodyBytes ?? MAX_BODY_BYTES;

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;

      if (path === '/healthz') {
        return send(res, 200, { ok: true });
      }

      if (!path.startsWith('/v1/')) {
        return sendError(res, 404, 'not_found', 'unknown route');
      }
      if (!isAuthorized(req, options.token)) {
        return sendError(
          res,
          401,
          'unauthorized',
          'missing or invalid bearer token',
        );
      }

      // POST /v1/tasks
      if (req.method === 'POST' && path === '/v1/tasks') {
        const body = (await readBody(req, maxBody)) as SubmitTaskRequest;
        const stored = await controlPlane.submitTask(body);
        return send(res, 201, { task: stored.task });
      }

      // GET /v1/tasks?projectId=...
      if (req.method === 'GET' && path === '/v1/tasks') {
        const projectId = url.searchParams.get('projectId');
        if (!projectId) {
          return sendError(
            res,
            400,
            'bad_request',
            'projectId query parameter is required',
          );
        }
        const tasks = await controlPlane.listTasks(projectId);
        return send(res, 200, { tasks: tasks.map(t => t.task) });
      }

      const taskMatch = path.match(
        /^\/v1\/tasks\/([^/]+)(\/(events|cancel))?$/,
      );
      if (taskMatch) {
        const taskId = decodeURIComponent(taskMatch[1]);
        const sub = taskMatch[3];

        if (req.method === 'GET' && !sub) {
          const stored = await controlPlane.getTask(taskId);
          if (!stored) throw new TaskNotFoundError(taskId);
          return send(res, 200, { task: stored.task, events: stored.events });
        }

        if (req.method === 'GET' && sub === 'events') {
          const stored = await controlPlane.getTask(taskId);
          if (!stored) throw new TaskNotFoundError(taskId);
          return send(res, 200, { events: stored.events });
        }

        if (req.method === 'POST' && sub === 'cancel') {
          const stored = await controlPlane.cancelTask(taskId);
          return send(res, 200, { task: stored.task });
        }
      }

      return sendError(res, 404, 'not_found', 'unknown route');
    } catch (error) {
      if (error instanceof TaskNotFoundError) {
        return sendError(res, 404, 'not_found', error.message);
      }
      if (error instanceof ValidationError) {
        return sendError(res, 400, 'validation_error', error.message);
      }
      if (
        error instanceof InvalidTransitionError ||
        error instanceof ConcurrencyConflictError
      ) {
        return sendError(res, 409, 'conflict', error.message);
      }
      if (error instanceof Error && error.message === 'invalid JSON body') {
        return sendError(res, 400, 'bad_request', error.message);
      }
      if (
        error instanceof Error &&
        error.message === 'request body too large'
      ) {
        return sendError(res, 413, 'payload_too_large', error.message);
      }
      sendError(res, 500, 'internal_error', 'unexpected error');
    }
  });
}
