import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Every build gets its own id. It is written into the service worker and into build.json,
// so phones that already have the app installed notice each new version by themselves.
const BUILD_ID = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 7)}`;

const stampBuild = () => ({
  name: 'stamp-build',
  apply: 'build',
  writeBundle(opts) {
    const out = opts.dir;
    const sw = path.join(out, 'sw.js');
    fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/const CACHE = '[^']*';/, `const CACHE = 'duo-missions-${BUILD_ID}';`));
    fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({ build: BUILD_ID }));
  },
});

export default defineConfig({
  plugins: [react(), stampBuild()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: { outDir: '../dist', emptyOutDir: true, sourcemap: false },
  server: { proxy: { '/api': { target: process.env.API_URL || 'http://localhost:3000', changeOrigin: true } } },
});
