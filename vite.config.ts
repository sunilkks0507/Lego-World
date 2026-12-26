import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Name late-loading scripts in the page, so the service worker keeps them for playing offline too. */
const prefetchChunks: Plugin = {
  name: 'prefetch-chunks',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => Object.values(bundle ?? {})
      .filter((f) => f.type === 'chunk' && !f.isEntry)
      .map((f) => ({ tag: 'link', attrs: { rel: 'prefetch', href: `./${f.fileName}` }, injectTo: 'head' as const })),
  },
};

// `vite build` makes the normal site. `--mode single` packs the whole game into one HTML file.
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'single' ? false : 'public',
  plugins: mode === 'single' ? [viteSingleFile()] : [prefetchChunks],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 4500 },
}));
