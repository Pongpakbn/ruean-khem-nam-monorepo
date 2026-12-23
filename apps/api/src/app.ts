import { Hono } from 'hono';
import { adminApi } from './admin.ts';
import { publicApi } from './public.ts';

/** /admin/api ต้องล็อกอิน ส่วน /api ลูกค้าเรียกได้ */
export const app = new Hono().route('/', adminApi).route('/', publicApi);
