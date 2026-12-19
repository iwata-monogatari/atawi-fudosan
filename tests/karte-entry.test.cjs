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
