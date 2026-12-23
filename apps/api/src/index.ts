import { WorkerEntrypoint } from 'cloudflare:workers';
import { adminApi } from './admin';
import { publicApi } from './public';

// แยก entrypoint เพื่อให้โดเมนของลูกค้าเรียกคำสั่งหลังบ้านไม่ได้
export class PublicApi extends WorkerEntrypoint<Env> {
  override fetch(request: Request) {
    return publicApi.fetch(request, this.env, this.ctx);
  }
}

export class AdminApi extends WorkerEntrypoint<Env> {
  override fetch(request: Request) {
    return adminApi.fetch(request, this.env, this.ctx);
  }
}

export default {
  fetch: () => new Response('Not found', { status: 404 }),
} satisfies ExportedHandler<Env>;
