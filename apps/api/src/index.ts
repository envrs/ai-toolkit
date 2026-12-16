import {
  createControlPlane,
  createInMemoryTaskStore,
} from '@ai-toolkit/control-plane';
import { createApiServer } from './server';

const port = Number(process.env.AITK_API_PORT ?? process.env.PORT ?? 8787);
const token = process.env.AITK_API_TOKEN;

const controlPlane = createControlPlane({
  store: createInMemoryTaskStore(),
  producer: { service: 'api', identity: `api-${process.pid}` },
});

const server = createApiServer({ controlPlane, token });

server.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`aitk api listening on http://localhost:${port}`);
});
