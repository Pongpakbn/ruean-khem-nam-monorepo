import { backup } from './postgres.ts';

try {
  console.log(`สำรองแล้ว: ${await backup()}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
