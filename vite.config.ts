import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Amplify serves plain files, so the policy travels inside the page. The dev server needs inline styles and goes without. */
const policy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    injectTo: 'head-prepend',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: [
        "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' blob: data:",
        "connect-src 'self' https://archive-api.open-meteo.com https://geocoding-api.open-meteo.com",
        "base-uri 'none'", "form-action 'none'",
      ].join('; '),
    },
  }],
};

export default defineConfig({
  plugins: [react(), policy],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
