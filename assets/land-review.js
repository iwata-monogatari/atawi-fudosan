(() => {
  const parentTab = window.opener;
  if (!parentTab || location.hash !== '#apply' ||
      new URLSearchParams(location.search).get('utm_content') !== 'land-review') return;
  const origin = 'https://chika.atawi.link';
  const city = document.getElementById('city');
  const town = document.getElementById('town');
  const memo = document.getElementById('consultationMessage');
  if (!city || !town || !memo) return;
  function receive(event) {
    const data = event.data;
    if (event.origin !== origin || event.source !== parentTab || data?.type !== 'land-review-v1') return;
    if (![data.city,data.town,data.memo].every(x => typeof x === 'string' && x.trim()) ||
        data.memo.length > 500 || data.town.length > 80 ||
        !Array.from(city.options).some(o => o.value === data.city)) return;
    window.removeEventListener('message',receive);
    const occupied = [city,town,memo].some(el=>el.value.trim());
    const notice = document.createElement('p');
    notice.setAttribute('role','status');
    notice.className='form-intro';
    notice.style.cssText = 'padding:14px;border-left:4px solid #146860;background:#edf7f5;color:#10384b';
    notice.textContent=occupied ? '入力済みのため上書きしていません。地価ページの相談メモをコピーしてご利用ください。' :
      'ATAWI 地価から市町名・町名・相談メモを引き継ぎました。内容を確認・編集してから、番地と連絡先をご入力ください。まだ申込みは完了していません。';
    if (!occupied) {
      city.value=data.city;
      town.value=data.town;
      memo.value=data.memo;
    }
    city.parentElement.before(notice);
    notice.style.scrollMarginTop='90px';
    const showNotice=()=>notice.scrollIntoView({block:'start',behavior:'instant'});
    if (document.readyState==='complete') showNotice();
    else window.addEventListener('load',showNotice,{once:true});
    parentTab.postMessage({type:'land-received-v1',ok:!occupied},origin);
    window.opener=null;
  }
  window.addEventListener('message',receive);
  parentTab.postMessage({type:'land-ready-v1'},origin);
  setTimeout(()=>window.removeEventListener('message',receive),30000);
})();
