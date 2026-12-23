import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  // ปิด inspector เพราะพอร์ตชนกันเมื่อรันพร้อม api
  plugins: [react(), cloudflare({ inspectorPort: false })],
});
