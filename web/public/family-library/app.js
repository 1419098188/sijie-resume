'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=null,limit=12,browseAll=false,idle=null,viewSequence=0,pageSequence=0,activeReport=null;
function touch(){clearTimeout(idle);if(data)idle=setTimeout(lock,15*60*1000);}
function closeViewer(){viewSequence++;pageSequence++;activeReport=null;if($('#viewer').open)$('#viewer').close();$('#previewImage').removeAttribute('src');$('#original').removeAttribute('href');$('#download').removeAttribute('href');$('.image-wrap').classList.remove('zoom');}
function lock(){data=null;clearTimeout(idle);closeViewer();FamilyVault.lock();$('#library').hidden=true;$('#login').hidden=false;for(const id of ['cards','alerts','resources','examples'])$('#'+id).replaceChildren();$('#query').value='';$('#passphrase').value='';$('#category').innerHTML='<option value="">全部类型</option>';$('#stamp').textContent='';$('#understood').textContent='';$('#status').textContent='';}
$('#showPassword').onclick=()=>{const p=$('#passphrase');p.type=p.type==='password'?'text':'password';$('#showPassword').textContent=p.type==='password'?'显示':'隐藏';};
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginButton').disabled=true;$('#loginError').textContent='正在解锁，请稍候…';
 try{data=await FamilyVault.unlock($('#passphrase').value);$('#passphrase').value='';$('#login').hidden=true;$('#library').hidden=false;$('#loginError').textContent='';$('#stamp').textContent=`已收录 ${data.documents.length} 份相关材料 · 资料整理至 ${data.as_of}`;
  $('#category').innerHTML='<option value="">全部类型</option>'+[...new Set(data.documents.map(d=>d.category))].sort().map(c=>'<option>'+esc(c)+'</option>').join('');
  for(const q of data.examples){const b=document.createElement('button');b.type='button';b.textContent=q;b.onclick=()=>{$('#query').value=q;$('#category').value='';limit=12;browseAll=false;search();};$('#examples').append(b);}
  for(const r of data.resources.slice(0,2)){const b=document.createElement('button');b.className='quiet';b.textContent=r.title;b.onclick=()=>download(r.id,b);$('#resources').append(b);}
  limit=12;browseAll=false;search();touch();
 }catch(err){lock();$('#loginError').textContent=err.message;}finally{$('#loginButton').disabled=false;}};
$('#logout').onclick=lock;
async function download(id,button){const epoch=FamilyVault.generation;button.disabled=true;const before=button.textContent;button.textContent='准备原件…';try{const f=await FamilyVault.file(id);if(epoch!==FamilyVault.generation)return;const a=document.createElement('a');a.href=f.url;a.download=f.name;document.body.append(a);a.click();a.remove();}catch(err){$('#status').textContent=err.message;}finally{button.disabled=false;button.textContent=before;}}
function search(){if(!data)return;const q=$('#query').value.trim();const r=RecordSearch.search(q,data,{limit,category:$('#category').value,sort:$('#sort').value,includeOther:false,includeDuplicates:$('#duplicates').checked,browseAll,today:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})});touch();
 $('#resultTitle').textContent=q?'找到的材料':browseAll?'全部材料':'常用材料';$('#count').textContent=r.total+' 份';$('#status').textContent='';$('#alerts').innerHTML=r.notes.map(n=>'<p class="alert">'+esc(n)+'</p>').join('');$('#understood').textContent=[...r.understood.concepts,...r.understood.corrections.map(c=>'近似药名：'+c.from+' → '+c.to)].join(' · ');
 const resources=r.resources.map(d=>'<article class="card"><div class="meta">整理文件</div><h3>'+esc(d.title)+'</h3><p class="snippet">'+esc(d.kind)+'</p><div class="actions"><button data-download="'+d.id+'">下载整理文件</button></div></article>');
 const cards=r.results.map(d=>'<article class="card"><div class="meta"><span class="id">'+esc(d.id)+'</span><span>'+esc(d.date)+'</span></div><h3>'+esc(d.title)+'</h3><div class="badges"><span class="badge">'+esc(d.category)+'</span><span class="badge '+(d.direct?'':'warn')+'">'+(d.direct?'原始材料':'核对来源性质')+'</span>'+(d.page_count?'<span class="badge">'+d.page_count+' 页</span>':'')+'</div>'+d.snippets.map(s=>s.type.startsWith('OCR')?'<details><summary>查看识别文字（可能有错字）</summary><p class="snippet">'+esc(s.text)+'</p></details>':'<p class="snippet"><span class="small muted">'+esc(s.type)+'：</span><br>'+esc(s.text)+'</p>').join('')+(d.reasons.length?'<p class="reason">'+d.reasons.map(esc).join('；')+'</p>':'')+'<p class="verification">'+esc(d.verification)+'</p>'+pageMatches(d)+'<div class="actions"><button data-view="'+d.id+'">'+(d.page_count?'逐页查看':'查看报告')+'</button><button class="quiet" data-download="'+d.id+'">下载原件</button></div></article>');
 $('#cards').innerHTML=[...resources,...cards].join('')||'<div class="empty"><strong>目前收录的资料里没找到。</strong><p>试试只写日期、药名或检查类型；若有缺件说明，请以说明为准。</p></div>';
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(r.results.find(d=>d.id===b.dataset.view),Number(b.dataset.page)||1));document.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>download(b.dataset.download,b));$('#more').hidden=r.results.length>=r.total;
}
function pageMatches(report){
 const pages=report.matched_pages||[];
 if(!pages.length)return '';
 const buttons=pages.slice(0,8).map(page=>`<button type="button" data-view="${report.id}" data-page="${page}">第 ${page} 页</button>`).join('');
 return '<div class="page-matches"><span>报告文字匹配页</span>'+buttons+(pages.length>8?`<span>共 ${pages.length} 页匹配</span>`:'')+'</div>';
}
async function showPage(page){
 const report=activeReport;
 if(!report||page<1||page>report.page_count)return;
 const request=++pageSequence,epoch=FamilyVault.generation;
 const select=$('#pageSelect');
 select.value=String(page);$('#previousPage').disabled=page===1;$('#nextPage').disabled=page===report.page_count;
 $('#imageError').hidden=true;$('#retryPage').hidden=true;$('#previewImage').removeAttribute('src');$('#previewImage').alt='报告第 '+page+' 页';
 $('.image-wrap').classList.remove('zoom');$('.image-wrap').scrollLeft=0;$('#viewer').scrollTop=0;
 $('#viewerTip').textContent='正在加载第 '+page+' 页…';
 try{
  const file=await FamilyVault.file(report.id,page);
  if(request!==pageSequence||epoch!==FamilyVault.generation)return;
  $('#previewImage').src=file.url;
  $('#viewerTip').textContent='点击图片可放大。';
 }catch(err){
  if(request!==pageSequence||epoch!==FamilyVault.generation)return;
  $('#viewerTip').textContent='第 '+page+' 页加载失败。';
  $('#imageError').textContent=err.message;$('#imageError').hidden=false;$('#retryPage').hidden=false;
 }
}
async function view(d,page){const epoch=FamilyVault.generation,viewId=++viewSequence;activeReport=d;$('#viewerTitle').textContent=d.id+' · '+d.title;$('#imageError').hidden=true;$('#retryPage').hidden=true;$('#viewer').showModal();$('#viewerTip').textContent='正在准备报告…';
 const paged=Boolean(d.page_count);
 $('#pageControls').hidden=!paged;$('#original').hidden=paged;$('#download').hidden=paged;$('#downloadPdf').hidden=!paged;
 if(paged){
  $('#pageSelect').replaceChildren(...Array.from({length:d.page_count},(_,index)=>new Option(`第 ${index+1} 页 / 共 ${d.page_count} 页`,index+1)));
  await showPage(page);
  return;
 }
 $('#previewImage').alt='原始报告页面';
 try{const f=await FamilyVault.file(d.id,'preview');if(epoch!==FamilyVault.generation||viewId!==viewSequence||!$('#viewer').open)return;$('#previewImage').src=f.url;$('#viewerTip').textContent='点击图片可放大。微信如不能打开PDF，可直接查看此页图片。';
  const original=await FamilyVault.file(d.id);if(epoch!==FamilyVault.generation||viewId!==viewSequence||!$('#viewer').open)return;$('#original').href=original.url;$('#download').href=original.url;$('#download').download=original.name;
 }catch(err){if(epoch===FamilyVault.generation&&viewId===viewSequence){$('#imageError').textContent=err.message;$('#imageError').hidden=false;}}
}
$('#pageSelect').onchange=()=>showPage(Number($('#pageSelect').value));
$('#previousPage').onclick=()=>showPage(Number($('#pageSelect').value)-1);
$('#nextPage').onclick=()=>showPage(Number($('#pageSelect').value)+1);
$('#retryPage').onclick=()=>showPage(Number($('#pageSelect').value));
$('#downloadPdf').onclick=()=>download(activeReport.id,$('#downloadPdf'));
$('#previewImage').onclick=()=>$('.image-wrap').classList.toggle('zoom');$('#previewImage').onerror=()=>{$('#imageError').textContent='图片暂时打不开，请稍后重试。';$('#imageError').hidden=false;};$('#closeViewer').onclick=closeViewer;$('#viewer').addEventListener('cancel',closeViewer);
$('#searchForm').onsubmit=e=>{e.preventDefault();limit=12;browseAll=false;search();};for(const id of ['category','sort','duplicates'])$('#'+id).onchange=()=>{limit=12;search();};$('#browse').onclick=()=>{$('#query').value='';browseAll=true;limit=24;search();};$('#more').onclick=()=>{limit+=12;search();};for(const event of ['pointerdown','keydown','scroll'])document.addEventListener(event,touch,{passive:true});window.addEventListener('pagehide',lock);window.addEventListener('pageshow',()=>{if(!data)lock();});
lock();
