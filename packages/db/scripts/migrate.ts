import { withDatabase } from './run.ts';

await withDatabase(async () => console.log('ฐานข้อมูลพร้อมใช้'));
