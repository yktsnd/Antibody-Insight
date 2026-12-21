import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type UserConfig, type ResolvedConfig} from 'vite';

export default defineConfig(({mode}): UserConfig => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const publicDemo = env.VITE_PUBLIC_DEMO === 'true';
  let resolved: ResolvedConfig;
  return {
    base: publicDemo ? '/Antibody-Insight/' : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'public-demo-local-assets',
        transformIndexHtml: publicDemo ? {
          order: 'pre',
          handler(html) {
            // The public preview uses system fallbacks and makes no font requests.
            return html.replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g, '');
          },
        } : undefined,
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        configResolved(config: ResolvedConfig) { resolved = config; },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(resolved.root, resolved.build.outDir);
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const manifestPath = path.join(distDir, 'manifest.json');
          if (publicDemo && fs.existsSync(manifestPath)) {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            manifest.start_url = resolved.base;
            manifest.scope = resolved.base;
            fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
          }
        },
      },
    ],
    build: {
      target: 'es2022',
      cssMinify: 'esbuild',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {name: 'plotly', test: /[\\/]node_modules[\\/]plotly\.js-basic-dist-min[\\/]/},
              {name: '3dmol', test: /[\\/]node_modules[\\/]3dmol[\\/]/},
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
