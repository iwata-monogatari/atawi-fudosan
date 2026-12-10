const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const NOTE = '掲載するのは依頼日・市町名・町名までです。番地やお名前は公開しません。';

test('listing scope note sits beside the public list and both application forms', () => {
  for (const file of ['index.html', 'karte/index.html', 'appraisals/index.html']) assert.ok(read(file).includes(NOTE), file);
  const home = read('index.html');
  assert.ok(home.indexOf(NOTE) < home.indexOf('class="appraisal-table"'), 'home note precedes the list');
});

test('application forms offer a listing opt-out and send it with the request', () => {
  for (const file of ['index.html', 'karte/index.html']) {
    const html = read(file);
    assert.match(html, /<input type="checkbox" id="listOptOut"[^>]*>/, file);
    assert.ok(!/id="listOptOut"[^>]*\brequired\b/.test(html), file + ': opt-out stays optional');
    assert.match(html, /listing: \(function\(\)\{[^}]*listOptOut[^}]*掲載を希望しない/, file);
    assert.ok(html.indexOf('id="listOptOut"') < html.indexOf('id="applyBtn"'), file);
  }
});

test('notification mail carries the listing choice', async () => {
  const { onRequestPost } = await import('../functions/api/karte-apply.js');
  const original = global.fetch, log = console.log; let sent; console.log = () => {};
  global.fetch = async (_, init) => { sent = JSON.parse(init.body); return { ok: true }; };
  try {
    const body = JSON.stringify({ addr: '磐田市 架空テスト町 123番地4', mail: 'qa@example.com', listing: '掲載を希望しない' });
    const res = await onRequestPost({ request: new Request('https://example.test/', { method: 'POST', body }), env: { RESEND_API_KEY: 'TEST' } });
    assert.equal(res.status, 200);
    assert.match(sent.text, /依頼一覧への掲載: 掲載を希望しない/);
  } finally { global.fetch = original; console.log = log; }
});

test('hero address starter validates the lot number before handing over, and never submits', () => {
  const html = read('index.html');
  const start = html.indexOf('function startHeroAddress('), code = html.slice(start, html.indexOf('\nfunction startPhotoApply', start));
  assert.match(code, /karteAddress\.detailValid\(detail\)/);
  assert.match(code, /karteAddress\.addressValid\(/);
  assert.ok(!/postKarte|fetch\(/.test(code), 'starter must not send');
  const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('</section>', html.indexOf('<section class="hero"')));
  assert.match(hero, /id="heroStart"/);
  assert.ok(!hero.includes('hero-service-links'), 'other-site banners sit below the application form');
  assert.ok(html.indexOf('hero-service-banner--sale') > html.indexOf('id="applyBtn"'));
});
