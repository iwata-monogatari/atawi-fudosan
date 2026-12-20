const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const sample = read('karte/sample/index.html');
const karte = read('karte/index.html');
const source = read('functions/_middleware.js');
const fetchFooter = vm.runInNewContext(
  '(' + source.slice(source.indexOf('async function fetchFooter('),source.indexOf('function isReadRequest(')).trim() + ')',
  {URL}
);

test('Sample request links open the actual form and pricing opens the terms', () => {
  assert.match(sample, /href="\/karte\/#unifiedApply">無料で依頼/);
  assert.match(sample, /id="sampleApplyButton" href="\/karte\/#unifiedApply"/);
  assert.match(sample, /href="\/karte\/#contact-flow">申込みページの無料範囲/);
  assert.match(karte, /<form [^>]*id="unifiedApply"/);
  assert.match(karte, /id="contact-flow"/);
  assert.match(karte, /href="#unifiedApply"[^>]*>申し込む/);
});

test('The actual compact footer keeps query and form state on Karte and deep-links from the sample only', async () => {
  const original = read('partials/consultation-footer.html');
  const render = url => fetchFooter({request:{url},env:{ASSETS:{fetch:async asset=>{
    assert.equal(asset.pathname,'/partials/consultation-footer.html');
    return {ok:true,text:async()=>original};
  }}}});
  const here = 'https://example.test/karte/?area=test&check=test';
  const getEntry = html => html.match(/<a href="([^"]+)"[^>]*>実家カルテを依頼<\/a>/)[1];
  assert.equal(getEntry(await render(here)), '#unifiedApply');
  assert.equal(new URL(getEntry(await render(here)), here).href, here+'#unifiedApply');
  assert.equal(getEntry(await render('https://example.test/karte/sample/')), '/karte/#unifiedApply');
  for (const route of ['/', '/faq/', '/privacy/', '/karte/line/', '/results/']) {
    assert.equal(await render('https://example.test'+route),original,route);
  }
  assert.equal(await fetchFooter({request:{url:here},env:{ASSETS:{fetch:async()=>({ok:false})}}}),null);
});
