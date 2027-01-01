import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import apk from './android/release.json';
import { version } from './package.json';

export default defineConfig({
  plugins: [react(), {
    name: 'release-details',
    transformIndexHtml(html) {
      return html.replaceAll('{{appVersion}}', version)
        .replaceAll('{{apkVersion}}', apk.version)
        .replaceAll('{{apkSize}}', (apk.bytes / 1_000_000).toFixed(1))
        .replaceAll('{{apkHash}}', apk.sha256);
    },
  }],
  build: { rollupOptions: { input: [
    'index.html', 'download/index.html', 'guide/index.html',
    'guide/rain/index.html', 'guide/noise/index.html',
  ] } },
  base: '/',
});
