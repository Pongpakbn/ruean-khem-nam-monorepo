import type { Context as HonoContext } from 'hono';
import type { AdminEnv } from './auth.ts';
import { type Db, getDb } from './db.ts';

export interface Context {
  db: Db;
  user: string;
  now: number;
}

export const context = (c: HonoContext<AdminEnv>): Context => ({
  db: getDb(),
  user: c.var.user,
  now: Date.now(),
});
