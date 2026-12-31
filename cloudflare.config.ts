import { bindings, defineConfig } from 'cf/config';

// Previews get their own database, so trying something never touches real comments, votes or submissions.
export default defineConfig(({ isPreview }) => ({
  accountId: '4adf5c9c474b44681a5e7821e2bed2f8',
  worker: {
    name: 'awesome-worlds-site',
    entrypoint: './worker/cloudflare.js',
    compatibilityDate: '2026-12-01',
    workersDev: true,
    previewUrls: true,
    env: {
      DB: bindings.d1(isPreview
        ? { name: 'awesome-worlds-site-preview', id: '437ab17e-ce9a-4654-9596-1774e33b37c3' }
        : { name: 'awesome-worlds-site', id: 'e1c8a7cc-7f3d-42b7-a228-a805b957bef8' }),
      ACCESS_TEAM: bindings.text('https://sparkling-cell-58b6.cloudflareaccess.com'),
      ACCESS_AUD: bindings.text('99e289c35f666dbc69a3a0a0c9c037a8ac54928f88fb1ad6caf0cf836bac22e9'),
    },
  },
}));
