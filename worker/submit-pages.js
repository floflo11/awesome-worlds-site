// The submit form and the reviewer's page.
import { esc, head, when } from './index.js';
import { nameless } from './submissions.js';
import { TRAFFIC } from './visits.js';
const WHY = {
  url: 'Add the full link to your world, starting with https://.',
  post: 'That link opens a post, a video or code. Add the link that opens the world itself, so people can play it right away.',
  title: 'Add a name of up to 80 characters.',
  long: 'Keep your name under 40 characters and the description under 200.',
  link: 'The post and picture links need to start with https://. You can also leave them empty.',
  twice: 'Someone already sent in this link. If it isn\'t on the site yet, it\'s waiting for review.',
  busy: 'A lot of worlds came in this hour. Try again later today.',
  down: 'Your world couldn\'t be saved. Try again in a few minutes.',
};
const bar = '<nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="/#worlds">Today\'s portals</a></nav>';
export function submitPage({ sent, refused, me = '', was = {} } = {}) {
  const field = (name, label, more = '', hint = '') => `<label>${label}${hint ? `<small>${hint}</small>` : ''}<input name="${name}" value="${esc(was[name])}" ${more}></label>`;
  const body = sent
    ? `<div class="sent"><h1>Your world is in</h1><p>We look at every world before it goes up. Once it's approved, it shows under Just submitted, where people can vote for it.</p><p><a class="btn" href="/submit">Submit another world</a></p></div>`
    : `<div><h1>Submit a world</h1><p>Built a 3D world people can open and play in a browser, or found a great one? Send us the link that opens it. The most loved ones can make the top 10.</p>${me ? `<p class="note">You're submitting as <b>${esc(me)}</b>.</p>` : ''}</div>
<form method="post" action="/submit">${WHY[refused] ? `<p class="refused" role="alert">${WHY[refused]}</p>` : ''}
${field('url', 'Link that opens the world', 'type="url" required maxlength="500" placeholder="https://"', 'People should be able to play it right away, without signing in')}
${field('title', 'Name of the world', 'required maxlength="80"')}
${field('by', 'Who made it', 'maxlength="40"', 'Optional')}
<label>What is it like in there?<small>Optional, one sentence</small><textarea name="blurb" maxlength="200" rows="2">${esc(was.blurb)}</textarea></label>
${field('post', 'Link to a post about it', 'type="url" maxlength="500" placeholder="https://"', 'Optional. Reddit, X or GitHub')}
${field('image', 'Link to a thumbnail', 'type="url" maxlength="500" placeholder="https://"', 'Optional. Without one, we use your site\'s share picture')}
<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="btn">Submit this world</button></form>`;
  return `${head({ title: 'Submit a world, Awesome Worlds', about: 'Send us a 3D world people can open in a browser.' })}<header class="plain">${bar}</header><main class="send">${body}</main>${TRAFFIC}</body></html>`;
}
// One link, nothing else. It joins the same review queue.
const HAVE = { url: 'That doesn\'t look like a full link. It needs to start with https://.', post: WHY.post, twice: 'Someone already sent us that one. It\'s waiting for review, or already on the site.', busy: WHY.busy, down: 'Your link couldn\'t be saved. Try again in a few minutes.' };
export const missedBox = ({ said = '', have } = {}) => `<section class="missed" id="missed"><h2>Did we miss one?</h2>${said === 'sent' ? '<p role="status">Thanks. We\'ll take a look, and add it if it fits.</p>' : '<p>Paste the link to a 3D world people can open and play, and we\'ll take a look.</p>'}${said === 'have' && have ? `<p class="refused" role="alert">We already have that one. <a href="${have.path}">See ${esc(have.title)}</a></p>` : HAVE[said] ? `<p class="refused" role="alert">${HAVE[said]}</p>` : ''}
<form method="post" action="/submit"><input type="hidden" name="quick" value="1"><label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><input type="url" name="url" required maxlength="500" placeholder="https://" aria-label="Link"><button class="btn">Send link</button></form></section>`;
export function claimPage(code) {
  return `${head({ title: 'Review, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="send"><div><h1>Become the reviewer</h1><p>You'll approve or decline submitted worlds, and you can delete any comment. This works for one person only.</p></div>
<form method="post" action="/review/claim"><input type="hidden" name="code" value="${esc(code)}"><button class="btn">Make me the reviewer</button></form></main></body></html>`;
}
function trafficReport(rows) {
  if (!rows) return '<p>Site traffic is temporarily unavailable.</p>';
  return `<section class="traffic"><table><caption>Site traffic</caption>
<thead><tr><th scope="col">Metric</th><th scope="col">Today</th><th scope="col">7 days</th><th scope="col">30 days</th></tr></thead>
<tbody>${rows.map(([label, ...counts]) => `<tr><th scope="row">${label}</th>${counts.map(n => `<td>${n.toLocaleString('en-US')}</td>`).join('')}</tr>`).join('')}</tbody></table>
<p>Pacific time, including today. Visits are estimates based on a 30-minute gap between pageviews. Sources show where visits began. Outbound clicks count links to worlds from their detail pages.</p></section>`;
}
export function reviewPage(waiting, approved, traffic) {
  const act = (s, what, word, style) => `<form method="post" action="/review/${esc(s.id)}/${what}">${what === 'approve' && !s.title ? '<label>Name<small>Leave empty to use the site\'s own</small><input name="title" maxlength="80"></label>' : ''}<button class="${style}">${word}</button></form>`;
  const row = (s) => `<li>${s.image ? `<img src="/pic/new/${esc(s.id)}" alt="" loading="lazy">` : '<span class="blank">No picture sent</span>'}<div><h3>${esc(s.title || nameless(s.url))}</h3><p class="credit">${s.by ? `Made by ${esc(s.by)}, ` : ''}${s.handle ? `sent in by ${esc(s.handle)}, ` : ''}${when(s.created_at)}</p>${s.blurb ? `<p>${esc(s.blurb)}</p>` : ''}
<p class="links"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>${s.post ? `<a href="${esc(s.post)}" target="_blank" rel="noopener noreferrer">Their post</a>` : ''}</p>
<div class="acts">${s.status === 'waiting' ? act(s, 'approve', 'Approve', 'btn') + act(s, 'decline', 'Decline', 'quiet') : `<p class="credit">${s.votes} ${s.votes === 1 ? 'vote' : 'votes'}</p>${act(s, 'decline', 'Take down', 'quiet')}`}</div></div></li>`;
  return `${head({ title: 'Review, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="review">${trafficReport(traffic)}<h1>Waiting for you${waiting.length ? ` <span>${waiting.length}</span>` : ''}</h1>
${waiting.length ? `<ol>${waiting.map(row).join('')}</ol>` : '<p>Nothing is waiting. New worlds show up here when someone submits one.</p>'}
${approved.length ? `<h2>On the site</h2><ol>${approved.map(row).join('')}</ol>` : ''}</main></body></html>`;
}
const NOT_SENT = {
  bad: 'That doesn\'t look like an email address. Check it and try again.',
  busy: 'Too many links were asked for. Wait 15 minutes and try again.',
  down: 'The email couldn\'t be sent. Try again in a few minutes.',
  old: 'That link was already used, or it\'s more than 15 minutes old. Ask for a new one.',
};
const back = (q) => encodeURIComponent(q.get('return_to') || '/');
const signPage = (body) => `${head({ title: 'Sign in, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="send">${body}</main></body></html>`;
export function signInPage(q) {
  if (q.has('sent')) return signPage(`<div class="sent"><h1>Check your email</h1><p>We sent you a link to sign in. It works once, for 15 minutes. If you don't see it, look in your spam folder.</p><p><a class="btn ghost" href="/signin?return_to=${back(q)}">Use another email</a></p></div>`);
  const why = Object.keys(NOT_SENT).find((k) => q.has(k));
  return signPage(`<div><h1>Sign in</h1><p>You only need this to comment or vote. We'll email you a link, so there's no password. We never show your email.</p></div>
<form method="post" action="/signin?return_to=${back(q)}">${why ? `<p class="refused" role="alert">${NOT_SENT[why]}</p>` : ''}<label>Your email<input type="email" name="email" required maxlength="200" autocomplete="email" autofocus></label><button class="btn">Email me a link</button></form>`);
}
const FINISH = `<script>(()=>{const f=document.querySelector('#in');let done;const go=()=>{if(!done&&document.visibilityState==='visible'){done=true;f.submit()}};go();document.addEventListener('visibilitychange',go)})()</script>`;
// Finishes by itself once someone is looking at the page. The button is for browsers without scripts.
export const openPage = (q) => signPage(`<div><h1>Signing you in</h1><p>This takes a second. If nothing happens, press the button.</p></div>
<form id="in" method="post" action="/signin/open?return_to=${back(q)}"><input type="hidden" name="token" value="${esc(q.get('token') ?? '')}"><button class="btn">Sign in</button></form>
${FINISH}`);
const NO_HANDLE = { shape: 'Use 3 to 20 letters, numbers, dashes or underscores.', taken: 'That handle is taken. Try another one.' };
export const handlePage = ({ back, refused, was = '', mail, news }) => signPage(`<div><h1>Pick your handle</h1><p>This is the name people see on everything you post here. You can't change it later, and your email is never shown.</p></div>
<form method="post" action="/handle?return_to=${encodeURIComponent(back)}">${NO_HANDLE[refused] ? `<p class="refused" role="alert">${NO_HANDLE[refused]}</p>` : ''}<label>Handle<small>3 to 20 letters, numbers, dashes or underscores</small><input name="handle" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_\\-]+" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus value="${esc(was)}"></label>${mail ? `<label class="tick"><input type="checkbox" name="news" value="1"${news ? ' checked' : ''}><span>Email me the day's top worlds. You can unsubscribe any time.</span></label>` : ''}<button class="btn">Use this handle</button></form>`).replace('Sign in, Awesome', 'Pick your handle, Awesome');
// The daily email: the box to ask for it, and the pages its links open.
export const newsBox = () => `<section class="missed"><h2>Get the top worlds by email</h2><p>The day's best 3D worlds, once a day.</p>
<form method="post" action="/newsletter"><label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><input type="email" name="email" required maxlength="200" autocomplete="email" placeholder="you@example.com" aria-label="Your email"><button class="btn">Sign me up</button></form></section>`;
const NEWS = {
  sent: ['Check your email', 'We sent you a link to confirm. Once you open it, you\'re on the list.'],
  joined: ['You\'re on the list', 'The daily email starts soon. Every one has a link to unsubscribe.'],
  bad: ['Check that address', NOT_SENT.bad], busy: ['Wait a little', 'Too many links were asked for. Try again in 15 minutes.'], down: ['That didn\'t work', 'We couldn\'t send the email. Try again in a few minutes.'],
  old: ['That link is out of date', 'It was already used, or it\'s more than a day old. Sign up again to get a new one.'],
};
const newsPage = (title, words, more = '') => signPage(`<div${more ? '' : ' class="sent"'}><h1>${title}</h1><p>${words}</p>${more ? '' : '<p><a class="btn" href="/">See today\'s portals</a></p>'}</div>${more}`).replace('Sign in, Awesome', 'Daily email, Awesome');
export function newsletterPage(path, q) {
  if (path === '/newsletter/confirm') return newsPage('Adding you to the list', 'This takes a second. If nothing happens, press the button.', `<form id="in" method="post" action="/newsletter/confirm"><input type="hidden" name="token" value="${esc(q.get('token') ?? '')}"><button class="btn">Send me the daily email</button></form>${FINISH}`);
  if (path === '/newsletter/stop') return q.has('done') ? newsPage('You\'re unsubscribed', 'We won\'t send you the daily email any more.') : newsPage('Stop the daily email?', 'You won\'t get any more of them. If you have an account, it stays.', `<form method="post" action="/newsletter/stop?id=${encodeURIComponent(q.get('id') ?? '')}"><button class="btn">Unsubscribe</button></form>`);
  const said = NEWS[Object.keys(NEWS).find((k) => q.has(k))];
  return said ? newsPage(...said) : signPage(newsBox()).replace('Sign in, Awesome', 'Daily email, Awesome');
}
