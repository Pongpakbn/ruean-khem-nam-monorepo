import { proxyTo } from '@rkn/shared/api-proxy';

const toApi = proxyTo('/admin/api');

export { toApi as DELETE, toApi as GET, toApi as PATCH, toApi as POST, toApi as PUT };
