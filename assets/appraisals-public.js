(() => {
  const root=document.querySelector('[data-appraisal-list]');
  if(!root) return;
  const body=root.querySelector('tbody'),message=root.querySelector('[role=status]');
  const limit=Number(root.dataset.limit)||20,city=root.querySelector('select');
  const previous=root.querySelector('[data-previous]'),next=root.querySelector('[data-next]'),pageText=root.querySelector('[data-page]');
  let page=1,sequence=0;
  async function load() {
    const current=++sequence;
    body.replaceChildren();message.textContent='読み込み中…';message.dataset.error='false';
    if(previous) previous.disabled=true;if(next) next.disabled=true;
    try {
      const query=new URLSearchParams({page,limit});if(city?.value) query.set('city',city.value);
      const response=await fetch('/api/appraisals?'+query,{credentials:'omit',cache:'no-store'});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||'一覧を取得できませんでした。');
      if(current!==sequence) return;
      for(const item of data.items) {
        const row=document.createElement('tr');
        for(const value of [item.received_date.replaceAll('-','/'),[item.municipality,item.town].filter(Boolean).join(' ')]) {
          const cell=document.createElement('td');cell.textContent=value;row.append(cell);
        }
        body.append(row);
      }
      message.textContent=data.total?`公開中 ${data.total}件${limit===5?'・最新'+data.items.length+'件を表示':''}`:'現在、公開中の査定依頼はありません。';
      if(pageText) pageText.textContent=`${page} / ${Math.max(1,Math.ceil(data.total/limit))}ページ`;
      if(previous) previous.disabled=page===1;if(next) next.disabled=page*limit>=data.total;
    } catch(error) {if(current===sequence){message.textContent=error.message;message.dataset.error='true';}}
  }
  city?.addEventListener('change',()=>{page=1;load();});
  previous?.addEventListener('click',()=>{page--;load();});next?.addEventListener('click',()=>{page++;load();});
  root.querySelector('[data-reload]')?.addEventListener('click',load);
  load();
})();
