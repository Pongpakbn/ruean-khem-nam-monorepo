import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const rclone = async (...args: string[]) =>
  (await run('rclone', args, { timeout: 10 * 60_000 })).stdout;
