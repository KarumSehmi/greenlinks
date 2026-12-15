import { readFileSync, existsSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** Start downloading the player data in parallel with the JS bundle. */
function preloadData(): Plugin {
  return {
    name: 'greenlinks-preload-data',
    transformIndexHtml() {
      const path = 'public/data/manifest.json';
      if (!existsSync(path)) return [];
      const manifest = JSON.parse(readFileSync(path, 'utf8')) as { players: string; puzzles: string };
      return [
        { tag: 'link', attrs: { rel: 'preload', as: 'fetch', href: '/data/manifest.json', crossorigin: 'anonymous' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'preload', as: 'fetch', href: `/data/${manifest.players}`, crossorigin: 'anonymous' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'preload', as: 'fetch', href: `/data/${manifest.puzzles}`, crossorigin: 'anonymous' }, injectTo: 'head' },
      ];
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadData()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 700 },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
});
