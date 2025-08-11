
// Minimal CSV parser supporting quoted fields
function parseCSV(text){
  const rows = []; let row = []; let val = ''; let inQuotes = false;
  for (let i=0;i<text.length;i++){
    const c = text[i], n = text[i+1];
    if (inQuotes){
      if (c === '"' && n === '"'){ val += '"'; i++; }
      else if (c === '"'){ inQuotes = false; }
      else { val += c; }
    } else {
      if (c === '"'){ inQuotes = true; }
      else if (c === ','){ row.push(val); val=''; }
      else if (c === '\n'){ row.push(val); rows.push(row); row=[]; val=''; }
      else if (c === '\r'){ /* ignore */ }
      else { val += c; }
    }
  }
  if (val.length>0 || row.length>0){ row.push(val); rows.push(row); }
  return rows;
}

function toObjects(rows){
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.some(x => x && x.trim()!=='')).map(r => {
    const o = {};
    headers.forEach((h, idx) => o[h] = (r[idx]||'').trim());
    return o;
  });
}

const state = { data: [], day: 1, byDay: {} };
const DAY_KEY = "hs-live-progress";

function saveProgress(obj){ localStorage.setItem(DAY_KEY, JSON.stringify(obj)); }
function loadProgress(){ try{ return JSON.parse(localStorage.getItem(DAY_KEY)) || {}; } catch { return {}; } }
let progress = loadProgress();

async function loadSheet(){
  const url = window.APP_CONFIG.csvURL;
  const res = await fetch(url, { cache: 'no-cache' });
  const text = await res.text();
  const rows = parseCSV(text);
  state.data = toObjects(rows);
  state.byDay = {};
  for (const o of state.data){
    const d = parseInt(o['Day'],10);
    if (!isNaN(d)){ state.byDay[d] = o; }
  }
}

function pickToday(){ return 1; } // simple default

function pill(text){ const span=document.createElement('span'); span.className='pill'; span.textContent=text; return span; }
function formatTime(s){ const m=Math.floor(s/60).toString().padStart(2,'0'); const r=Math.floor(s%60).toString().padStart(2,'0'); return `${m}:${r}`; }

function renderDay(day){
  const o = state.byDay[day];
  const out = document.getElementById('workout');
  out.innerHTML = '';
  document.getElementById('day-input').value = day;

  if (!o){ out.innerHTML = `<div class="card"><p>No data for day ${day}. Check your sheet or try Refresh.</p></div>`; return; }

  const header = document.createElement('div');
  header.className = 'workout-header';
  header.innerHTML = `<div><h2>${o['Title']||('Day '+day)}</h2><p class="muted">${o['Phase']||''}</p></div>`;
  out.appendChild(header);

  const drills = [1,2,3,4].map(i => ({
    name: o[`Drill ${i} Name`],
    gif: o[`Drill ${i} GIF URL`],
    mp4: o[`Drill ${i} MP4 URL`],
    sets: o[`Drill ${i} Sets`],
    reps: o[`Drill ${i} Reps/Time`],
    tutorial: o[`Drill ${i} Tutorial URL`] || ''
  })).filter(d => d.name);

  drills.forEach((d, idx) => {
    const card = document.createElement('article'); card.className = 'card drill';

    const media = document.createElement('div'); media.className = 'media';
    const img = document.createElement('img'); img.alt = d.name + ' demo'; img.loading='lazy'; img.src = d.gif || '';
    media.appendChild(img);
    const acts = document.createElement('div'); acts.className = 'actions';
    const watch = document.createElement('button'); watch.className='btn small'; watch.textContent='Watch video'; watch.addEventListener('click', () => openVideo(d.mp4));
    acts.appendChild(watch);
    if (d.tutorial){ const tut = document.createElement('a'); tut.href=d.tutorial; tut.target='_blank'; tut.rel='noopener'; tut.className='btn small'; tut.textContent='Full tutorial'; acts.appendChild(tut); }
    media.appendChild(acts);

    const content = document.createElement('div');
    const h2 = document.createElement('h2'); h2.textContent = d.name;
    const pills = document.createElement('div'); pills.className='pills';
    if (d.sets) pills.appendChild(pill(`${d.sets} sets`));
    if (d.reps) pills.appendChild(pill(`${d.reps}`));

    const controls = document.createElement('div'); controls.className='controls';
    const repsStr = (d.reps||'').toLowerCase();
    const isHold = /s$/.test(repsStr);
    const doneRow = document.createElement('label'); doneRow.className='checkbox';
    const doneCb = document.createElement('input'); doneCb.type='checkbox';
    const doneSpan = document.createElement('span'); doneSpan.textContent='Mark drill done';
    doneRow.append(doneCb, doneSpan);

    const key = `day${day}-drill${idx}`;
    const saveDrill = (obj) => { progress[key] = { ...(progress[key]||{}), ...obj }; saveProgress(progress); };
    const prev = progress[key] || {};
    doneCb.checked = !!prev.done;
    doneCb.addEventListener('change', () => saveDrill({done: doneCb.checked}));

    if (isHold){
      const t = document.createElement('div'); t.className='timer';
      const timeDisplay = document.createElement('span'); timeDisplay.className='time-display';
      const start = document.createElement('button'); start.className='btn'; start.textContent='Start';
      const pause = document.createElement('button'); pause.className='btn'; pause.textContent='Pause';
      const reset = document.createElement('button'); reset.className='btn'; reset.textContent='Reset';
      const setC = document.createElement('span'); setC.className='set-counter';

      const seconds = parseInt(repsStr,10) || 30;
      let remaining = prev.remaining ?? seconds;
      let currentSet = prev.currentSet ?? 1;
      let running=false, raf=0, lastTs=0;

      timeDisplay.textContent = formatTime(remaining);
      setC.textContent = `Set ${currentSet} / ${(parseInt(d.sets,10)||1)}`;

      function tick(ts){
        if (!running) return;
        if (!lastTs) lastTs = ts;
        const delta = (ts - lastTs)/1000; lastTs = ts;
        remaining = Math.max(0, remaining - delta);
        timeDisplay.textContent = formatTime(remaining);
        if (remaining <= 0){
          if (navigator.vibrate) navigator.vibrate([80,40,80]);
          const totalSets = parseInt(d.sets,10) || 1;
          if (currentSet < totalSets){ currentSet++; remaining = seconds; setC.textContent = `Set ${currentSet} / ${totalSets}`; }
          else { running=false; timeDisplay.textContent='Done'; doneCb.checked=true; }
        }
        saveDrill({remaining, currentSet, done: doneCb.checked});
        raf = requestAnimationFrame(tick);
      }

      start.addEventListener('click', ()=>{ if (running) return; running=true; lastTs=0; raf=requestAnimationFrame(tick); });
      pause.addEventListener('click', ()=>{ running=false; cancelAnimationFrame(raf); saveDrill({remaining, currentSet}); });
      reset.addEventListener('click', ()=>{ running=false; cancelAnimationFrame(raf); remaining=seconds; currentSet=1; lastTs=0; timeDisplay.textContent=formatTime(remaining); setC.textContent=`Set ${currentSet} / ${(parseInt(d.sets,10)||1)}`; saveDrill({remaining, currentSet, done:false}); doneCb.checked=false; });

      t.append(timeDisplay, start, pause, reset, setC);
      controls.appendChild(t);
    } else {
      const r = document.createElement('div'); r.className='reps';
      const minus=document.createElement('button'); minus.className='btn'; minus.textContent='−';
      const input=document.createElement('input'); input.type='number'; input.min='0'; input.step='1'; input.className='reps-input';
      const plus=document.createElement('button'); plus.className='btn'; plus.textContent='+';
      const setDone=document.createElement('button'); setDone.className='btn'; setDone.textContent='Set done';
      const reset=document.createElement('button'); reset.className='btn'; reset.textContent='Reset';
      const setC=document.createElement('span'); setC.className='set-counter';

      let currentSet = prev.currentSet ?? 1;
      let repsCompleted = prev.repsCompleted ?? 0;
      input.value = repsCompleted;
      setC.textContent = `Set ${currentSet} / ${(parseInt(d.sets,10)||1)}`;

      const save = () => saveDrill({currentSet, repsCompleted, done: doneCb.checked});

      minus.addEventListener('click', ()=>{ input.stepDown(); repsCompleted=Math.max(0, Number(input.value)); save(); });
      plus.addEventListener('click', ()=>{ input.stepUp(); repsCompleted=Number(input.value); save(); });
      input.addEventListener('input', ()=>{ repsCompleted=Math.max(0, Number(input.value)); save(); });

      setDone.addEventListener('click', ()=>{
        const totalSets = parseInt(d.sets,10) || 1;
        if (currentSet < totalSets){ currentSet++; repsCompleted=0; input.value=0; setC.textContent = `Set ${currentSet} / ${totalSets}`; }
        else { doneCb.checked=true; }
        save();
      });
      reset.addEventListener('click', ()=>{ currentSet=1; repsCompleted=0; input.value=0; doneCb.checked=false; setC.textContent = `Set ${currentSet} / ${(parseInt(d.sets,10)||1)}`; save(); });

      r.append(minus, input, plus, setC, setDone, reset);
      controls.appendChild(r);
    }

    content.append(h2, pills, controls, doneRow);
    card.append(media, content);
    out.appendChild(card);
  });

  const cd = document.getElementById('complete-day');
  const dn = document.getElementById('day-notes');
  const dayKey = `day${day}-meta`;
  const meta = progress[dayKey] || {};
  cd.checked = !!meta.complete;
  dn.value = meta.notes || '';
  cd.addEventListener('change', ()=>{ progress[dayKey] = { ...(progress[dayKey]||{}), complete: cd.checked, notes: dn.value }; saveProgress(progress); });
  dn.addEventListener('input', ()=>{ progress[dayKey] = { ...(progress[dayKey]||{}), complete: cd.checked, notes: dn.value }; saveProgress(progress); });
}

function openVideo(url){
  if (!url){ alert('No video URL set for this drill.'); return; }
  const dlg = document.getElementById('video-dialog');
  const vid = document.getElementById('video-player');
  vid.src = url;
  dlg.showModal();
  dlg.addEventListener('close', ()=>{ vid.pause(); vid.src=''; }, { once:true });
}

async function init(){
  document.getElementById('refresh-btn').addEventListener('click', async ()=>{ await loadSheet(); renderDay(state.day); });
  document.getElementById('prev-btn').addEventListener('click', ()=>{ state.day = Math.max(1, state.day-1); renderDay(state.day); });
  document.getElementById('next-btn').addEventListener('click', ()=>{ state.day = state.day+1; renderDay(state.day); });
  document.getElementById('today-btn').addEventListener('click', ()=>{ state.day = pickToday(); renderDay(state.day); });
  document.getElementById('day-input').addEventListener('change', (e)=>{ const v = parseInt(e.target.value,10)||1; state.day=v; renderDay(state.day); });

  document.getElementById('export-data').addEventListener('click', (e)=>{
    e.preventDefault();
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'handstand-progress.json'; a.click(); URL.revokeObjectURL(url);
  });

  await loadSheet();
  state.day = pickToday();
  renderDay(state.day);
}
init();
