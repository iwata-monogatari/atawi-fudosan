(() => {
  const $=id=>document.getElementById(id),form=$('recordForm');
  let current=null,page=1,sequence=0;
  function message(id,text,error=false){$(id).textContent=text;$(id).dataset.error=String(error);}
  function lock(){ $('workspace').hidden=true;$('loginPanel').hidden=false;$('records').replaceChildren();form.reset();current=null; }
  async function api(path,options={}){
    const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json',...options.headers}});
    const data=await response.json();
    if(!response.ok){if(response.status===401)lock();throw new Error(data.error||'処理に失敗しました。');}
    return data;
  }
  function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
  function edit(item){
    current=item?{...item}:{id:crypto.randomUUID()};form.reset();
    if(item)for(const field of form.elements){if(field.name && Object.hasOwn(item,field.name)){if(field.type==='checkbox')field.checked=!!item[field.name];else field.value=item[field.name];}}
    else form.elements.received_date.value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    $('editorTitle').textContent=item?'査定依頼を編集する':'査定依頼を登録する';$('editor').hidden=false;message('saveMessage','');form.elements.received_date.focus();$('editor').scrollIntoView({behavior:'instant',block:'start'});
  }
  async function load(){
    const request=++sequence;message('listMessage','読み込み中…');$('previous').disabled=true;$('next').disabled=true;
    try{
      const q=$('searchForm').elements.q.value.trim();const data=await api('/api/admin/appraisals?'+new URLSearchParams({page,limit:20,q}));
      if(request!==sequence)return;$('records').replaceChildren();
      for(const item of data.items){
        const article=node('article','');article.className='appraisal-admin-record';
        article.append(node('h3',`${item.received_date.replaceAll('-','/')} · ${[item.municipality,item.town].filter(Boolean).join(' ')} · ${item.property_type}`));
        const label=node('p','');for(const value of [item.status,item.published?'公開中':'非公開']){const badge=node('span',value);badge.className='badge';label.append(badge);}article.append(label);
        const dl=node('dl','');for(const [key,title] of [['address','所在地'],['customer_name','依頼者名'],['phone','電話'],['email','メール'],['notes','メモ']]){dl.append(node('dt',title),node('dd',item[key]||'未入力'));}article.append(dl);
        const button=node('button','編集する');button.type='button';button.className='secondary';button.addEventListener('click',()=>edit(item));article.append(button);$('records').append(article);
      }
      message('listMessage',data.total?`${data.total}件・査定依頼日の新しい順`:'登録された査定依頼はありません。「新しく登録する」から追加できます。');
      $('pageLabel').textContent=`${page} / ${Math.max(1,Math.ceil(data.total/20))}ページ`;$('previous').disabled=page===1;$('next').disabled=page*20>=data.total;
    }catch(error){if(request===sequence)message('listMessage',error.message,true);}
  }
  $('loginForm').addEventListener('submit',async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;message('loginMessage','ログインしています…');try{await api('/api/admin/appraisal-session',{method:'POST',body:JSON.stringify({password:$('loginForm').elements.password.value})});$('loginForm').reset();$('loginPanel').hidden=true;$('workspace').hidden=false;await load();}catch(error){message('loginMessage',error.message,true);}finally{button.disabled=false;}});
  $('logout').addEventListener('click',async()=>{try{await api('/api/admin/appraisal-session',{method:'DELETE'});lock();message('loginMessage','ログアウトしました。');}catch(error){message('listMessage',error.message,true);}});
  $('newRecord').addEventListener('click',()=>edit(null));$('cancelEdit').addEventListener('click',()=>{$('editor').hidden=true;});
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!current)return;
    const payload={...Object.fromEntries(new FormData(form)),id:current.id,version:current.version,published:form.elements.published.checked};
    if(!payload.phone.trim()&&!payload.email.trim()){message('saveMessage','電話番号かメールアドレスを入力してください。',true);return;}
    $('saveRecord').disabled=true;message('saveMessage','保存しています…');
    try{const data=await api('/api/admin/appraisals',{method:current.version?'PUT':'POST',body:JSON.stringify(payload)});current=data.item;message('saveMessage','DBに保存しました。'+(data.item.published?'公開一覧にも反映されます。':'この依頼は非公開です。'));page=1;await load();}
    catch(error){message('saveMessage',error.message,true);}finally{$('saveRecord').disabled=false;}
  });
  $('searchForm').addEventListener('submit',event=>{event.preventDefault();page=1;load();});$('reloadRecords').addEventListener('click',load);$('previous').addEventListener('click',()=>{page--;load();});$('next').addEventListener('click',()=>{page++;load();});
  api('/api/admin/appraisal-session').then(data=>{if(data.authenticated){$('loginPanel').hidden=true;$('workspace').hidden=false;load();}else message('loginMessage',data.configured?'管理用パスワードを入力してください。':'管理者ログインの初期設定が必要です。',!data.configured);}).catch(error=>message('loginMessage',error.message,true));
})();
