import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import apk from './android/release.json';

export default defineConfig({
  plugins: [react(), {
    name: 'download-details',
    transformIndexHtml(html) {
      return html.replaceAll('{{apkVersion}}', apk.version)
        .replaceAll('{{apkSize}}', (apk.bytes / 1_000_000).toFixed(1))
        .replaceAll('{{apkHash}}', apk.sha256);
    },
  }],
  build: { rollupOptions: { input: ['index.html', 'download/index.html'] } },
  base: '/',
});
