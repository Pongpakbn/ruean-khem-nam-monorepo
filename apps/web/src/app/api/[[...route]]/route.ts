import { proxyTo } from '@rkn/shared/api-proxy';

const toApi = proxyTo('/api');

export { toApi as GET, toApi as POST };
