# Awesome Worlds site

The website for [Awesome Worlds](https://github.com/andrewsiah/awesome-worlds): the best 3D worlds and videos people post on the internet, sorted by points.

Live at https://awesomeworlds.com. Anyone can look around, and people sign in with a link sent to their email, only to comment or vote.

## Change it

You need Node 24 or newer.

```bash
git clone https://github.com/andrewsiah/awesome-worlds-site && cd awesome-worlds-site
npm ci
npm run build && npm run dev
```

Open http://localhost:4173. It has its own empty database, so nothing you do there is real. To try comments and votes, open http://localhost:4173/?as=yourname once. Run `npm run build` and start it again after each change.

## Ship it

1. Make a branch, change something, and run `npm run build && npm test`.
2. Push it and open a pull request. The checks run, and a comment gives you a preview link with its own test database. Previews are private, so ask Andrew to invite the Google account you use.
3. Merge it. Every push to `main` goes live by itself in a minute or two. If a check fails, nothing goes live and the old version stays up.

To undo a change, revert it on `main`.

## Where things are

| File | What it does |
| --- | --- |
| `worker/index.js` | The pages: home, search, a world, and all addresses |
| `worker/style.css` | How it looks |
| `worker/portals.js` | The portals, their videos, and the flight into a world |
| `worker/stars.js` | The stars on the first screen |
| `worker/comments.js`, `submissions.js`, `submit-pages.js`, `visits.js` | Comments, submitted worlds with votes and reviews, and visit counts |
| `worker/cloudflare.js` | Who is signed in, limits on posting, and keeping reviews and previews private |
| `drizzle/` | The database tables |
| `cloudflare.config.ts` | The Cloudflare setup |

The worlds themselves come from [`data/worlds.json`](https://github.com/andrewsiah/awesome-worlds/blob/main/data/worlds.json) in the feed's repo, which updates every morning. The site reads it live, so new worlds need no deploy. How they're found and scored is decided there, not here.

## For AI agents

- Edit files in `worker/`, never in `dist/`, which is built from them.
- `scripts/build.mjs` joins the modules into one file, so top-level names must be unique across `worker/`, and a new module has to be added to the list in that script.
- Escape all text from the feed or from people with `esc()`, and pass every outside link through `web()`. Both are tested.
- Check your change at desktop and phone width, with no errors in the browser console.
- Don't change `cloudflare.config.ts`, `.github/` or `drizzle/` unless you were asked to. New tables aren't added by the deploy: Andrew has to apply them first.
- Never commit keys. Use the `cf` command for Cloudflare, not Wrangler.

## What a push can't do

The deploy key can only change this site. A new database file in `drizzle/`, or a change of web address, needs Andrew or their agent to apply it in Cloudflare first:

```bash
npx cf d1 migrations apply e1c8a7cc-7f3d-42b7-a228-a805b957bef8 --dir drizzle
```
