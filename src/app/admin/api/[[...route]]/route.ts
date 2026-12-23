import { adminApi } from '@/server/admin';

const handler = (request: Request) => adminApi.fetch(request);

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT };
