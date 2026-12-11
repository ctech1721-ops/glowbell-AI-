import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({
  root: path.resolve(process.cwd(), 'dashboard-studio'),
  base: '/dashboard/',
  plugins: [react()],
  build: { outDir: path.resolve(process.cwd(), 'public/dashboard'), emptyOutDir: true },
});
