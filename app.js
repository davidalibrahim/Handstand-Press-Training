
/* HS v1.3 (no service worker) */
(function(){
  const parseCSV=(t)=>{const rows=[];let row=[],val="",inQ=false;for(let i=0;i<t.length;i++){const c=t[i],n=t[i+1];if(inQ){if(c==='\"'&&n==='\"'){val+='\"';i++;}else if(c==='\"'){inQ=false;}else{val+=c;}}else{if(c==='\"'){inQ=true;}else if(c===','){row.push(val);val='';}else if(c==='\n'){row.push(val);rows.push(row);row=[];val='';}else if(c!=='\r'){val+=c;}}}if(val.length||row.length){row.push(val);rows.push(row);}return rows;};
  const toObjects=(rows)=>{if(!rows.length)return[];const headers=rows[0].map(h=>(h||'').trim());const norm=k=>k.toLowerCase().replace(/\s+/g,' ').replace(/\s/g,'').replace(/[^a-z0-9]/g,'');const hmap={};headers.forEach((h,i)=>hmap[norm(h)]={idx:i,key:h});return rows.slice(1).filter(r=>r.some(x=>x&&x.trim()!=='')).map(r=>{const o={};Object.keys(hmap).forEach(nk=>{const {idx,key}=hmap[nk];o[key]=(r[idx]||'').trim();});o._=(name)=>{const nk=norm(name);return(hmap[nk]&&rows[0][hmap[nk].idx]!==undefined)?(r[hmap[nk].idx]||'').trim():'';};return o;});};
  const ytId=u=>{const m=u&&u.match?u.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/):null;return m?m[1]:'';};
  const thumb=(gif,mp4)=> gif || (ytId(mp4)?`https://img.youtube.com/vi/${ytId(mp4)}/hqdefault.jpg`:''); 
  const $=s=>document.querySelector(s);
  const state={data:[],byDay:{},day:1};
  const KEY='hs-live-progress'; const save=p=>localStorage.setItem(KEY,JSON.stringify(p)); const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{};}catch{return{};}};
  let progress=load();

  async function loadSheet(){
    const url=(window.APP_CONFIG&&window.APP_CONFIG.csvURL)||'';
    const res=await fetch(url,{cache:'no-cache'}); if(!res.ok) throw new Error('CSV '+res.status);
    const text=await res.text(); const rows=parseCSV(text); const objs=toObjects(rows);
    state.data=objs; state.byDay={};
    for(const o of objs){const d=parseInt(o._('Day')||o['Day']||'',10); if(!isNaN(d)) state.byDay[d]=o;}
  }
  function setHealth(m){ $('#health').innerHTML = `<p>${m}</p>`; }
  function pill(t){ const s=document.createElement('span'); s.className='pill'; s.textContent=t; return s; }
  function openVideo(url){
    if(!url) return alert('No video URL set.');
    const dlg=document.getElementById('video-dialog'); const cont=document.getElementById('video-container'); cont.innerHTML='';
    const id=ytId(url);
    if(id){ const f=document.createElement('iframe'); f.src=`https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1`; f.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"; f.referrerPolicy="strict-origin-when-cross-origin"; f.allowFullscreen=true; cont.appendChild(f); }
    else { const v=document.createElement('video'); v.controls=true; v.playsInline=true; v.autoplay=true; v.src=url; cont.appendChild(v); }
    dlg.showModal(); dlg.addEventListener('close',()=>{cont.innerHTML='';},{once:true});
  }
  window.openVideo=openVideo;

  function renderDay(day){
    const o=state.byDay[day]; const out=$('#workout'); out.innerHTML=''; $('#day-input').value=day;
    if(!o){ setHealth(`No data for day ${day}.`); return; }
    setHealth(`Loaded Day ${day}: ${o._('Title')||o['Title']||''}`);
    const head=document.createElement('div'); head.className='workout-header'; head.innerHTML=`<div><h2>${o._('Title')||o['Title']||('Day '+day)}</h2><p class="muted">${o._('Phase')||o['Phase']||''}</p></div>`; out.appendChild(head);
    const get=(i,label)=>o._(`Drill ${i} ${label}`)||o[`Drill ${i} ${label}`]||'';
    const drills=[1,2,3,4].map(i=>({name:get(i,'Name'),gif:get(i,'GIF URL'),mp4:get(i,'MP4 URL'),sets:get(i,'Sets'),reps:get(i,'Reps/Time'),tutorial:get(i,'Tutorial URL')})).filter(d=>d.name);
    if(!drills.length){ setHealth(`Day ${day} loaded, but no drills found.`); return; }
    drills.forEach((d,idx)=>{
      const card=document.createElement('article'); card.className='card drill';
      const media=document.createElement('div'); media.className='media';
      const img=document.createElement('img'); img.alt=d.name+' demo'; img.loading='lazy'; img.src=thumb(d.gif,d.mp4); media.appendChild(img);
      const acts=document.createElement('div'); acts.className='actions';
      const watch=document.createElement('button'); watch.className='btn small'; watch.textContent='Watch video'; watch.addEventListener('click',()=>openVideo(d.mp4||d.tutorial)); acts.appendChild(watch);
      if(d.tutorial){ const tut=document.createElement('a'); tut.href=d.tutorial; tut.className='btn small'; tut.target='_blank'; tut.rel='noopener'; tut.textContent='Full tutorial'; acts.appendChild(tut); }
      media.appendChild(acts);
      const content=document.createElement('div');
      const h2=document.createElement('h2'); h2.textContent=d.name;
      const pills=document.createElement('div'); pills.className='pills'; if(d.sets)pills.appendChild(pill(`${d.sets} sets`)); if(d.reps)pills.appendChild(pill(d.reps));
      content.appendChild(h2); content.appendChild(pills);
      card.appendChild(media); card.appendChild(content);
      out.appendChild(card);
    });
  }

  async function init(){
    document.getElementById('refresh-btn').addEventListener('click',async()=>{await loadSheet(); renderDay(state.day);});
    document.getElementById('prev-btn').addEventListener('click',()=>{state.day=Math.max(1,state.day-1); renderDay(state.day);});
    document.getElementById('next-btn').addEventListener('click',()=>{state.day=state.day+1; renderDay(state.day);});
    document.getElementById('today-btn').addEventListener('click',()=>{state.day=1; renderDay(state.day);});
    document.getElementById('day-input').addEventListener('change',(e)=>{const v=parseInt(e.target.value||'1',10)||1; state.day=v; renderDay(state.day);});
    try{ await loadSheet(); state.day=1; renderDay(state.day);}catch(e){ setHealth('Error loading CSV.'); console.error(e); }
  }
  init();
})();