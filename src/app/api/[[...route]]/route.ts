import { publicApi } from '@/server/public';

const handler = (request: Request) => publicApi.fetch(request);

export { handler as GET, handler as POST };
