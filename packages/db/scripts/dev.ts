import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { withDatabase } from './run.ts';

// กด Ctrl + C แล้วรอให้เว็บกับ API ปิดก่อน ค่อยปิดฐานข้อมูล
let child: ReturnType<typeof spawn> | undefined;
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    stopping = true;
    if (signal !== 'SIGINT') child?.kill(signal);
  });

await withDatabase(async () => {
  if (stopping) return;
  console.log('ฐานข้อมูลพร้อมใช้');
  // pnpm บน Windows เป็นไฟล์ .cmd ต้องเปิดผ่าน shell
  child =
    process.platform === 'win32'
      ? spawn('pnpm -r --parallel dev', { stdio: 'inherit', shell: true })
      : spawn('pnpm', ['-r', '--parallel', 'dev'], { stdio: 'inherit' });
  const [code] = await once(child, 'exit');
  if (code && !stopping) process.exitCode = code;
});
