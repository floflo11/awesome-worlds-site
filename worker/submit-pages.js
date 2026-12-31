// The submit form and the reviewer's page.
import { esc, head, when } from './index.js';
const WHY = {
  url: 'Add the full link to your world, starting with https://.',
  title: 'Add a name of up to 80 characters.',
  long: 'Keep your name under 40 characters and the description under 200.',
  link: 'The post and picture links need to start with https://. You can also leave them empty.',
  twice: 'Someone already sent in this link. If it isn\'t on the site yet, it\'s waiting for review.',
  busy: 'A lot of worlds came in this hour. Try again later today.',
  down: 'Your world couldn\'t be saved. Try again in a few minutes.',
};
const bar = '<nav class="bar"><a class="brand" href="/">Awesome Worlds</a><a href="/#worlds">Today\'s portals</a></nav>';
export function submitPage({ sent, refused, was = {} } = {}) {
  const field = (name, label, more = '', hint = '') => `<label>${label}${hint ? `<small>${hint}</small>` : ''}<input name="${name}" value="${esc(was[name])}" ${more}></label>`;
  const body = sent
    ? `<div class="sent"><h1>Your world is in</h1><p>We look at every world before it goes up. Once it's approved, it shows under Just submitted, where people can vote for it.</p><p><a class="btn" href="/submit">Submit another world</a></p></div>`
    : `<div><h1>Submit a world</h1><p>Built a 3D world people can open in a browser, or found a great one? Send us the link. The most loved ones can make the daily top 10.</p></div>
<form method="post" action="/submit">${WHY[refused] ? `<p class="refused" role="alert">${WHY[refused]}</p>` : ''}
${field('url', 'Link to the world', 'type="url" required maxlength="500" placeholder="https://"')}
${field('title', 'Name of the world', 'required maxlength="80"')}
${field('by', 'Who made it', 'maxlength="40"', 'Optional')}
<label>What is it like in there?<small>Optional, one sentence</small><textarea name="blurb" maxlength="200" rows="2">${esc(was.blurb)}</textarea></label>
${field('post', 'Link to a post about it', 'type="url" maxlength="500" placeholder="https://"', 'Optional. Reddit, X or GitHub')}
${field('image', 'Link to a thumbnail', 'type="url" maxlength="500" placeholder="https://"', 'Optional. Without one, we use your site\'s share picture')}
<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="btn">Submit this world</button></form>`;
  return `${head({ title: 'Submit a world, Awesome Worlds', about: 'Send us a 3D world people can open in a browser.' })}<header class="plain">${bar}</header><main class="send">${body}</main></body></html>`;
}
export function claimPage(code) {
  return `${head({ title: 'Review, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="send"><div><h1>Become the reviewer</h1><p>You'll approve or decline submitted worlds, and you can delete any comment. This works for one person only.</p></div>
<form method="post" action="/review/claim"><input type="hidden" name="code" value="${esc(code)}"><button class="btn">Make me the reviewer</button></form></main></body></html>`;
}
export function reviewPage(waiting, approved) {
  const act = (s, what, word, style) => `<form method="post" action="/review/${esc(s.id)}/${what}"><button class="${style}">${word}</button></form>`;
  const row = (s) => `<li>${s.image ? `<img src="/pic/new/${esc(s.id)}" alt="" loading="lazy">` : '<span class="blank">No picture sent</span>'}<div><h3>${esc(s.title)}</h3><p class="credit">${s.by ? `${esc(s.by)}, ` : ''}${when(s.created_at)}</p>${s.blurb ? `<p>${esc(s.blurb)}</p>` : ''}
<p class="links"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>${s.post ? `<a href="${esc(s.post)}" target="_blank" rel="noopener noreferrer">Their post</a>` : ''}</p>
<div class="acts">${s.status === 'waiting' ? act(s, 'approve', 'Approve', 'btn') + act(s, 'decline', 'Decline', 'quiet') : `<p class="credit">${s.votes} ${s.votes === 1 ? 'vote' : 'votes'}</p>${act(s, 'decline', 'Take down', 'quiet')}`}</div></div></li>`;
  return `${head({ title: 'Review, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="review"><h1>Waiting for you${waiting.length ? ` <span>${waiting.length}</span>` : ''}</h1>
${waiting.length ? `<ol>${waiting.map(row).join('')}</ol>` : '<p>Nothing is waiting. New worlds show up here when someone submits one.</p>'}
${approved.length ? `<h2>On the site</h2><ol>${approved.map(row).join('')}</ol>` : ''}</main></body></html>`;
}
// Google draws its own button here. It sends a signed note back to /signin/google, which checks it.
export const signInPage = (client, origin) => `${head({ title: 'Sign in, Awesome Worlds', about: '' })}<header class="plain">${bar}</header><main class="send"><div><h1>Sign in</h1><p>You only need this to comment or vote. We don't keep your email, and comments show only the name you type.</p></div>
<div><div id="g_id_onload" data-client_id="${esc(client)}" data-ux_mode="redirect" data-login_uri="${esc(origin)}/signin/google" data-auto_prompt="false"></div><div class="g_id_signin" data-type="standard" data-size="large" data-theme="filled_blue" data-shape="pill" data-text="continue_with"></div><script src="https://accounts.google.com/gsi/client" async></script></div></main></body></html>`;
