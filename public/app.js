'use strict';
const screen=document.querySelector('#screen'),notice=document.querySelector('#notice');
let data=null,view='inbox',selected='R02',filter='all',reviewId=null,matchId=null,busy=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reports=()=>data?.reports||[];
const get=id=>reports().find(x=>x.id===id);
const labels=r=>r.status==='pending'?(r.matches.length?['Possible duplicate','review']:['Needs review','review']):r.status==='verified'?['Verified request','verified']:r.status==='question'?['Question','']:['Duplicate','duplicate'];
const badge=r=>{const [text,key]=labels(r);return '<span class="badge '+key+'">'+text+'</span>'};
const time=r=>r.received.includes('T')?new Intl.DateTimeFormat('en-PK',{hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(r.received)):r.received;
const text=(v,fallback='Not set')=>esc(v||fallback);
const head=(title,copy,action='')=>'<div class="intro"><div><h1 tabindex="-1">'+title+'</h1><p>'+copy+'</p></div>'+action+'</div>';
const btn=(label,action,secondary=false)=>'<button class="btn'+(secondary?' secondary':'')+'" data-act="'+action+'">'+label+'</button>';
const note=r=>'<blockquote dir="auto">'+esc(r.note)+'</blockquote>';
function tell(msg='',bad=false){notice.textContent=msg;notice.hidden=!msg;notice.classList.toggle('error',bad)}
function nav(next,{clear=true,focus=true}={}){view=next;if(clear)tell();render();if(focus){screen.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0)}}
function status(){
 document.querySelectorAll('[data-view]').forEach(n=>view===n.dataset.view?n.setAttribute('aria-current','page'):n.removeAttribute('aria-current'));
 const count=document.querySelector('#queue-count');count.textContent=data.counts.matches;count.hidden=!data.counts.matches;
}
function detail(r){
 if(!r)return '<section class="card inner"><p>No report selected.</p></section>';
 const pending=r.status==='pending';
 const layout='<div class="detailhead"><div><small>'+esc(r.id)+' / ORIGINAL REPORT</small><h2>'+text(r.item?'Request for '+r.item:(r.type==='question'?'Distribution question':'Incoming report'))+'</h2></div>'+badge(r)+'</div>'+
 '<div class="source"><span class="token">'+esc(r.source)+'</span>'+(r.village?'<span class="token">'+esc(r.village)+'</span>':'')+'</div>'+
 '<div class="detail-note"><div class="note-label">Original note</div>'+note(r)+'</div>';
 let sub='';
 if(pending){
    sub='<dl class="detail-fields"><div><dt>Suggested type</dt><dd>'+text(r.type)+'</dd></div><div><dt>Quantity</dt><dd>'+text(r.quantity)+'</dd></div><div><dt>Item</dt><dd>'+text(r.item)+'</dd></div><div><dt>Group reference</dt><dd>'+text(r.groupRef)+'</dd></div></dl>';
    if(r.matches.length)sub+='<div class="suggest"><strong>Suggested match: '+esc(r.matches.join(', '))+'</strong><p>Same location, group reference, item and quantity. Confirm only after checking both originals.</p></div>';
    sub+='<div class="controls">'+(r.matches.length?btn('Compare original notes','compare'):r.type==='request'?btn('Verify request','verify'):r.type==='question'?btn('Mark as question','question'):btn('Check details','edit'))+(r.type!=='unknown'||r.matches.length?btn('Edit details','edit',true):'')+'</div>';
 }else if(r.status==='question')sub='<div class="suggest"><strong>Inquiry only</strong><p>Retained in the inbox. This note does not add to demand.</p></div>';
 else if(r.status==='duplicate')sub='<div class="suggest"><strong>Linked to '+esc(r.linked)+'</strong><p>The original note is retained. Its quantity is excluded to prevent double counting.</p></div>';
 else sub='<div class="suggest"><strong>'+esc(r.quantity)+' '+esc(r.item)+' verified</strong><p>This request counts towards demand.</p></div>';
 return '<section class="card inner" id="report-detail" aria-label="Report detail" tabindex="-1">'+layout+sub+'</section>';
}
function renderInbox(){
 const rows=reports().filter(r=>filter==='all'||r.status===filter);
 const current=rows.find(r=>r.id===selected)||rows[0];selected=current?.id||null;
 const filters=[['all','All reports'],['pending','Needs review'],['verified','Verified'],['question','Questions'],['duplicate','Duplicates']];
 screen.innerHTML=head('Operator inbox','Review original reports before they become confirmed relief needs.',btn('+ Add report','add'))+
 '<div class="work"><section class="card"><div class="card-head"><h2>Incoming reports</h2><p>'+reports().length+' reports received · '+data.counts.pending+' awaiting review</p></div>'+
 '<div class="filters" aria-label="Filter reports">'+filters.map(([key,name])=>'<button class="filter" type="button" data-filter="'+key+'" aria-pressed="'+(filter===key)+'">'+name+'</button>').join('')+'</div>'+
 '<div class="table-head"><span>Report</span><span class="col-source">Source</span><span class="time">Received</span><span>Status</span></div>'+
 (rows.map(r=>'<button class="row" type="button" data-report="'+esc(r.id)+'" aria-pressed="'+(r.id===current?.id)+'"><span><strong>'+text(r.status==='question'||r.type==='question'?'Distribution question':r.item?'Request for '+r.item:'Incoming report')+'</strong><small>'+esc(r.id)+' · '+text(r.village,'Location not set')+(r.groupRef?' · Group '+esc(r.groupRef):'')+'</small></span><span class="src">'+esc(r.source)+'</span><span class="time">'+esc(time(r))+'</span>'+badge(r)+'</button>').join('')||'<p class="empty">No reports match this filter.</p>')+
 '<div class="table-footer">Showing '+rows.length+' of '+reports().length+' reports</div></section>'+detail(current)+'</div>';
}
function renderReview(){
 const open=reports().filter(r=>r.matches.length);const an=open.find(r=>r.id===reviewId)||open[0];
 if(!an){screen.innerHTML=head('Duplicate review','Compare original reports before deciding what counts.',btn('Back to inbox','inbox',true))+'<div class="section-empty">No possible duplicates awaiting review.</div>';return}
 reviewId=an.id;
 const ab=an.matches.includes(matchId)?get(matchId):get(an.matches[0]);matchId=ab.id;
 const choices=open.length>1?'<label for="review-pick">Pending report</label><select id="review-pick">'+open.map(n=>'<option value="'+esc(n.id)+'"'+(n.id===an.id?' selected':'')+'>'+esc(n.id)+' · '+esc(n.source)+'</option>').join('')+'</select>':'';
 const matches=an.matches.length>1?'<label for="match-pick">Compare against</label><select id="match-pick">'+an.matches.map(i=>'<option value="'+esc(i)+'"'+(i===ab.id?' selected':'')+'>'+esc(i)+'</option>').join('')+'</select>':'';
 const card=(r,title)=>'<article class="card inner review-note"><small>'+esc(r.id)+' / '+esc(r.source)+' · '+esc(time(r))+'</small><h2>'+title+'</h2>'+note(r)+'</article>';
 screen.innerHTML=head('Duplicate review','Check the original notes side by side before deciding what counts.',btn('Back to inbox','inbox',true))+
 '<div class="decision"><strong>Possible duplicate</strong><p>Both reports refer to Group '+esc(an.groupRef)+' in '+esc(an.village)+' and ask for '+esc(an.quantity)+' '+esc(an.item)+'.</p>'+choices+matches+'</div>'+
 '<div class="review-grid">'+card(ab,'Verified original')+card(an,'Report under review')+'</div>'+
 '<div class="card inner"><h2>Decide how these reports count</h2><p>Either decision keeps both original notes. A duplicate is linked and excluded from the total.</p><div class="controls">'+btn('Confirm duplicate','merge')+btn('Keep separate','separate',true)+'</div></div>';
}
function renderSummary(){
 const t=data.totals,c=data.counts;
 const stats=t.length?t.map(x=>'<div class="metric-item"><b class="metric-score">'+x.quantity.toLocaleString('en-PK')+'</b><span class="metric-unit">'+esc(x.item)+'</span><span class="metric-count">'+x.count+' verified '+(x.count===1?'request':'requests')+'</span></div>').join(''):'<p>Nothing verified yet.</p>';
 const breakdown=data.verified.map(r=>'<div class="summaryrow"><span><strong>'+esc(r.village)+'</strong><small>'+esc(r.id)+(r.groupRef?' · Group '+esc(r.groupRef):'')+'</small></span><strong>'+esc(r.quantity)+' '+esc(r.item)+'</strong></div>').join('')||'<p class="empty">No verified requests.</p>';
 screen.innerHTML=head('Demand summary','Only verified requests count. Original reports stay in the inbox.',btn('Back to inbox','inbox',true))+
 '<div class="summary"><section class="metric" aria-label="Confirmed demand"><div class="overline">Confirmed demand</div><div class="metric-list">'+stats+'</div></section><section class="card"><div class="card-head"><h2>Verified requests</h2><p>Separate requests keep separate entries, even in the same village.</p></div>'+breakdown+'</section></div>'+
 '<section class="card inner audit"><h2>Kept in the inbox, excluded from demand</h2><p>'+c.duplicates+' '+(c.duplicates===1?'duplicate':'duplicates')+' · '+c.questions+' '+(c.questions===1?'question':'questions')+' · '+c.pending+' awaiting review</p>'+(c.matches?'<div class="controls">'+btn('Review remaining matches','review',true)+'</div>':'')+'</section>';
}
function render(){if(!data)return;status();if(view==='inbox')renderInbox();else if(view==='review')renderReview();else renderSummary()}
async function req(url,payload){
 const result=await fetch(url,payload===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
 const out=await result.json();
 if(!result.ok)throw Error(out.error||'Could not complete that action.');
 return out;
}
async function write(path,payload,done,dialog){
 if(busy)return;
 busy=true;
 const scope=dialog||screen;const buttons=[...scope.querySelectorAll('button:not([disabled])')];buttons.forEach(n=>n.disabled=true);
 const error=dialog?.querySelector('.dialog-error');if(error)error.remove();
 try{data=await req(path,payload);dialog?.close();done(data);}
 catch(e){
  if(dialog){const p=document.createElement('p');p.className='notice error dialog-error';p.setAttribute('role','alert');p.textContent=e.message;dialog.querySelector('.controls').before(p);}
  else tell(e.message,true);
 }finally{busy=false;buttons.forEach(n=>n.disabled=false);}
}
function decide(action,keepSeparate=false){
 const id=view==='review'?reviewId:selected;if(!id)return;
 const target=matchId;
 const msg=action==='duplicate'?'Duplicate confirmed. Both original notes were retained.':action==='question'?'Marked as a question. This note does not count towards demand.':keepSeparate?'Kept as a separate verified request.':'Request verified and added to confirmed demand.';
 return write('/api/reports/'+id+'/decision',{action,target,keepSeparate},()=>{tell(msg);if(action==='question')nav('inbox',{clear:false});else nav('summary',{clear:false});});
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||busy||!data)return;
 if(b.dataset.view){nav(b.dataset.view);return}
 if(b.dataset.filter){filter=b.dataset.filter;render();screen.querySelector('[data-filter="'+filter+'"]')?.focus();return}
 if(b.dataset.report){selected=b.dataset.report;render();if(window.matchMedia('(max-width: 1000px)').matches)screen.querySelector('#report-detail')?.focus();else screen.querySelector('[data-report="'+selected+'"]')?.focus({preventScroll:true});return}
 if(b.dataset.close){document.getElementById(b.dataset.close).close();return}
 if(b.id==='reset'){document.querySelector('#reset-dialog').showModal();return}
 const action=b.dataset.act;
 if(action==='inbox'||action==='review'){nav(action);return}
 if(action==='add'){const d=document.querySelector('#intake');d.querySelector('.dialog-error')?.remove();document.querySelector('#add-form').reset();d.showModal();return}
 if(action==='edit'){
  const r=get(selected);if(!r)return;
  const d=document.querySelector('#edit');d.querySelector('.dialog-error')?.remove();
  for(const n of ['type','village','groupRef','item','quantity'])document.getElementById(n).value=r[n]??'';
  d.showModal();return;
 }
 if(action==='compare'){reviewId=selected;matchId=null;nav('review');return}
 if(action==='verify'||action==='question')decide(action);
 if(action==='merge')decide('duplicate');
 if(action==='separate')decide('verify',true);
});
document.addEventListener('change',e=>{
 if(e.target.id==='review-pick'){reviewId=e.target.value;matchId=null;render();screen.querySelector('#review-pick')?.focus()}
 if(e.target.id==='match-pick'){matchId=e.target.value;render();screen.querySelector('#match-pick')?.focus()}
});
document.querySelector('#add-form').addEventListener('submit',e=>{
 e.preventDefault();write('/api/reports',Object.fromEntries(new FormData(e.target)),out=>{selected=out.selected;filter='all';tell('Original note and source saved. Review the suggested fields before verifying.');nav('inbox',{clear:false});},e.target.closest('dialog'));
});
document.querySelector('#edit-form').addEventListener('submit',e=>{
 e.preventDefault();write('/api/reports/'+selected+'/details',Object.fromEntries(new FormData(e.target)),()=>{tell('Details updated. The original note is unchanged.');render();},e.target.closest('dialog'));
});
document.querySelector('#reset-form').addEventListener('submit',e=>{
 e.preventDefault();write('/api/reset',{confirm:true},()=>{selected='R02';filter='all';reviewId=null;matchId=null;tell('The original demo samples were restored.');nav('inbox',{clear:false});},e.target.closest('dialog'));
});
req('/api/state').then(d=>{data=d;render()}).catch(e=>{screen.textContent='The local server did not return the dashboard. Restart it and refresh this page.';tell(e.message,true)});
