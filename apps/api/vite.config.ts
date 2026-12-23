import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// ตอนพัฒนา web และ admin ต่อเข้ามาหา api ตัวนี้ผ่าน service binding ฐานข้อมูลในเครื่องจึงมีก้อนเดียว
export default defineConfig({
  server: { port: 5175, strictPort: true },
  plugins: [cloudflare()],
});
