const tokenInput = document.querySelector('#token');
const main = document.querySelector('main');
main.insertAdjacentHTML('beforeend',`
  <section class="panel" id="community-admin">
    <h2>مجتمع 404</h2>
    <p>أدخل كلمة مرور المالك أعلاه لإصدار الأرقام ومراجعة المشاركات.</p>
    <div class="bar"><label>عدد الأرقام <input id="serial-count" type="number" min="1" max="100" value="10"></label>
      <button id="issue-serials" type="button">إصدار أرقام تسلسلية</button></div>
    <textarea id="issued-serials" readonly hidden aria-label="الأرقام الصادرة"></textarea>
    <button id="save-serials" type="button" hidden>حفظ الأرقام CSV</button>
    <hr><button id="load-entries" type="button">عرض المشاركات</button>
    <p id="community-status" role="status"></p><div id="community-entries"></div>
    <button id="more-entries" type="button" hidden>عرض المزيد</button>
  </section>`);
const el = id => document.getElementById(id);
const message = el('community-status');
const entries = el('community-entries');
const urls = new Set();
let next = null;
const headers = () => ({Authorization:'Bearer '+tokenInput.value.trim()});
async function request(path,body) {
  const response = await fetch(path,{method:body?'POST':'GET',headers:{...headers(),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw Error(response.status===401?'كلمة مرور المالك غير صحيحة.':data.error||'تعذّر تنفيذ الطلب.');
  return data;
}
el('issue-serials').addEventListener('click',async()=>{
  const button=el('issue-serials'); button.disabled=true;
  try {
    const {serials}=await request('/api/admin/community',{action:'issue',count:Number(el('serial-count').value)});
    el('issued-serials').value=serials.join('\n'); el('issued-serials').hidden=false; el('save-serials').hidden=false;
    message.textContent='احفظ الأرقام الآن واطبع كل رقم على نسخة واحدة.';
  } catch(e){message.textContent=e.message;} finally{button.disabled=false;}
});
el('save-serials').addEventListener('click',()=>{
  const lines=el('issued-serials').value.trim().split('\n').filter(Boolean);
  const url=URL.createObjectURL(new Blob(['serial\n'+lines.join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='nafs404-serials.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function clearEntries(){for(const url of urls)URL.revokeObjectURL(url);urls.clear();entries.replaceChildren();}
function renderEntry(entry) {
  const card=document.createElement('article');card.className='order';
  const title=document.createElement('h3');title.textContent=entry.name+' · '+entry.serial;card.append(title);
  const info=document.createElement('p');info.textContent=entry.contact+' · '+({pending:'قيد المراجعة',accepted:'مقبولة',rejected:'مرفوضة'}[entry.status]||entry.status);card.append(info);
  const actions=document.createElement('div');actions.className='actions';card.append(actions);
  for(const [kind,label] of [['photo','عرض الصورة'],['signature','عرض التوقيع']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;actions.append(button);
    button.addEventListener('click',async()=>{
      button.disabled=true;
      try {
        const response=await fetch('/api/admin/community-file?id='+encodeURIComponent(entry.id)+'&kind='+kind,{headers:headers()});
        if(!response.ok)throw Error('تعذّر فتح الملف.');
        const url=URL.createObjectURL(await response.blob());urls.add(url);
        const img=document.createElement('img');img.src=url;img.alt=label;img.className='entry-image';card.append(img);
        button.remove();
      } catch(e){message.textContent=e.message;button.disabled=false;}
    });
  }
  if(entry.status==='pending')for(const [status,label] of [['accepted','قبول المشاركة'],['rejected','رفض المشاركة']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;actions.append(button);
    button.addEventListener('click',async()=>{
      button.disabled=true;
      try {await request('/api/admin/community',{action:'review',id:entry.id,status});await loadEntries(false);}
      catch(e){message.textContent=e.message;button.disabled=false;}
    });
  }
  entries.append(card);
}
async function loadEntries(append) {
  const data=await request('/api/admin/community?offset='+(append&&next!==null?next:0));
  if(!append)clearEntries();
  data.entries.forEach(renderEntry);next=data.next;el('more-entries').hidden=next===null;
  message.textContent=entries.children.length?'تم تحميل المشاركات.':'لا توجد مشاركات حتى الآن.';
}
el('load-entries').addEventListener('click',()=>loadEntries(false).catch(e=>message.textContent=e.message));
el('more-entries').addEventListener('click',()=>loadEntries(true).catch(e=>message.textContent=e.message));
