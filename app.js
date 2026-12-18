
/* ---------- constants ---------- */
const DEF_CATS={
  fire:{n:'消防',ic:'🧯',c:'#ff5a45',o:1},
  lean:{n:'精實',ic:'⚙️',c:'#ffc83d',o:2},
  hr:{n:'HR',ic:'👥',c:'#b98cff',o:3},
  plant:{n:'工廠',ic:'🏭',c:'#45b4ff',o:4}
};
const PALETTE=['#ff5a45','#ff8a3d','#ffc83d','#c6e84a','#3bd67a','#2fd3c4','#45b4ff','#5b7bff','#b98cff','#ff6bb5','#e8b64a','#9aa3ad'];
const ICONS=['🧯','⚙️','👥','🏭','🦺','🧵','👟','🧪','⚡','🚑','🔧','📦','🏷️','📋','🎓','🤖','♻️','🔥','🛡️','🧹'];
let CATS={...DEF_CATS},CK=Object.keys(CATS),catsFromDb=false;
const catOf=k=>CATS[k]||{n:'未分類',ic:'📁',c:'#9aa3ad'};
function rebuildCats(m){
  if(m&&m.size){CATS={};[...m.values()].sort((a,b)=>(a.o||0)-(b.o||0)).forEach(x=>CATS[x.id]=x);catsFromDb=true}else{CATS={...DEF_CATS};catsFromDb=false}
  CK=Object.keys(CATS);
}
const S={cats:new Map(),sessions:new Map(),emps:new Map(),att:new Map(),cat:'all',sel:null,tab:'info',drawer:null,loaded:false,ro:false,ph:{},demoSig:new Map(),demoPh:new Map()};
/* ---------- data layer: Apps Script backend or demo ---------- */
const API='https://script.google.com/macros/s/AKfycbzQgOxg9KGwWJx7wuXi9rkKDvcpVmObhho7pXzJynk8mhjkp2hjtqSADoxzG6fNy7EFqQ/exec';
const PAGE=document.body.dataset.page||'home';
let KEY='';try{KEY=localStorage.getItem('ftl_key')||''}catch(_){}
const D={
  mode:KEY?'cloud':'demo',busy:0,
  async call(action,p){
    this.busy++;setStatus('儲存中…','');
    try{
      const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({key:KEY,action,...(p||{})})});
      const j=await r.json();
      if(!j.ok){if(j.error==='key'){this.disconnect(true)}throw new Error(j.error||'error')}
      if(j.state)applyState(j.state);
      return j;
    }finally{this.busy--;if(!this.busy)setStatus(this.mode==='cloud'?'● 已連線 '+hm(new Date().toISOString()):'試用模式・點此連線',this.mode==='demo'?'demo':'ok')}
  },
  async load(){if(this.mode==='cloud')return this.call('load')},
  async put(col,id,data){if(this.mode==='cloud')return this.call('put',{col,id,data});local(col).set(id,{id,key:id,...data});afterLocal()},
  async upd(col,id,patch){const cur=local(col).get(id)||{};const data={...cur,...patch};delete data.pc;return this.put(col,id,data)},
  async del(col,id){if(this.mode==='cloud')return this.call('del',{col,id});
    if(col==='sessions'){[...S.att.values()].filter(a=>a.sid===id).forEach(a=>S.att.delete(a.id));[...S.demoPh].forEach(([k,p])=>{if(p.sid===id)S.demoPh.delete(k)})}
    local(col).delete(id);afterLocal()},
  async bulk(col,rows){if(this.mode==='cloud')return this.call('bulk',{col,rows});rows.forEach(r=>local(col).set(r.id,r));afterLocal()},
  async putSig(id,sig){if(this.mode==='cloud')return this.call('put',{col:'sigs',id,data:{sig}});S.demoSig.set(id,sig)},
  async sig(id){if(this.mode==='cloud')return (await this.call('sig',{id})).sig;return S.demoSig.get(id)||''},
  async photos(sid){if(this.mode==='cloud')return (await this.call('photos',{sid})).photos;return [...S.demoPh].filter(([k,p])=>p.sid===sid).map(([k,p])=>({id:k,thumb:p.thumb,at:p.at}))},
  async photo(id){if(this.mode==='cloud')return (await this.call('photo',{id})).data;return (S.demoPh.get(id)||{}).full},
  async upload(sid,full,thumb){delete S.ph[sid];if(this.mode==='cloud')return this.call('upload',{sid,full,thumb});S.demoPh.set('p_'+rid(),{sid,full,thumb,at:new Date().toISOString()});afterLocal()},
  async delPhoto(id){S.ph={};if(this.mode==='cloud')return this.call('delPhoto',{id});S.demoPh.delete(id);afterLocal()},
  async connect(k){const old=KEY;KEY=k.trim();try{const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({key:KEY,action:'load'})});const j=await r.json();
      if(!j.ok){KEY=old;return false}try{localStorage.setItem('ftl_key',KEY)}catch(_){}this.mode='cloud';clearLocal();applyState(j.state);setStatus('● 已連線','ok');return true}catch(e){KEY=old;throw e}},
  disconnect(bad){KEY='';try{localStorage.removeItem('ftl_key');localStorage.removeItem('ftl_cache')}catch(_){}this.mode='demo';clearLocal();seedDemo();rerender();setStatus('試用模式・點此連線','demo');if(bad)toast('存取碼不正確或已更換，請重新輸入')}
};
function local(col){return{cats:S.cats,sessions:S.sessions,emps:S.emps,attend:S.att}[col]}
function afterLocal(){rebuildCats(S.cats);S.sessions.forEach(s=>{s.pc=[...S.demoPh.values()].filter(p=>p.sid===s.id).length});rerender()}
function clearLocal(){S.cats.clear();S.sessions.clear();S.emps.clear();S.att.clear();S.demoSig.clear();S.demoPh.clear();S.ph={}}
function applyState(st){
  clearLocal();
  (st.cats||[]).forEach(c=>S.cats.set(c.id,{id:c.id,n:String(c.n||'').slice(0,12),ic:String(c.ic||'📁').slice(0,8),c:/^#[0-9a-f]{6}$/i.test(c.c||'')?c.c:'#9aa3ad',o:Number(c.o)||0}));
  (st.sessions||[]).forEach(s=>S.sessions.set(s.id,{...s,roster:Array.isArray(s.roster)?s.roster:[],pc:Number(s.pc)||0}));
  (st.emps||[]).forEach(e=>S.emps.set(e.id,{id:e.id,no:String(e.no||''),name:String(e.name||''),dept:String(e.dept||'')}));
  (st.attend||[]).forEach(a=>S.att.set(a.id,{...a,key:a.id}));
  rebuildCats(S.cats);S.loaded=true;
  try{localStorage.setItem('ftl_cache',JSON.stringify(st))}catch(_){}
  rerender();
}
function seedDemo(){
  const t=new Date(),d=n=>{const x=new Date(t);x.setDate(x.getDate()+n);return x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate())};
  const E=[['A001','王小明','針車課'],['A002','陳美玲','針車課'],['A003','林志豪','成型課'],['A004','黃怡君','成型課'],['A005','阮氏蘭','裁斷課'],['A006','張家豪','裁斷課'],['A007','李淑芬','品保課'],['A008','吳建宏','倉管課']];
  E.forEach(([no,name,dept])=>S.emps.set('e_'+no,{id:'e_'+no,no,name,dept}));
  const all=E.map(e=>'e_'+e[0]);
  [['s_d1','fire','滅火器操作與疏散演練',d(0),'13:30','15:00','林組長','二廠空地',all],
   ['s_d2','lean','5S 與標準作業',d(-6),'09:00','11:00','IE 課 陳工程師','會議室',all.slice(0,6)],
   ['s_d3','hr','新人到職訓練',d(-12),'08:30','12:00','HR 王專員','教育訓練室',['e_A005','e_A006','e_A008']],
   ['s_d4','plant','針車機安全操作',d(3),'14:00','15:30','針車課 黃課長','一廠針車線',['e_A001','e_A002']]
  ].forEach(([id,cat,title,date,start,end,trainer,place,roster])=>S.sessions.set(id,{id,cat,title,date,start,end,trainer,place,note:'',roster,pc:0}));
  const sign=(sid,eid,h)=>{const e=S.emps.get(eid);const k=sid+'__'+eid;S.att.set(k,{id:k,key:k,sid,empId:eid,name:e.name,no:e.no,dept:e.dept,time:new Date(t.getTime()-h*3600e3).toISOString()})};
  ['e_A001','e_A002','e_A003','e_A005','e_A007'].forEach((e,i)=>sign('s_d1',e,0.1*i));
  all.slice(0,5).forEach(e=>sign('s_d2',e,144));
  ['e_A005','e_A006','e_A008'].forEach(e=>sign('s_d3',e,288));
  rebuildCats(S.cats);S.loaded=true;
}
/* ---------- utils ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const hm=iso=>{const d=new Date(iso);return pad(d.getHours())+':'+pad(d.getMinutes())};
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2400)}
function hours(s){if(!s.start||!s.end)return 0;const[a,b]=s.start.split(':').map(Number),[c,d]=s.end.split(':').map(Number);return Math.max(0,((c*60+d)-(a*60+b))/60)}
function attOf(sid){const r=[];S.att.forEach(a=>{if(a.sid===sid)r.push(a)});return r}
function stateOf(s){const t=today();if(s.date>t)return['未開始','#9a958a'];if(s.date<t)return['已結束','#7be39b'];return['今天','#ffd77a']}
function sortedSessions(){return[...S.sessions.values()].sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start))}
function setStatus(t,cls){const e=$('st1');if(e){e.textContent=t;e.className='status '+(cls||'')}}
function fail(e){console.error(e);const m=String(e&&e.message||'');if(/key/.test(m))return;toast(/Failed to fetch|NetworkError/.test(m)?'連不到雲端，請檢查網路後再試':'儲存失敗：'+m.slice(0,40))}
/* ---------- routing ---------- */
function go(v,opts){
  if(v==='home'){location.href='./';return}
  if(PAGE==='track'){location.hash=opts||'';route();return}
  location.href='track.html'+(opts?'#'+opts:'');
}
function route(){
  if(PAGE==='track'){const p=new URLSearchParams(location.hash.slice(1));if(p.get('cat'))S.cat=p.get('cat');if(p.get('s')&&S.sessions.has(p.get('s'))){S.sel=p.get('s');$('work').classList.add('sel')}renderTrack()}
  else renderHome();
}
/* ---------- stats ---------- */
function stats(list){
  let need=0,got=0,ph=0;
  list.forEach(s=>{const r=(s.roster||[]).length;const a=attOf(s.id).length;need+=r;got+=a;ph+=a*hours(s)});
  return{need,got,ph,pct:need?Math.round(got/need*100):0};
}

/* ---------- HOME ---------- */
function renderHome(){
  const all=sortedSessions();const m=today().slice(0,7);
  const st=stats(all);
  $('k1').textContent=all.filter(s=>(s.date||'').startsWith(m)).length;
  $('k2').textContent=st.pct+'%';
  $('k3').textContent=Math.round(st.ph*10)/10;
  $('hcats').textContent=CK.map(k=>CATS[k].n).join('・');
  const hm=$('hmap');const n=CK.length+1;hm.style.gridTemplateColumns=`repeat(${window.innerWidth<900?Math.min(n,3):Math.min(n,n>8?6:n>5?Math.ceil(n/2):n)},1fr)`;
  hm.innerHTML=CK.map((k,i)=>{const c=CATS[k];const l=all.filter(s=>s.cat===k);const x=stats(l);
    return `<div class="tile" role="button" tabindex="0" style="--c:${esc(c.c)}" onclick="go('track','cat=${k}')"><span class="no">${i+1}</span>
      <button class="ed" title="編輯種類" onclick="event.stopPropagation();openCatForm('${k}')">✎</button>
      <div><div class="ic">${esc(c.ic)}</div><div class="h">${esc(c.n)}培訓</div></div>
      <div><div class="cnt">${l.length} 場・${x.pct}%</div><div class="meta"><div><b>${l.length}</b>場次</div><div><b>${x.got}</b>簽到人次</div><div><b>${x.pct}%</b>到訓</div></div>
      <div class="bar" style="margin-top:10px"><i style="width:${x.pct}%"></i></div></div></div>`}).join('')+
    `<button class="tile add" onclick="openCatForm()"><div class="ic">＋</div><div class="h">新增種類</div><div class="mini">例：品保、化學品、急救…</div></button>`;
  const t=today();const up=all.filter(s=>s.date>=t).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).slice(0,4);
  $('htoday').innerHTML=up.length?up.map(s=>{const c=catOf(s.cat);const isT=s.date===t;
    return `<button class="chip" style="--c:${esc(c.c)}" onclick="${isT?`openCheckin('${s.id}')`:`go('track','s=${s.id}')`}"><span class="dot"></span><b>${esc(s.date.slice(5))} ${esc(s.start||'')}</b>${esc(s.title)}${isT?' <span style="color:var(--gold2);font-weight:800">→ 簽到</span>':''}</button>`}).join('')
    :`<span class="chip">${S.loaded?'尚無即將進行的培訓，按「＋ 新增培訓」開始':'讀取中…'}</span>`;
}

/* ---------- TRACK ---------- */
function renderTrack(){renderRail();renderGoal();renderList();renderDetail();renderTrk();if(S.drawer)renderDrawer()}
function renderGoal(){const st=stats(sortedSessions().filter(s=>S.cat==='all'||s.cat===S.cat));
  $('gring').style.setProperty('--p',st.pct);$('gpct').textContent=st.pct+'%';
  $('gsub').textContent=`${S.cat==='all'?'全部類別':catOf(S.cat).n}：已簽到 ${st.got} / 應到 ${st.need} 人次・${Math.round(st.ph*10)/10} 人時`}
function renderRail(){
  const all=sortedSessions();
  const r0=$('rail');r0.style.gridTemplateColumns=`repeat(${CK.length},minmax(0,1fr))`;
  r0.style.setProperty('--grad','linear-gradient(90deg,'+CK.map(k=>CATS[k].c).join(',')+(CK.length<2?','+(CATS[CK[0]]||{c:'#e8b64a'}).c:'')+')');
  const html=CK.map((k,i)=>{const c=CATS[k];const l=all.filter(s=>s.cat===k);const show=l.slice(0,5);
    return `<div class="st ${S.cat===k?'on':''}" style="--c:${esc(c.c)}" data-k="${k}">
      <button class="tl" onclick="setCat('${k}')"><span class="n">${i+1}</span><span class="h"><span class="e">${esc(c.ic)} </span>${esc(c.n)}</span><em>${l.length}</em></button>
      <div class="pills">${show.map(s=>`<button class="pill ${S.sel===s.id?'on':''}" onclick="pick('${s.id}')">${esc(s.date.slice(5))} ${esc(s.title)}</button>`).join('')}${l.length>5?`<button class="pill more" onclick="setCat('${k}')">+${l.length-5}</button>`:''}</div></div>`}).join('');
  const r=$('rail');const shoe=$('shoe');r.innerHTML=html;r.appendChild(shoe);
  requestAnimationFrame(()=>{const sc=S.cat!=='all'?S.cat:(S.sessions.get(S.sel)||{}).cat;const on=sc&&r.querySelector('.st[data-k="'+sc+'"]');const rr=r.getBoundingClientRect();
    if(on){const b=on.getBoundingClientRect();shoe.style.left=(b.left-rr.left+b.width-30)+'px';shoe.style.opacity=1}else{shoe.style.left='-4px';shoe.style.opacity=.6}});
}
function setCat(k){S.cat=(S.cat===k?'all':k);renderTrack()}
function pick(id){S.sel=id;S.tab='info';$('work').classList.add('sel');renderTrack()}
function renderList(){
  const q=($('q').value||'').trim().toLowerCase();
  const l=sortedSessions().filter(s=>(S.cat==='all'||s.cat===S.cat)&&(!q||(s.title+s.trainer+s.place).toLowerCase().includes(q)));
  $('slist').innerHTML=l.length?l.map(s=>{const c=catOf(s.cat);const a=attOf(s.id).length,r=(s.roster||[]).length;const[st,col]=stateOf(s);
    return `<button class="row ${S.sel===s.id?'on':''}" style="--c:${esc(c.c)}" onclick="pick('${s.id}')"><span class="cb"></span>
      <div style="min-width:0"><div class="tt">${esc(s.title)}</div><div class="sub">${esc(s.date)} ${esc(s.start||'')}・${esc(s.trainer||'未填培訓人')}・<span style="color:${col}">${st}</span></div></div>
      <div class="rt">${a}/${r}<small>簽到</small></div></button>`}).join('')
    :`<div class="empty">${S.loaded?(S.cat==='all'?'還沒有培訓紀錄<br>按右上「＋」新增第一場':'這個類別還沒有培訓'):'讀取中…'}</div>`;
}
function renderDetail(){
  const p=$('dpanel');const s=S.sessions.get(S.sel);
  if(!s){p.innerHTML=`<div class="empty" style="margin:auto">← 選一場培訓查看<br>資訊・名單・簽到・照片</div>`;return}
  const c=catOf(s.cat);const at=attOf(s.id);const ros=s.roster||[];const[st,col]=stateOf(s);
  const signed=new Set(at.map(a=>a.empId));const missing=ros.filter(id=>!signed.has(id)).map(id=>S.emps.get(id)).filter(Boolean);
  const pct=ros.length?Math.round(at.length/ros.length*100):0;
  const tabs=[['info','資訊',''],['roster','名單',ros.length],['sign','簽到',at.length],['photo','照片',Number(s.pc)||0]];
  p.innerHTML=`<div class="detail" style="flex:1;min-height:0;display:grid">
   <div class="dmain">
    <div class="dtop" style="--c:${esc(c.c)}">
      <button class="btn sm mob-back" onclick="$('work').classList.remove('sel')">←</button>
      <span class="tag">${esc(c.ic)} ${esc(c.n)}</span><div class="h">${esc(s.title)}</div>
      <button class="btn gold sm" onclick="openCheckin('${s.id}')">✍ 開始簽到</button>
      <button class="btn sm" onclick="toggleFull()" title="工作區全螢幕">⛶</button>
    </div>
    <div class="tabs">${tabs.map(t=>`<button class="tab ${S.tab===t[0]?'on':''}" onclick="S.tab='${t[0]}';renderDetail()">${t[1]}${t[2]!==''?`<b>${t[2]}</b>`:''}</button>`).join('')}</div>
    <div class="tbody" id="tbody"></div>
   </div>
   <div class="side">
    <div class="h">重點儀表板</div>
    <div><div class="big">${pct}%</div><div class="mini">到訓率（${at.length}/${ros.length}）</div><div class="bar" style="margin-top:6px;--c:${c.c}"><i style="width:${pct}%"></i></div></div>
    <div><div class="big" style="font-size:24px">${Math.round(at.length*hours(s)*10)/10}</div><div class="mini">本場人時（${hours(s).toFixed(1)} 小時/人）</div></div>
    <div><div class="mini" style="margin-bottom:4px">狀態</div><b style="color:${col}">${st}</b></div>
    <div><div class="mini" style="margin-bottom:4px">尚未簽到 ${missing.length} 人</div><div class="names">${missing.slice(0,30).map(e=>`<span class="nm">${esc(e.name)}</span>`).join('')}${missing.length>30?`<span class="nm">+${missing.length-30}</span>`:''}</div></div>
   </div></div>`;
  const b=$('tbody');
  if(S.tab==='info'){
    b.innerHTML=`<div class="info">
      <div><small>日期</small><b>${esc(s.date)}</b></div>
      <div><small>時間</small><b>${esc(s.start||'—')} – ${esc(s.end||'—')}</b></div>
      <div><small>時數</small><b>${hours(s).toFixed(1)} 小時</b></div>
      <div><small>培訓人（講師）</small><b>${esc(s.trainer||'—')}</b></div>
      <div><small>地點</small><b>${esc(s.place||'—')}</b></div>
      <div><small>類別</small><b>${esc(c.ic)} ${esc(c.n)}</b></div></div>
      ${s.note?`<div style="margin-top:10px;padding:10px;border-radius:10px;background:#121519;border:1px solid var(--line);white-space:pre-wrap">${esc(s.note)}</div>`:''}
      <div class="acts" style="margin-top:12px;justify-content:flex-start">
        <button class="btn" onclick="openSessionForm('${s.id}')">✎ 編輯</button>
        <button class="btn" onclick="exportSession('${s.id}')">⬇ 匯出簽到表</button>
        <button class="btn danger" onclick="delSession('${s.id}')">刪除這場</button></div>`;
  }else if(S.tab==='roster'){renderRosterTab(s)}
  else if(S.tab==='sign'){
    b.innerHTML=ros.length?`<div class="roster">${ros.map(id=>{const e=S.emps.get(id)||{name:'(已移除)',dept:''};const a=S.att.get(s.id+'__'+id);
      return `<button class="pp ${a?'done':''}" onclick="${a?`viewSig('${s.id}','${id}')`:`openSign('${s.id}','${id}')`}"><span class="av">${a?'✓':esc(e.name.slice(0,1))}</span><div><b>${esc(e.name)}</b><small>${a?'已簽 '+hm(a.time):esc(e.dept||'未簽到')}</small></div></button>`}).join('')}</div>`
      :`<div class="empty">名單是空的，先到「名單」分頁勾選要上課的人</div>`;
  }else{
    const ph=S.ph[s.id];
    if(!ph){S.ph[s.id]='loading';D.photos(s.id).then(l=>{S.ph[s.id]=l||[];if(S.sel===s.id&&S.tab==='photo')renderDetail()}).catch(e=>{delete S.ph[s.id];fail(e)})}
    const list=Array.isArray(ph)?ph:[];
    const okImg=u=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u||'');
    b.innerHTML=`<label class="drop" id="drop">📷 點這裡或把照片拖進來（可多張，手機可直接拍照）
      <input type="file" accept="image/*" multiple style="display:none" onchange="upPhotos('${s.id}',this.files);this.value=''"></label>
      <div class="photos">${list.filter(x=>okImg(x.thumb)).map(x=>`<div class="ph-i"><img src="${x.thumb}" alt="" onclick="lightbox('${esc(x.id)}')"><button class="x" onclick="delPhoto('${s.id}','${esc(x.id)}')">✕</button></div>`).join('')}</div>
      ${ph==='loading'||!ph?'<div class="empty">讀取照片…</div>':list.length?'':'<div class="empty">還沒有現場照片</div>'}`;
    const d=$('drop');['dragover','dragenter'].forEach(e=>d.addEventListener(e,ev=>{ev.preventDefault();d.classList.add('hot')}));
    ['dragleave','drop'].forEach(e=>d.addEventListener(e,()=>d.classList.remove('hot')));
    d.addEventListener('drop',ev=>{ev.preventDefault();upPhotos(s.id,ev.dataTransfer.files)});
  }
}
function toggleFull(){$('work').classList.toggle('full')}

/* roster tab */
let rosterDraft=null,rosterDept='全部',rosterQ='';
function renderRosterTab(s){
  if(!rosterDraft||rosterDraft.sid!==s.id)rosterDraft={sid:s.id,set:new Set(s.roster||[])};
  const emps=[...S.emps.values()].sort((a,b)=>(a.dept+a.no).localeCompare(b.dept+b.no));
  const depts=['全部',...new Set(emps.map(e=>e.dept||'未分部門'))];
  const vis=emps.filter(e=>(rosterDept==='全部'||(e.dept||'未分部門')===rosterDept)&&(!rosterQ||(e.name+e.no).toLowerCase().includes(rosterQ)));
  const dirty=[...rosterDraft.set].sort().join()!==[...(s.roster||[])].sort().join();
  $('tbody').innerHTML=emps.length?`
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${depts.map(d=>`<button class="btn sm ${d===rosterDept?'gold':''}" onclick="rosterDept='${esc(d)}';renderRosterTab(S.sessions.get('${s.id}'))">${esc(d)}</button>`).join('')}</div>
    <div style="display:flex;gap:6px;margin-bottom:10px;align-items:center">
      <input placeholder="搜尋姓名或工號" value="${esc(rosterQ)}" oninput="rosterQ=this.value.toLowerCase();renderRosterTab(S.sessions.get('${s.id}'));const i=document.querySelector('#tbody input');i.focus();i.setSelectionRange(i.value.length,i.value.length)">
      <button class="btn sm" onclick="vis_all(true)">全選</button><button class="btn sm" onclick="vis_all(false)">全不選</button>
      <button class="btn sm gold" ${dirty?'':'disabled style="opacity:.4"'} onclick="saveRoster()">儲存名單 (${rosterDraft.set.size})</button></div>
    <div class="roster">${vis.map(e=>`<button class="pp ${rosterDraft.set.has(e.id)?'sel':''}" onclick="rtog('${e.id}')"><span class="av">${rosterDraft.set.has(e.id)?'✓':esc(e.name.slice(0,1))}</span><div><b>${esc(e.name)}</b><small>${esc(e.no||'')} ${esc(e.dept||'')}</small></div></button>`).join('')}</div>`
    :`<div class="empty">員工名冊是空的<br><button class="btn gold" style="margin-top:10px" onclick="toggleDrawer('emp')">到下方「1 員工名冊」匯入員工</button></div>`;
  window.vis_all=v=>{vis.forEach(e=>v?rosterDraft.set.add(e.id):rosterDraft.set.delete(e.id));renderRosterTab(s)};
}
function rtog(id){rosterDraft.set.has(id)?rosterDraft.set.delete(id):rosterDraft.set.add(id);renderRosterTab(S.sessions.get(rosterDraft.sid))}
async function saveRoster(){const sid=rosterDraft.sid;try{await D.upd('sessions',sid,{roster:[...rosterDraft.set]});toast('名單已儲存')}catch(e){fail(e)}}
/* ---------- bottom tracking rows ---------- */
function renderTrk(){
  $('tk1').textContent=S.emps.size+' 人';
  let miss=0;S.sessions.forEach(s=>{if(s.date<=today()){const sg=new Set(attOf(s.id).map(a=>a.empId));(s.roster||[]).forEach(id=>{if(!sg.has(id))miss++})}});
  $('tk2').textContent=miss+' 人次';
  document.querySelectorAll('#trk>button').forEach(b=>{const on=b.dataset.d===S.drawer;b.classList.toggle('on',on);b.querySelector('.ar').textContent=on?'▾':'▸'});
}
function toggleDrawer(d){S.drawer=S.drawer===d?null:d;$('drawer').classList.toggle('on',!!S.drawer);renderTrk();if(S.drawer)renderDrawer()}
function renderDrawer(){
  const dr=$('drawer');const close=`<button class="btn sm" onclick="toggleDrawer('${S.drawer}')">收合 ▾</button>`;
  if(S.drawer==='emp'){
    const emps=[...S.emps.values()].sort((a,b)=>(a.dept+a.no).localeCompare(b.dept+b.no));
    dr.innerHTML=`<div class="ph"><b class="h" style="flex:1">1　員工名冊（${emps.length} 人）</b>${close}</div>
    <div style="display:grid;grid-template-columns:minmax(240px,340px) 1fr;gap:10px;padding:10px;flex:1;min-height:0">
      <div style="display:flex;flex-direction:column;gap:8px">
        <div class="fld"><label>每行一人：直接打姓名，或從 Excel 貼「工號、姓名、部門」</label>
        <textarea id="bulk" rows="7" placeholder="王小明placeholder="A001	王小明	針車課&#10;A002	陳美玲	成型課&#10;也可用逗號分隔"#10;陳美玲placeholder="A001	王小明	針車課&#10;A002	陳美玲	成型課&#10;也可用逗號分隔"#10;A003	林志豪	成型課"></textarea></div>
        <button class="btn gold" onclick="bulkAdd()">匯入名冊</button>
        <div class="mini">同工號會更新姓名與部門，不會重複。</div>
      </div>
      <div class="list" style="padding:0">${emps.length?`<div class="roster">${emps.map(e=>`<div class="pp"><span class="av">${esc(e.name.slice(0,1))}</span><div style="flex:1"><b>${esc(e.name)}</b><small>${esc(e.no)} ${esc(e.dept||'')}</small></div><button class="btn sm danger" onclick="delEmp('${e.id}')">✕</button></div>`).join('')}</div>`:'<div class="empty">尚無員工，左邊貼上名單匯入</div>'}</div>
    </div>`;
  }else if(S.drawer==='miss'){
    const t=today();const rows=[];
    sortedSessions().filter(s=>s.date<=t).forEach(s=>{const sg=new Set(attOf(s.id).map(a=>a.empId));(s.roster||[]).forEach(id=>{if(!sg.has(id)){const e=S.emps.get(id);if(e)rows.push([e,s])}})});
    const by=new Map();rows.forEach(([e,s])=>{if(!by.has(e.id))by.set(e.id,{e,l:[]});by.get(e.id).l.push(s)});
    const arr=[...by.values()].sort((a,b)=>b.l.length-a.l.length);
    dr.innerHTML=`<div class="ph"><b class="h" style="flex:1">2　未簽到追蹤（${rows.length} 人次・${arr.length} 人）</b>${close}</div>
    <div class="list">${arr.length?arr.map(x=>`<div class="row" style="grid-template-columns:1fr auto;cursor:default"><div><div class="tt">${esc(x.e.name)} <span class="sub">${esc(x.e.no)} ${esc(x.e.dept||'')}</span></div>
      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${x.l.map(s=>`<button class="pill" style="--c:${catOf(s.cat).c}" onclick="toggleDrawer('miss');pick('${s.id}');S.tab='sign';renderDetail()">${esc(s.date.slice(5))} ${esc(s.title)}</button>`).join('')}</div></div>
      <div class="rt" style="color:#ff8b7d">${x.l.length}<small>場未簽</small></div></div>`).join(''):'<div class="empty">🎉 目前沒有缺簽</div>'}</div>`;
  }else{
    dr.innerHTML=`<div class="ph"><b class="h" style="flex:1">3　匯出紀錄</b>${close}</div>
    <div style="padding:14px;display:flex;flex-direction:column;gap:10px;max-width:560px">
      <div class="mini">匯出成 CSV，可直接用 Excel 開啟，作為稽核或 ISO 佐證。</div>
      <button class="btn gold" onclick="exportAll()">⬇ 全部簽到明細（每人每場一列）</button>
      <button class="btn" onclick="exportPersons()">⬇ 個人訓練履歷（每人總時數、各類別場次）</button>
      <button class="btn" onclick="exportSessionsCsv()">⬇ 培訓場次總表</button>
    </div>`;
  }
}

/* ---------- employees ---------- */
async function bulkAdd(){
  const lines=$('bulk').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  if(!lines.length)return toast('請先貼上或打上名單');
  const rows=[];let auto=0;
  for(const l of lines){const p=l.split(/\t|,|，|、/).map(x=>x.trim()).filter(x=>x!=='');
    let no,name,dept='';
    if(p.length===1){name=p[0];no='N'+Date.now().toString(36)+(auto++)}else{[no,name,dept=''] = p}
    if(!name)continue;no=no.slice(0,30);
    rows.push({id:'e_'+no.replace(/[^A-Za-z0-9_\-.~:@+]/g,'_'),no,name:name.slice(0,30),dept:dept.slice(0,30)})}
  if(!rows.length)return toast('沒有讀到姓名');
  try{await D.bulk('emps',rows);toast('已加入 '+rows.length+' 人');$('bulk').value=''}catch(e){fail(e)}
}
async function delEmp(id){const e=S.emps.get(id);if(!confirm('從名冊移除「'+(e?e.name:'')+'」？（過去的簽到紀錄會保留）'))return;try{await D.del('emps',id)}catch(e){fail(e)}}
/* ---------- session form ---------- */
let formCat='fire';
function openSessionForm(id){
  const s=id?S.sessions.get(id):{cat:S.cat!=='all'?S.cat:CK[0],date:today(),start:'13:30',end:'15:00'};
  formCat=s.cat;
  $('modal').innerHTML=`<div class="h">${id?'編輯培訓':'新增培訓'}</div>
   <div class="catpick">${CK.map(k=>`<button style="--c:${esc(CATS[k].c)}" class="${k===formCat?'on':''}" onclick="formCat='${k}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.remove('on'));this.classList.add('on')">${esc(CATS[k].ic)} ${esc(CATS[k].n)}</button>`).join('')}<button onclick="closeModal();openCatForm()" style="border-style:dashed">＋ 種類</button></div>
   <div class="fld"><label>課程名稱</label><input id="f_title" maxlength="60" value="${esc(s.title||'')}" placeholder="例：滅火器操作與疏散演練"></div>
   <div class="grid2"><div class="fld"><label>日期</label><input id="f_date" type="date" value="${esc(s.date||'')}"></div>
     <div class="fld"><label>培訓人（講師）</label><input id="f_trainer" maxlength="30" value="${esc(s.trainer||'')}" placeholder="姓名"></div></div>
   <div class="grid2"><div class="fld"><label>開始</label><input id="f_start" type="time" value="${esc(s.start||'')}"></div>
     <div class="fld"><label>結束</label><input id="f_end" type="time" value="${esc(s.end||'')}"></div></div>
   <div class="fld"><label>地點</label><input id="f_place" maxlength="40" value="${esc(s.place||'')}" placeholder="例：二廠成型線旁"></div>
   <div class="fld"><label>備註</label><textarea id="f_note" rows="3" maxlength="500">${esc(s.note||'')}</textarea></div>
   <div class="acts"><button class="btn" onclick="closeModal()">取消</button><button class="btn gold" onclick="saveSession('${id||''}')">${id?'儲存':'建立，下一步選名單'}</button></div>`;
  $('mask').classList.add('on');setTimeout(()=>$('f_title').focus(),50);
}
function closeModal(){$('mask').classList.remove('on')}
$('mask').addEventListener('click',e=>{if(e.target.id==='mask')closeModal()});
async function saveSession(id){
  const d={cat:formCat,title:$('f_title').value.trim(),date:$('f_date').value,trainer:$('f_trainer').value.trim(),start:$('f_start').value,end:$('f_end').value,place:$('f_place').value.trim(),note:$('f_note').value.trim()};
  if(!d.title||!d.date)return toast('請填課程名稱和日期');
  try{
    if(id){await D.upd('sessions',id,d);toast('已更新');closeModal()}
    else{const nid='s_'+rid();await D.put('sessions',nid,{...d,roster:[],created:new Date().toISOString()});closeModal();
      S.cat=d.cat;S.sel=nid;S.tab='roster';rosterDraft=null;toast('已建立，請選名單');go('track','s='+nid)}
  }catch(e){fail(e)}
}
async function delSession(id){const s=S.sessions.get(id);if(!confirm('刪除「'+s.title+'」？簽到與照片紀錄也會一起刪除，無法復原。'))return;try{await D.del('sessions',id);S.sel=null;$('work').classList.remove('sel');toast('已刪除')}catch(e){fail(e)}}
/* ---------- categories ---------- */
let cf={};
function openCatForm(k){
  const c=k?CATS[k]:{n:'',ic:ICONS[CK.length%ICONS.length],c:PALETTE[(CK.length*3)%PALETTE.length]};
  cf={k,n:c.n,ic:c.ic,c:c.c};
  const used=k?[...S.sessions.values()].filter(s=>s.cat===k).length:0;
  $('modal').innerHTML=`<div class="h">${k?'編輯培訓種類':'新增培訓種類'}</div>
   <div style="display:flex;gap:12px;align-items:center"><div id="cfprev" style="width:64px;height:64px;border-radius:16px;display:grid;place-items:center;font-size:32px;flex:0 0 64px"></div>
     <div class="fld" style="flex:1"><label>種類名稱</label><input id="cf_n" maxlength="12" value="${esc(c.n)}" placeholder="例：品保、化學品、急救" oninput="cf.n=this.value"></div></div>
   <div class="fld"><label>圖示（點選，或在框內輸入任一表情符號）</label><div class="icp">${ICONS.map(i=>`<button data-i="${i}" onclick="cf.ic=this.dataset.i;$('cf_ic').value=cf.ic;cfUpd()">${i}</button>`).join('')}</div>
     <input id="cf_ic" maxlength="4" value="${esc(c.ic)}" style="width:90px;margin-top:6px" oninput="cf.ic=this.value;cfUpd()"></div>
   <div class="fld"><label>顏色</label><div class="sw">${PALETTE.map(p=>`<button data-c="${p}" style="background:${p};color:${p}" onclick="cf.c=this.dataset.c;cfUpd()"></button>`).join('')}</div></div>
   <div class="acts">${k?`<button class="btn danger" style="margin-right:auto" onclick="${used?`toast('還有 ${used} 場培訓用這個種類，先改掉或刪除那些場次')`:`delCat('${k}')`}">刪除種類</button>`:''}
     <button class="btn" onclick="closeModal()">取消</button><button class="btn gold" onclick="saveCat()">${k?'儲存':'新增'}</button></div>`;
  $('mask').classList.add('on');cfUpd();setTimeout(()=>$('cf_n').focus(),50);
}
function cfUpd(){const p=$('cfprev');if(!p)return;p.textContent=cf.ic||'📁';p.style.background=cf.c;p.style.boxShadow='0 0 22px '+cf.c;
  document.querySelectorAll('.icp button').forEach(b=>b.classList.toggle('on',b.dataset.i===cf.ic));
  document.querySelectorAll('.sw button').forEach(b=>b.classList.toggle('on',b.dataset.c===cf.c))}
async function ensureCatsInDb(){if(catsFromDb)return;const rows=Object.keys(DEF_CATS).map(k=>({id:k,...DEF_CATS[k]}));await D.bulk('cats',rows)}
async function saveCat(){
  const n=(cf.n||'').trim();if(!n)return toast('請填種類名稱');
  if(!/^#[0-9a-f]{6}$/i.test(cf.c))cf.c=PALETTE[0];
  const ic=[...(cf.ic||'📁')].slice(0,2).join('')||'📁';
  try{await ensureCatsInDb();
    if(cf.k){await D.put('cats',cf.k,{n,ic,c:cf.c,o:CATS[cf.k].o||0});toast('已更新種類')}
    else{const id='c_'+rid();const o=Math.max(0,...CK.map(k=>CATS[k].o||0))+1;await D.put('cats',id,{n,ic,c:cf.c,o});toast('已新增「'+n+'」')}
    closeModal()}catch(e){fail(e)}
}
async function delCat(k){if(!confirm('刪除種類「'+CATS[k].n+'」？'))return;try{await ensureCatsInDb();await D.del('cats',k);if(S.cat===k)S.cat='all';closeModal();toast('已刪除')}catch(e){fail(e)}}
/* ---------- photos ---------- */
function shrinkTo(file,max,q){return new Promise(res=>{const img=new Image();img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c)};img.onerror=()=>res(null);img.src=URL.createObjectURL(file)})}
async function prep(file){const big=await shrinkTo(file,1600);if(!big)return null;const full=big.toDataURL('image/jpeg',.8);
  const sm=await shrinkTo(file,360);let q=.7,thumb=sm.toDataURL('image/jpeg',q);while(thumb.length>45000&&q>.2){q-=.1;thumb=sm.toDataURL('image/jpeg',q)}return{full,thumb}}
async function upPhotos(sid,files){
  files=[...files].filter(f=>f.type.startsWith('image/'));if(!files.length)return;
  let n=0;for(const f of files){toast('上傳照片 '+(n+1)+' / '+files.length+'…');try{const p=await prep(f);if(!p)continue;await D.upload(sid,p.full,p.thumb);n++}catch(e){fail(e)}}
  delete S.ph[sid];if(n)toast('已上傳 '+n+' 張');renderDetail();
}
async function delPhoto(sid,id){if(!confirm('刪除這張照片？'))return;try{await D.delPhoto(id);delete S.ph[sid];renderDetail()}catch(e){fail(e)}}
async function lightbox(id){$('modal').innerHTML=`<div class="lb empty" id="lbx">讀取照片…</div><div class="acts"><button class="btn" onclick="closeModal()">關閉</button></div>`;$('mask').classList.add('on');
  try{const d=await D.photo(id);const b=$('lbx');if(!b)return;if(d&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d)){b.innerHTML='';b.className='lb';const im=new Image();im.src=d;b.appendChild(im)}else b.textContent='找不到照片'}catch(e){fail(e)}}
/* ---------- check-in ---------- */
let ciSid=null;
function openCheckin(sid){ciSid=sid;$('checkin').classList.add('on');renderCheckin()}
function closeCheckin(){ciSid=null;$('checkin').classList.remove('on');route()}
function renderCheckin(){
  if(!ciSid)return;const s=S.sessions.get(ciSid);if(!s){closeCheckin();return}
  const c=catOf(s.cat);const ros=s.roster||[];const n=ros.filter(id=>S.att.has(s.id+'__'+id)).length;
  $('checkin').innerHTML=`<div class="cihead" style="--c:${esc(c.c)}">
    <span class="tag">${esc(c.ic)} ${esc(c.n)}</span><div class="h">${esc(s.title)}</div>
    <div class="num" style="font-size:clamp(26px,4vw,44px);color:var(--gold2)">${n}<span style="color:var(--mut);font-size:.5em"> / ${ros.length}</span></div>
    <button class="btn" onclick="addWalkin()">＋ 臨時學員</button><button class="btn gold" onclick="closeCheckin()">完成</button></div>
    <div class="mini">${esc(s.date)} ${esc(s.start||'')}–${esc(s.end||'')}・培訓人 ${esc(s.trainer||'—')}・點自己的名字簽名</div>
    <div class="bar" style="--c:${esc(c.c)}"><i style="width:${ros.length?n/ros.length*100:0}%"></i></div>
    <div class="cigrid">${ros.length?ros.map(id=>{const e=S.emps.get(id)||{name:'(已移除)',dept:''};const a=S.att.get(s.id+'__'+id);
      return `<button class="pp ${a?'done':''}" onclick="${a?`viewSig('${s.id}','${id}')`:`openSign('${s.id}','${id}')`}"><span class="av">${a?'✓':esc(e.name.slice(0,1))}</span><div><b>${esc(e.name)}</b><small>${a?'已簽 '+hm(a.time):esc(e.dept||'')}</small></div></button>`}).join(''):'<div class="empty">名單是空的，按「＋ 臨時學員」或先到名單分頁勾選</div>'}</div>`;
}
async function addWalkin(){const name=(prompt('臨時學員姓名')||'').trim();if(!name)return;const no=(prompt('工號（沒有可留空）')||'').trim()||('T'+Date.now().toString(36));
  const id='e_'+no.replace(/[^A-Za-z0-9_\-.~:@+]/g,'_');const s=S.sessions.get(ciSid);
  try{if(!S.emps.has(id))await D.put('emps',id,{no,name:name.slice(0,30),dept:'臨時'});
    const cur=S.sessions.get(s.id);if(!(cur.roster||[]).includes(id))await D.upd('sessions',s.id,{roster:[...(cur.roster||[]),id]});openSign(s.id,id)}catch(e){fail(e)}}
function openSign(sid,eid){
  const e=S.emps.get(eid)||{name:'?'};
  $('modal').innerHTML=`<div class="h">${esc(e.name)}　簽到</div><div class="mini">請在下方框內簽名</div>
   <canvas id="sig" width="900" height="300"></canvas>
   <div class="acts"><button class="btn" onclick="clearSig()">重簽</button><button class="btn" onclick="closeModal()">取消</button><button class="btn gold" onclick="confirmSign('${sid}','${eid}')">確認簽到</button></div>`;
  $('mask').classList.add('on');setupSig();
}
let sigDirty=false;
function setupSig(){const c=$('sig'),x=c.getContext('2d');x.lineWidth=6;x.lineCap='round';x.lineJoin='round';x.strokeStyle='#111';sigDirty=false;let d=false;
  const pt=ev=>{const r=c.getBoundingClientRect();return[(ev.clientX-r.left)*c.width/r.width,(ev.clientY-r.top)*c.height/r.height]};
  c.onpointerdown=ev=>{d=true;c.setPointerCapture(ev.pointerId);const[a,b]=pt(ev);x.beginPath();x.moveTo(a,b)};
  c.onpointermove=ev=>{if(!d)return;const[a,b]=pt(ev);x.lineTo(a,b);x.stroke();sigDirty=true};
  c.onpointerup=c.onpointercancel=()=>{d=false}}
function clearSig(){const c=$('sig');c.getContext('2d').clearRect(0,0,c.width,c.height);sigDirty=false}
async function confirmSign(sid,eid){
  if(!sigDirty)return toast('請先簽名');
  const src=$('sig');const t=document.createElement('canvas');t.width=360;t.height=120;const tx=t.getContext('2d');tx.fillStyle='#fff';tx.fillRect(0,0,360,120);tx.drawImage(src,0,0,360,120);
  const sig=t.toDataURL('image/jpeg',.6);const e=S.emps.get(eid)||{};const key=sid+'__'+eid;const time=new Date().toISOString();
  closeModal();
  try{await D.putSig(key,sig);await D.put('attend',key,{sid,empId:eid,name:e.name||'',no:e.no||'',dept:e.dept||'',time});toast('✓ '+(e.name||'')+' 簽到完成')}catch(er){fail(er)}
}
async function viewSig(sid,eid){
  const key=sid+'__'+eid;const a=S.att.get(key);const e=S.emps.get(eid)||{name:a.name};
  $('modal').innerHTML=`<div class="h">${esc(e.name)}　已簽到</div><div class="mini">${esc(new Date(a.time).toLocaleString('zh-TW'))}</div><div id="sigbox" class="empty">讀取簽名…</div>
   <div class="acts"><button class="btn danger" onclick="undoSign('${key}')">取消這筆簽到</button><button class="btn gold" onclick="closeModal()">關閉</button></div>`;
  $('mask').classList.add('on');
  try{const d=await D.sig(key);const b=$('sigbox');if(!b)return;
    if(d&&/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(d)){b.innerHTML='';const im=new Image();im.src=d;im.style.cssText='width:100%;border-radius:10px;background:#fff';b.appendChild(im)}else b.textContent='（無簽名圖）'}catch(_){}
}
async function undoSign(key){if(!confirm('確定取消這筆簽到？'))return;closeModal();try{await D.del('attend',key);toast('已取消')}catch(e){fail(e)}}
/* ---------- export ---------- */
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
async function saveCsv(name,rows){const text='\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function sessRows(list){const r=[];list.forEach(s=>{const c=catOf(s.cat).n;(s.roster||[]).forEach(id=>{const e=S.emps.get(id)||{};const a=S.att.get(s.id+'__'+id);
  r.push([s.date,s.start,s.end,c,s.title,s.trainer,s.place,e.no||(a&&a.no)||'',e.name||(a&&a.name)||'',e.dept||'',a?'已簽到':'未簽到',a?new Date(a.time).toLocaleString('zh-TW'):'',a?hours(s):0])})});return r}
const HDR=['日期','開始','結束','類別','課程','培訓人','地點','工號','姓名','部門','簽到','簽到時間','時數'];
function exportSession(id){const s=S.sessions.get(id);saveCsv(`簽到表_${s.date}_${s.title}.csv`,[HDR,...sessRows([s])])}
function exportAll(){saveCsv(`培訓簽到明細_${today()}.csv`,[HDR,...sessRows(sortedSessions())])}
function exportSessionsCsv(){saveCsv(`培訓場次總表_${today()}.csv`,[['日期','開始','結束','類別','課程','培訓人','地點','應到','實到','到訓率','時數','照片數'],
  ...sortedSessions().map(s=>{const a=attOf(s.id).length,r=(s.roster||[]).length;return[s.date,s.start,s.end,catOf(s.cat).n,s.title,s.trainer,s.place,r,a,r?Math.round(a/r*100)+'%':'',hours(s),Number(s.pc)||0]})])}
function exportPersons(){const m=new Map();S.emps.forEach(e=>m.set(e.id,{e,h:0,c:{}}));
  S.att.forEach(a=>{const s=S.sessions.get(a.sid);const x=m.get(a.empId);if(s&&x){x.h+=hours(s);x.c[s.cat]=(x.c[s.cat]||0)+1}});
  saveCsv(`個人訓練履歷_${today()}.csv`,[['工號','姓名','部門','總時數',...CK.map(k=>CATS[k].n)],...[...m.values()].map(x=>[x.e.no,x.e.name,x.e.dept,Math.round(x.h*10)/10,...CK.map(k=>x.c[k]||0)])])}

/* ---------- render all ---------- */
let rq=0;function rerender(){cancelAnimationFrame(rq);rq=requestAnimationFrame(()=>{
  if(S.sel&&!S.sessions.has(S.sel))S.sel=null;
  if(PAGE==='track')renderTrack();else renderHome();
  if(ciSid)renderCheckin()})}
/* ---------- boot ---------- */
window.addEventListener('resize',()=>{if(PAGE==='track')renderRail();else renderHome()});
window.addEventListener('hashchange',route);
/* ---------- connection UI ---------- */
function openConn(){
  const on=D.mode==='cloud';
  $('modal').innerHTML=on?`<div class="h">已連線工廠資料庫</div><div class="mini">這台裝置會記住存取碼。換人使用或公用電腦請按「中斷這台裝置」。</div>
     <div class="acts"><button class="btn danger" onclick="D.disconnect();closeModal()">中斷這台裝置</button><button class="btn gold" onclick="closeModal()">關閉</button></div>`
   :`<div class="h">連線工廠資料庫</div><div class="mini">輸入工廠的存取碼，資料就會存進雲端，所有裝置共用。<br>沒有存取碼也可以先用「試用模式」玩玩看（資料不會存）。</div>
     <div class="fld"><label>存取碼</label><input id="cn_k" autocomplete="off" placeholder="向管理員索取"></div>
     <div class="acts"><button class="btn" onclick="closeModal()">先試用</button><button class="btn gold" id="cn_b" onclick="doConn()">連線</button></div>`;
  $('mask').classList.add('on');setTimeout(()=>{const i=$('cn_k');if(i){i.focus();i.onkeydown=e=>{if(e.key==='Enter')doConn()}}},50);
}
async function doConn(){const k=$('cn_k').value.trim();if(!k)return toast('請輸入存取碼');const b=$('cn_b');b.textContent='連線中…';b.disabled=true;
  try{if(await D.connect(k)){closeModal();toast('已連線，資料會存到雲端')}else{toast('存取碼不正確');b.textContent='連線';b.disabled=false}}
  catch(e){toast('連不到雲端，請稍後再試');b.textContent='連線';b.disabled=false}}
/* ---------- boot ---------- */
(function boot(){
  $('st1').onclick=openConn;
  if(D.mode==='cloud'){
    try{const c=JSON.parse(localStorage.getItem('ftl_cache')||'null');if(c)applyState(c)}catch(_){}
    route();setStatus('同步中…','');
    D.load().catch(e=>{setStatus('離線（顯示上次資料）','bad')});
    setInterval(()=>{if(document.visibilityState==='visible'&&!$('mask').classList.contains('on')&&!ciSid&&!D.busy&&D.mode==='cloud')D.load().catch(()=>{})},60000);
  }else{seedDemo();route();setStatus('試用模式・點此連線','demo')}
})();