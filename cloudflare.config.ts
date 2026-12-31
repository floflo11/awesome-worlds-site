import { bindings, defineConfig, triggers } from 'cf/config';

// Previews get their own database, so trying something never touches real comments, votes or submissions.
export default defineConfig(({ isPreview }) => ({
  accountId: '4adf5c9c474b44681a5e7821e2bed2f8',
  worker: {
    name: 'awesome-worlds-site',
    entrypoint: './worker/cloudflare.js',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    // awesomeworlds.com and www are connected in Cloudflare, not here, because the deploy key can't touch domains.
    // The daily email, at 7 AM Pacific in winter and 8 AM in summer. It does nothing until the Worker has a RESEND_KEY.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: '0 15 * * *' })],
    workersDev: true,
    previewUrls: true,
    env: {
      DB: bindings.d1(isPreview
        ? { name: 'awesome-worlds-site-preview', id: '437ab17e-ce9a-4654-9596-1774e33b37c3' }
        : { name: 'awesome-worlds-site', id: 'e1c8a7cc-7f3d-42b7-a228-a805b957bef8' }),
      // Sends the sign-in links, and only from this address. Previews don't send email.
      ...(isPreview ? {} : { EMAIL: bindings.sendEmail({ allowedSenderAddresses: ['signin@awesomeworlds.com'] }), MAIL_FROM: bindings.text('signin@awesomeworlds.com'), AUTH_SECRET: bindings.secret(), MAIL_ADDRESS: bindings.secret() }),
      // Reviews, and every preview, are only for the people Andrew chose in Cloudflare Access.
      PRIVATE: bindings.text(isPreview ? 'yes' : 'no'),
      ACCESS_TEAM: bindings.text('https://sparkling-cell-58b6.cloudflareaccess.com'),
      ACCESS_AUD: bindings.text(isPreview ? '99e289c35f666dbc69a3a0a0c9c037a8ac54928f88fb1ad6caf0cf836bac22e9' : '07524fcc5a443c52fc5407ec857d2f53f7ea775d625505895351028b4f19e6b4'),
      // How often one address can post, so nobody can flood the site.
      LIMIT: bindings.rateLimit({ namespace: '713001', simple: { limit: 20, period: 60 } }),
    },
  },
}));
