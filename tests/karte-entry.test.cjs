const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../karte/index.html'), 'utf8');

test('Karte entry links reach the form directly without skipping required fields', () => {
  for (const marker of ['id="karteStart"', 'class="home-text-link"', 'class="k"']) {
    const link = html.split('<a '+marker)[1].split('>')[0];
    assert.ok(link.includes('href="#unifiedApply"'));
    assert.ok(link.includes('data-stage="cta_click"'));
  }
  assert.match(html, /id="addressDetail" required/);
  const field = html.match(/<input[^>]*id="addressDetail"[^>]*>/)[0];
  assert.match(field, /aria-describedby="addressDetailExample addressDetailHelp addressDetailError"/);
  assert.match(field, /autocomplete="street-address"/);
  const example = html.indexOf('id="addressDetailExample"');
  assert.ok(example > html.indexOf('id="addressDetail"'));
  assert.ok(example < html.indexOf('id="addressDetailHelp"'));
  assert.match(html, /id="addressDetailExample">入力例：町名は「見付」、番地・地番は「123番4」と分けて入力してください。<\/p>/);
});

test('Karte step changes exclude same-panel validation and hidden autofill', () => {
  const events = [], handlers = {};
  const panels = [0,1,2].map(() => ({
    hidden:false, prepend(){},
    querySelector:s=>s==='h3'?{focus(){},scrollIntoView(){}}:null
  }));
  const fields = {
    unifiedApply:{querySelectorAll:()=>panels,addEventListener:(k,fn)=>{handlers[k]=fn;}},
    city:{value:'磐田市'},town:{value:'見付'},addressDetail:{value:''},
    mail:{value:'sample',closest:()=>panels[2].hidden?panels[2]:null}
  };
  const ctx = vm.createContext({
    document:{getElementById:id=>fields[id],createElement:()=>({}),querySelector:()=>({value:'email'})},
    window:{innerHeight:568,karteAddress:{detailValid:()=>false}},
    isSupportedCity:()=>true,trackEvent:name=>events.push(name),
    trackKarteStage:name=>events.push(name),markFormStart:()=>events.push('start')
  });
  const start = html.indexOf("(function(){\n var f=document.getElementById('unifiedApply')");
  assert.ok(start>0);
  vm.runInContext(html.slice(start,html.indexOf('})();',start)+5),ctx);
  vm.runInContext(html.slice(html.indexOf('function captureKarteContact()'),html.indexOf("['mail', 'tel'].forEach",html.indexOf('function captureKarteContact()'))),ctx);
  ctx.captureKarteContact();
  const target = {closest:()=>panels[0],getBoundingClientRect:()=>({height:45,top:50,bottom:95})};
  handlers.input({isTrusted:false,target});
  assert.deepEqual(events,[]);
  handlers.click({isTrusted:true,target});
  assert.equal(ctx.window.kStepMove(),true);
  assert.equal(ctx.window.kStepMove(),false);
  ctx.window.kShow(1);
  handlers.input({isTrusted:true,target});
  assert.deepEqual(events,['form_view','karte_address_step','karte_address_invalid']);
  ctx.window.kShow(2);
  ctx.captureKarteContact();
  assert.deepEqual(events.slice(-3),['karte_contact_step','start','contact_input']);
});

test('Ward alone focuses town, corrected town keeps the lot, incomplete lots still focus the lot', async () => {
  const fields = {};
  let focused, requests = 0;
  function field(id) {
    return fields[id] ||= {value:'', style:{}, classList:{add(){},remove(){}},
      focus(){focused=id;}, setAttribute(){}, removeAttribute(){}};
  }
  const ctx = vm.createContext({
    window:{}, document:{getElementById:field,querySelector:()=>({value:'email'})},
    trackEvent(){}, isSupportedCity:()=>true,
    fetch(){requests++;throw new Error('No network expected');}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/property-address.js'),'utf8'),ctx);
  for (const start of ['function setFieldError(', 'function clearFieldError(', 'async function submitUnifiedKarte(']) {
    const index = html.indexOf(start);
    assert.ok(index>=0);
    vm.runInContext(html.slice(index,html.indexOf('\n}',index)+2),ctx);
  }
  field('city').value='浜松市';
  field('addressDetail').value='1丁目2番3号';
  for (const ward of ['中央区','浜名区','天竜区']) {
    field('town').value=ward;
    focused='';
    await ctx.submitUnifiedKarte({preventDefault(){}});
    assert.equal(focused,'town');
    assert.match(field('addrError').textContent,/区名に続けて町名/);
    assert.equal(field('addressDetailError').textContent,'');
    assert.equal(field('addressDetail').value,'1丁目2番3号');
  }
  field('town').value='中央区　住吉';
  for(const lot of ['', '1丁目', '1丁目2番の']) {
    field('addressDetail').value=lot;
    focused='';
    await ctx.submitUnifiedKarte({preventDefault(){}});
    assert.equal(focused,'addressDetail');
    assert.equal(field('addrError').textContent,'');
    assert.match(field('addressDetailError').textContent,/番地・地番/);
  }
  assert.equal(requests,0);
});

test('Karte explains repeated town in lot only when the remainder is valid and never rewrites', async () => {
  const fields = {};
  let focused, requests = 0;
  const events = [];
  function field(id) {
    return fields[id] ||= {value:'', style:{}, classList:{add(){},remove(){}},
      focus(){focused=id;}, setAttribute(){}, removeAttribute(){}};
  }
  const ctx = vm.createContext({
    window:{}, document:{getElementById:field,querySelector:()=>({value:'email'})},
    trackEvent(...args){ events.push(args); }, isSupportedCity:()=>true,
    fetch(){requests++;throw new Error('No network expected');}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/property-address.js'),'utf8'),ctx);
  for (const start of ['function setFieldError(', 'function clearFieldError(', 'async function submitUnifiedKarte(']) {
    const index=html.indexOf(start);
    assert.ok(index>=0);
    vm.runInContext(html.slice(index,html.indexOf('\n}',index)+2),ctx);
  }
  field('city').value='磐田市';
  field('town').value='見付';
  for (const [value, repeated] of [
    ['見付123番4',true], ['見付 １２３－４',true],
    ['見付1丁目',false], ['見付',false], ['見付不明',false],
    ['中泉123番4',false], ['見付字東新町123番4',false], ['',false]
  ]) {
    field('addressDetail').value=value;
    focused='';
    await ctx.submitUnifiedKarte({preventDefault(){}});
    assert.equal(focused,'addressDetail');
    assert.equal(field('town').value,'見付');
    assert.equal(field('addressDetail').value,value);
    assert.equal(field('addressDetailError').textContent.startsWith('町名まで入力されています。'),repeated,value);
    assert.match(field('addressDetailError').textContent,/番地・地番/);
  }
  assert.equal(requests,0);
  assert.ok(events.every(e=>e.length===1 && e[0]==='form_error_address_detail'));
});

test('Karte final step shows the same fees and timing in place without leaving the form', () => {
  const form = html.split('id="unifiedApply"')[1].split('</form>')[0];
  const panel = form.split('class="kPanel"')[3];
  const terms = panel.match(/<details [^>]*id="karteFinalTerms">([\s\S]*?)<\/details>/)[1];
  assert.ok(panel.indexOf('id="karteFinalTerms"') > panel.indexOf('id="addressContact"'));
  assert.ok(panel.indexOf('id="karteFinalTerms"') < panel.indexOf('id="applyBtn"'));
  assert.match(terms, /<summary>料金・受取り時期を確認する<\/summary>/);
  const intro = html.split('id="contact-flow-title">')[1].split('</h3>')[1].split('<details')[0].trim();
  assert.match(intro, /作成・相談は無料/);
  assert.match(intro, /2営業日以内/);
  assert.match(intro, /そろった日の翌々日まで/);
  assert.ok(terms.includes(intro));
  assert.match(terms, /href="\/faq\/#cost" target="_blank" rel="noopener"/);
  assert.doesNotMatch(terms, /<(input|button|form)\b|href="#contact-flow"/);
});

test('Karte marks only the active contact field as required and keeps both routes available', () => {
  const panel = html.split('id="unifiedApply"')[1].split('</form>')[0].split('class="kPanel"')[3];
  assert.match(panel, /<h3[^>]*><b>3 \/ 3<\/b>初回の連絡方法<\/h3>/);
  assert.match(panel, /どちらか一方.*PDFの受取先は受付後に確認します/);
  assert.match(panel, /for="mail" id="mailLabel">メールアドレス <span class="req">必須/);
  assert.match(panel, /for="tel" id="telLabel" hidden>電話番号 <span class="req">必須/);
  assert.match(panel, /id="mail" required/);
  assert.match(panel, /id="tel"[^>]* hidden>/);
  const fields = { mail: {}, mailLabel: {}, tel: {}, telLabel: {} };
  const context = { document: { getElementById: id => fields[id] }, clearFieldError(){}, captureKarteContact(){} };
  vm.runInNewContext(html.match(/function setContactMethod\(method\) \{[\s\S]*?\n\}/)[0], context);
  for (const method of ['phone','email']) {
    context.setContactMethod(method);
    for (const field of ['mail','tel']) {
      const active = field === (method === 'phone' ? 'tel' : 'mail');
      assert.equal(fields[field].required, active);
      assert.equal(fields[field].hidden, !active);
      assert.equal(fields[field+'Label'].hidden, !active);
    }
  }
});

test('Application links in featured guides, vacant-home articles and cases open step one', () => {
  assert.match(html, /<form [^>]*id="unifiedApply"/);
  const pages = [
    "blog/20260719-oyanoie-shorui-meigi/index.html",
    "blog/20260720-souzoku-touki-kigen-iwata-fukuroi/index.html",
    "blog/20260727-ihin-seiri-jikka/index.html",
    "blog/20260806-tedori-de-kangaeru/index.html",
    "blog/20260720-koteishisanzei-tsuchisho-mikata/index.html",
    "blog/20261219-fukuroi-ukari-iju-akiya-reform/index.html",
    "blog/20260728-akiya-kusa-ekkyo/index.html",
    "karte/cases/index.html"
  ];
  for (const page of pages) {
    const source = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const links = [...source.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
      .filter(([, , label]) => /^(?:ふじがおか実家)?(?:カルテを)?(?:申し込む|頼む)$/.test(label.trim()));
    assert.ok(links.length >= 2, page);
    for (const [, href] of links) {
      const url = new URL(href.replaceAll('&amp;', '&'), 'https://fudosan.atawi.link/' + page);
      assert.equal(url.origin + url.pathname + url.hash, 'https://fudosan.atawi.link/karte/#unifiedApply', page);
      if (url.searchParams.get('utm_source') === 'blog') assert.ok(url.searchParams.get('utm_content'), page);
    }
  }
});
