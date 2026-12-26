const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const parent = 'guide/parent-care-home-house/index.html';
const tool = '_tools/add-authority-content-20261012.py';
const oldRent = '貸すと空き家の3,000万円特別控除は使えなくなる';

test('tax document guidance distinguishes Iwata documents and applicants and preserves publication date', () => {
  const route = 'blog/20260720-koteishisanzei-tsuchisho-mikata/';
  const html = read(route+'index.html');
  assert.equal((html.match(/id="missing-tax-notice"/g)||[]).length, 1);
  for (const text of ['名寄帳兼課税台帳','評価証明書','納税証明書','通知書を再発行できるかも、市へ確認','同一世帯','相続関係','物件だけを指定した委任状','本人の住所登録地','本人の意思確認が難しい場合','1006295.html']) assert.ok(html.includes(text), text);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const article = blocks.find(x=>Array.isArray(x['@type']) && x['@type'].includes('BlogPosting'));
  assert.equal(article.datePublished, '2026-07-20T09:00:00+09:00');
  assert.ok(article.dateModified >= '2026-10-20');
  assert.ok(read('sitemap-blog.xml').includes(`<loc>https://fudosan.atawi.link/${route}</loc><lastmod>${article.dateModified}</lastmod>`));
  for (const text of ['親の土地を市役所で調べるには', 'href="#missing-tax-notice"', '市の課税資料と登記は別の情報', 'houmukyoku.moj.go.jp/homu/shomeisho_000001.html']) assert.ok(html.includes(text), text);
  const souzoku = read('souzoku/index.html');
  for (const text of ['/areas/fukuroi/koteishisanzei/', 'city.fukuroi.shizuoka.jp/soshiki/7/2/koteishisan/1422535327198.html', 'nta.go.jp/taxes/shiraberu/sodan/denwa-sodan/case2.htm']) assert.ok(souzoku.includes(text), text);
});

test('tax article separates land identifiers from application requirements and keeps dated links', () => {
  const route = 'blog/20260720-koteishisanzei-tsuchisho-mikata/';
  const html = read(route+'index.html');
  const landRow = html.match(/<tr><td>土地の所在地・地番<\/td><td>(.*?)<\/td><\/tr>/)?.[1];
  assert.ok(landRow, 'land identifier row');
  for (const text of ['同じとは限りません', '宛先住所ではなく', '「土地」欄', '枝番', '家屋番号とは分けて', '自治体によって異なります']) assert.ok(landRow.includes(text), text);
  const cta = html.match(/<div class="blog-common-cta" data-common-karte-cta="true"[\s\S]*?<\/div>/)?.[0];
  assert.ok(cta, 'existing final CTA');
  for (const text of ['カルテの申込みには', '市町・町名に加えて番地・地番と連絡先が必要', '課税明細書の土地欄や登記書類で確認']) assert.ok(cta.includes(text), text);
  for (const href of [
    `https://fudosan.atawi.link/karte/?utm_source=blog&utm_medium=internal&utm_campaign=common_cta&utm_content=20260720-koteishisanzei-tsuchisho-mikata#unifiedApply`,
    'https://line.me/R/ti/p/%40531nwfsc'
  ]) assert.ok(cta.includes(`href="${href}"`), href);
  assert.ok(cta.includes('通知書の読み方は、手元の書類だけでも相談できます。'), 'general document consultation remains');
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const article = blocks.find(x=>Array.isArray(x['@type']) && x['@type'].includes('BlogPosting'));
  assert.equal(article.datePublished, '2026-07-20T09:00:00+09:00');
  const [year,month,day] = article.dateModified.split('-').map(Number);
  assert.ok(html.includes(`更新：${year}年${month}月${day}日`), 'visible modified date');
  assert.ok(html.includes(`property="article:modified_time" content="${article.dateModified}"`), 'social modified date');
  assert.ok(read('sitemap-blog.xml').includes(`<loc>https://fudosan.atawi.link/${route}</loc><lastmod>${article.dateModified}</lastmod>`));
});

test('parent care table identifies inherited-house rules and links the existing owner-sale explanation', () => {
  const html = read(parent);
  assert.ok(!html.includes(oldRent));
  for (const text of ['相続した空き家の特例では、相続後の貸付け','相続した空き家の特例は、相続開始','親が存命中','href="/guide/senior-relocation/"','3302.htm','3306.htm','確定申告']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/data-parent-sale-tax=/g)||[]).length, 1);
  assert.ok(html.includes('"datePublished":"2026-07-23"'));
  const date = html.match(/"dateModified":"([^"]+)"/)[1];
  assert.ok(read('sitemap-core.xml').includes(`<loc>https://fudosan.atawi.link/guide/parent-care-home-house/</loc><lastmod>${date}</lastmod>`));
});

test('scoped parent-care generation preserves other pages, is repeatable, and rejects unknown edits', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parent-tax-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write = (file,content) => {const p=path.join(dir,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,content);};
  write(tool,read(tool));
  const published = read(parent);
  const oldRow = '<tr><th>税の期限</th><td>急いで現金化する必要がない</td><td>'+oldRent+'</td><td>相続開始の日から3年を経過する日の属する年の12月31日までの売却が要件。他の要件も確認</td></tr>';
  const legacy = published.replace(/<tr><th>税の期限・適用条件<\/th>[\s\S]*?<\/tr>/,oldRow).replace(/<p class="fine" data-parent-sale-tax="20261020">[\s\S]*?<\/p>/,'').replace('"dateModified":"2026-10-20"','"dateModified":"2026-10-13"');
  write(parent,legacy);
  write('guide/distant-family-home/index.html','UNRELATED EDIT');
  const run=()=>spawnSync('python',['-X','utf8',tool,'--parent-care-tax-only'],{cwd:dir,encoding:'utf8'});
  let result=run(); assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/changed 1 files/);
  const first=fs.readFileSync(path.join(dir,parent),'utf8');
  assert.equal(first,published);
  result=run(); assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/changed 0 files/);
  assert.equal(fs.readFileSync(path.join(dir,parent),'utf8'),first);
  assert.equal(fs.readFileSync(path.join(dir,'guide/distant-family-home/index.html'),'utf8'),'UNRELATED EDIT');
  const edited=legacy.replace(oldRent,'別担当による未確認の編集'); write(parent,edited);
  assert.notEqual(run().status,0);
  assert.equal(fs.readFileSync(path.join(dir,parent),'utf8'),edited);
  // Rebuilding the marked block from its original insertion anchor must use the same fixed text.
  const unmarked=published.replace(/<!-- authority-20261012 -->[\s\S]*?<\/article>/,'</article>');
  write(parent,unmarked); result=run(); assert.equal(result.status,0,result.stderr);
  const generated=fs.readFileSync(path.join(dir,parent),'utf8');
  assert.ok(!generated.includes(oldRent));
  assert.equal((generated.match(/data-parent-sale-tax=/g)||[]).length,1);
});


test('jikka parent care distinguishes owner sale and inherited-house tax rules', () => {
  const html = read('jikka/articles/after-care-facility.html');
  assert.ok(!html.includes(oldRent));
  for (const text of ['相続した空き家の特例では、相続後の貸付け', '親が存命中', '相続した空き家の特例は、相続開始', 'href="/guide/senior-relocation/"', '3302.htm', '3306.htm', '確定申告']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/data-jikka-parent-tax=/g)||[]).length, 1);
  assert.ok(html.includes('"datePublished":"2026-07-08"'));
  const date = html.match(/"dateModified":"([^"]+)"/)[1];
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(date >= '2026-10-29');
  assert.ok(html.includes(`<time datetime="${date}">`));
  for (const sitemap of ['sitemap-core.xml', 'jikka/sitemap.xml']) {
    assert.ok(read(sitemap).includes(`<loc>https://fudosan.atawi.link/jikka/articles/after-care-facility</loc><lastmod>${date}</lastmod>`));
  }
});

test('scoped jikka generation is repeatable, rejects unexpected edits, and preserves unrelated pages', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(), 'jikka-parent-tax-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(p,v)=>{const dest=path.join(dir,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,v)};
  const article='jikka/articles/after-care-facility.html';
  write(tool,read(tool));
  const published=read(article);
  const oldRow='<div><b>税の期限</b><span>残す：急いで現金化する必要がない<br>貸す：'+oldRent+'<br>売る：相続開始の日から3年を経過する日の属する年の12月31日までの売却が要件。他の要件も確認</span></div>';
  const table = published.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  const legacyRows = [...table.matchAll(/<tr><th scope="row">([\s\S]*?)<\/th><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)]
    .map(([,a,b,c,d])=>`<div><b>${a}</b><span>残す：${b}<br>貸す：${c}<br>売る：${d}</span></div>`).join('');
  assert.equal((legacyRows.match(/<div>/g)||[]).length, 5);
  const legacy = published.replace(/<div class="care-comparison-scroll"[\s\S]*?<\/table><\/div>/,'<table class="info-table">'+legacyRows+'</table>')
    .replace(/<div><b>税の期限・適用条件<\/b><span>[\s\S]*?<\/span><\/div>/,oldRow)
    .replace(/<p class="fine" data-jikka-parent-tax="20261028">[\s\S]*?<\/p>/,'')
    .replace('<link rel="stylesheet" href="/jikka/assets/care-comparison.css?v=20261029">\n','')
    .replace('"dateModified":"2026-10-29"','"dateModified":"2026-10-13"')
    .replace('<time datetime="2026-10-29">2026年10月29日</time>','<time datetime="2026-10-13">2026年10月13日</time>');
  assert.ok(legacy.includes(oldRow)); write(article,legacy); write('jikka/articles/faraway-management.html','OTHER'); write(parent,'OTHER GUIDE');
  const run=()=>spawnSync('python',['-X','utf8',tool,'--jikka-parent-tax-only'],{cwd:dir,encoding:'utf8'});
  let r=run(); assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/changed 1 files/);assert.equal(fs.readFileSync(path.join(dir,article),'utf8'),published);
  r=run();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/changed 0 files/);
  assert.equal(fs.readFileSync(path.join(dir,'jikka/articles/faraway-management.html'),'utf8'),'OTHER');assert.equal(fs.readFileSync(path.join(dir,parent),'utf8'),'OTHER GUIDE');
  const edited=legacy.replace(oldRent,'別担当による未確認の編集');write(article,edited);assert.notEqual(run().status,0);assert.equal(fs.readFileSync(path.join(dir,article),'utf8'),edited);
});

test('care comparison has a caption, four column headers and five associated row headers', () => {
  const html = read('jikka/articles/after-care-facility.html');
  const table = html.match(/<table class="care-comparison">([\s\S]*?)<\/table>/)[1];
  assert.equal((table.match(/<tr>/g)||[]).length, 6);
  assert.equal((table.match(/<th scope="col">/g)||[]).length, 4);
  assert.equal((table.match(/<th scope="row">/g)||[]).length, 5);
  assert.equal((table.match(/<td>/g)||[]).length, 15);
  assert.ok(table.includes('<caption>残す・貸す・売るの比較</caption>'));
  assert.ok(!table.includes('<div>') && !table.includes('<span>'));
  assert.ok(html.includes('class="care-comparison-scroll" role="region"'));
  assert.ok(html.includes('tabindex="0"'));
  assert.ok(read('jikka/assets/care-comparison.css').includes('overflow-x:auto'));
});

test('table-only migration preserves each cell, refuses edited content and leaves unrelated files unchanged', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(), 'care-table-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(p,v)=>{const dest=path.join(dir,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,v)};
  const article='jikka/articles/after-care-facility.html';
  const published=read(article);
  const rows=[...published.match(/<tbody>([\s\S]*?)<\/tbody>/)[1].matchAll(/<tr><th scope="row">([\s\S]*?)<\/th><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)];
  const legacyRows=rows.map(([,a,b,c,d])=>`<div><b>${a}</b><span>残す：${b}<br>貸す：${c}<br>売る：${d}</span></div>`).join('');
  const legacy=published.replace(/<div class="care-comparison-scroll"[\s\S]*?<\/table><\/div>/,'<table class="info-table">'+legacyRows+'</table>')
    .replace('<link rel="stylesheet" href="/jikka/assets/care-comparison.css?v=20261029">\n','')
    .replace('"dateModified":"2026-10-29"','"dateModified":"2026-10-28"')
    .replace('<time datetime="2026-10-29">2026年10月29日</time>','<time datetime="2026-10-28">2026年10月28日</time>');
  write(tool,read(tool));write(article,legacy);write('jikka/articles/faraway-management.html','OTHER ARTICLE');write(parent,'OTHER GUIDE');write('blog/new/index.html','LATER BLOG');
  const run=(extra=[])=>spawnSync('python',['-X','utf8',tool,'--jikka-parent-table-only',...extra],{cwd:dir,encoding:'utf8'});
  let r=run();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/changed 1 files/);
  assert.equal(fs.readFileSync(path.join(dir,article),'utf8'),published);
  r=run();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/changed 0 files/);
  for(const [p,v] of [['jikka/articles/faraway-management.html','OTHER ARTICLE'],[parent,'OTHER GUIDE'],['blog/new/index.html','LATER BLOG']])assert.equal(fs.readFileSync(path.join(dir,p),'utf8'),v);
  const edited=legacy.replace('固定資産税・保険・通水','別担当の確認中・保険・通水');write(article,edited);
  assert.notEqual(run().status,0);assert.equal(fs.readFileSync(path.join(dir,article),'utf8'),edited);
});
