interface Env {
  API: { fetch(request: Request): Promise<Response> };
}

// ไฟล์หน้าเว็บ Cloudflare ส่งให้เอง มาถึงตรงนี้เฉพาะ /api/*
export default {
  fetch: (request: Request, env: Env) => env.API.fetch(request),
};
