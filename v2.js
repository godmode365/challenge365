(() => {
  'use strict';
  window.onerror = function(message,source,line,column,error){
    try {
      let panel=document.getElementById('v2-diagnostic');
      if(!panel){panel=document.createElement('div');panel.id='v2-diagnostic';panel.setAttribute('role','alert');panel.style.cssText='position:fixed;left:6px;right:6px;bottom:76px;z-index:99999;padding:6px 8px;background:rgba(80,12,20,.92);color:#fff;font:11px/1.35 monospace;overflow-wrap:anywhere;pointer-events:none;';document.body.appendChild(panel);}
      panel.textContent='JS ERROR: '+String(error&&error.name||'Error')+' — '+String(message)+' ('+line+':'+column+')';
    } catch(_) {}
    return false;
  };
  const STORAGE_KEY = 'my-life-system-v2';
  const TASK_NAMES = ['Wake Up','No Phone 1 Hour','Workout','Clean Food','Water 8 Glass','Study Block 1','Study Block 2','Read / Skill','Journal','Clean Room','Prayer / Meditation','Sleep Early'];
  const VOICE_LINES = ['Super bro','Nice bro','Keep it'];
  let state = null;
  let activePage = 'home';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const todayKey = () => {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const makeDay = () => ({tasks:Array(12).fill(false),earnedTasks:Array(12).fill(false),water:0,earnedWater:0});
  const freshState = (name,password) => ({account:{name,password},remember:true,createdAt:todayKey(),totalXP:0,streak:0,lastPerfectDay:'',days:{[todayKey()]:makeDay()}});
  function loadAppState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && saved.account && saved.days ? saved : null;
    } catch (_) { return null; }
  }
  function saveAppState() {
    if (!state) return;
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); }
    catch (_) { showToast('Could not save on this device.'); }
  }
  function getDay() {
    const key = todayKey();
    if (!state.days[key]) state.days[key] = makeDay();
    const day = state.days[key];
    if (!Array.isArray(day.tasks)) day.tasks = Array(12).fill(false);
    if (!Array.isArray(day.earnedTasks)) day.earnedTasks = Array(12).fill(false);
    while (day.tasks.length < 12) day.tasks.push(false);
    while (day.earnedTasks.length < 12) day.earnedTasks.push(false);
    day.water = Math.max(0,Math.min(8,Number(day.water)||0));
    day.earnedWater = Math.max(0,Math.min(8,Number(day.earnedWater)||0));
    return day;
  }
  function showToast(message) {
    const region = $('.toast-region');
    if (!region) return;
    region.textContent = '';
    const toast = document.createElement('div');
    toast.textContent = message;
    Object.assign(toast.style,{padding:'10px 16px',border:'1px solid var(--line)',borderRadius:'30px',color:'var(--text)',background:'var(--surface2)',fontSize:'12px',boxShadow:'0 8px 28px rgba(0,0,0,.28)'});
    region.appendChild(toast);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.remove(),1800);
  }
  function speakCompletion() {
    if (!('speechSynthesis' in window)) return;
    const phrase = VOICE_LINES[Math.floor(Math.random()*VOICE_LINES.length)];
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(phrase);
      utterance.lang = 'en-IN'; utterance.rate = 1; utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch (_) { /* Speech support is optional. */ }
  }
  function showPage(pageName) {
    const allowed = ['home','tasks','progress','focus','profile'];
    if (!allowed.includes(pageName)) pageName = 'home';
    activePage = pageName;
    $$('[data-page]').forEach(page => {
      const active = page.dataset.page === pageName;
      page.classList.toggle('is-active',active); page.hidden = !active;
    });
    $$('[data-nav]').forEach(link => {
      const active = link.dataset.nav === pageName;
      link.classList.toggle('is-active',active);
      if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    });
    if (pageName === 'tasks') updateTaskFocus();
    if (pageName === 'home') updateDashboard();
  }
  function initNavigation() {
    document.addEventListener('click',event => {
      const nav = event.target.closest('[data-nav]');
      if (nav) { event.preventDefault(); showPage(nav.dataset.nav); return; }
      if (event.target.closest('.profile-shortcut')) showPage('profile');
    });
    window.addEventListener('hashchange',() => {
      const page = location.hash.replace('#','');
      if (page) showPage(page);
    });
  }
  function calculateScore() { return Math.round(getDay().tasks.filter(Boolean).length/12*100); }
  function calculateXP() { return Math.max(0,Number(state.totalXP)||0); }
  function calculateLevel() {
    const xp = calculateXP();
    return {level:Math.floor(xp/100)+1,progress:xp%100};
  }
  function calculateRank(level) {
    if (level >= 50) return 'Legend';
    if (level >= 25) return 'Elite';
    if (level >= 10) return 'Warrior';
    if (level >= 5) return 'Rising';
    return 'Starter';
  }
  function calculateStreak() { return Math.max(0,Number(state.streak)||0); }
  function updateDayCounter() {
    const start = new Date(state.createdAt+'T00:00:00');
    const now = new Date(todayKey()+'T00:00:00');
    const elapsed = Math.max(0,Math.floor((now-start)/86400000));
    const dayNumber = Math.min(365,elapsed+1);
    $$('.day-chip strong').forEach(node => node.textContent = String(dayNumber).padStart(2,'0'));
    $$('.date-label').forEach(node => {
      if (node.textContent.includes('DAY')) node.textContent = 'DAY '+String(dayNumber).padStart(2,'0')+' / 365';
    });
  }
  function updatePerfectDay() {
    const day = getDay(), key = todayKey();
    if (!day.tasks.every(Boolean) || state.lastPerfectDay === key) return;
    const previous = new Date(key+'T00:00:00');
    previous.setDate(previous.getDate()-1);
    const previousKey = [previous.getFullYear(),String(previous.getMonth()+1).padStart(2,'0'),String(previous.getDate()).padStart(2,'0')].join('-');
    state.streak = state.lastPerfectDay === previousKey ? calculateStreak()+1 : 1;
    state.lastPerfectDay = key;
  }
  function updateDashboard() {
    if (!state) return;
    const score = calculateScore(), xp = calculateXP(), level = calculateLevel();
    const scoreCard = $('.score-card');
    if (scoreCard) {
      const value = $('.stat-value',scoreCard), meter = $('.meter span',scoreCard);
      if (value) value.innerHTML = score+'<span class="stat-unit">/100</span>';
      if (meter) meter.style.width = score+'%';
    }
    const cards = $$('.stats-grid .stat-card');
    if (cards[1]) { const value = $('.stat-value',cards[1]); if (value) value.innerHTML = xp+' <span class="stat-unit">XP</span>'; }
    if (cards[2]) { const value = $('.stat-value',cards[2]); if (value) value.textContent = String(level.level).padStart(2,'0'); }
    if (cards[3]) { const value = $('.stat-value',cards[3]); if (value) value.textContent = calculateRank(level.level); }
    const streak = $('.streak-count strong');
    if (streak) streak.textContent = String(calculateStreak());
    const levelValue = $('.level-top > strong');
    if (levelValue) levelValue.innerHTML = level.progress+' <small>/ 100 XP</small>';
    const bar = $('.level-card .progress-track span');
    if (bar) bar.style.width = level.progress+'%';
    const foot = $$('.progress-foot span');
    if (foot[0]) foot[0].textContent = 'LEVEL '+String(level.level).padStart(2,'0');
    if (foot[1]) foot[1].textContent = 'LEVEL '+String(level.level+1).padStart(2,'0');
    updateDayCounter(); updateTaskRows(); updateWaterUI(); updateTaskFocus();
  }
  function updateTaskRows() {
    const day = getDay(), rows = $$('.task-row',$('#daily-task-list')||document);
    rows.forEach((row,index) => {
      const done = Boolean(day.tasks[index]);
      row.classList.toggle('is-complete',done);
      row.setAttribute('role','button'); row.setAttribute('tabindex','0'); row.setAttribute('aria-pressed',String(done));
      const check = $('.task-check',row);
      if (check) {
        check.textContent = done ? '✓' : '';
        check.style.borderColor = done ? 'var(--accent)' : '';
        check.style.background = done ? 'var(--soft)' : '';
        check.style.color = 'var(--accent)';
      }
      const name = $('.task-name',row);
      if (name) name.textContent = TASK_NAMES[index] || name.textContent;
      row.style.opacity = done ? '.68' : '1';
    });
    const counter = $('.task-total');
    if (counter) counter.textContent = day.tasks.filter(Boolean).length+' / 12';
  }
  function updateTaskFocus() {
    const day = getDay(), index = day.tasks.findIndex(done => !done);
    const focus = $('.focus-strip'), next = $('.next-task-card');
    if (focus) {
      const heading = $('.focus-copy h2',focus), desc = $('.focus-copy p',focus), marker = $('.focus-mark',focus);
      if (index < 0) {
        if (heading) heading.textContent = 'All tasks done';
        if (desc) desc.textContent = 'You completed all 12 tasks today.';
        if (marker) marker.textContent = '12/12';
      } else {
        if (heading) heading.textContent = TASK_NAMES[index];
        if (desc) desc.textContent = 'Your first unfinished task. Focus on this next.';
        if (marker) marker.textContent = String(index+1).padStart(2,'0');
      }
    }
    if (next) {
      const heading = $('h2',next), desc = $('p',next);
      if (index < 0) {
        if (heading) heading.textContent = 'All tasks done';
        if (desc) desc.textContent = 'You completed all 12 tasks today.';
      } else {
        if (heading) heading.textContent = 'NEXT TASK';
        if (desc) desc.textContent = TASK_NAMES[index];
      }
    }
  }
  function updateWaterUI() {
    const day = getDay(), card = $('.water-card');
    if (!card) return;
    const count = $('.water-head > strong',card);
    if (count) count.innerHTML = day.water+' <small>/ 8 glasses</small>';
    $$('.water-glasses span',card).forEach((glass,index) => {
      const filled = index < day.water;
      glass.classList.toggle('is-filled',filled);
      glass.setAttribute('role','button'); glass.setAttribute('tabindex','0'); glass.setAttribute('aria-pressed',String(filled));
      glass.style.color = filled ? 'var(--accent)' : '';
      glass.style.borderColor = filled ? 'var(--accent)' : '';
      glass.style.background = filled ? 'var(--soft)' : '';
      glass.textContent = filled ? '✓' : String(index+1).padStart(2,'0');
    });
  }
  function toggleTask(row) {
    const rows = $$('.task-row',$('#daily-task-list')||document), index = rows.indexOf(row);
    if (index < 0 || index >= 12) return;
    const day = getDay(), wasDone = Boolean(day.tasks[index]);
    day.tasks[index] = !wasDone;
    if (!wasDone) {
      if (!day.earnedTasks[index]) { day.earnedTasks[index] = true; state.totalXP = calculateXP()+10; }
      speakCompletion();
    }
    updatePerfectDay(); updateDashboard(); saveAppState();
  }
  function addWaterGlass(glass) {
    const glasses = $$('.water-glasses span'), index = glasses.indexOf(glass);
    if (index < 0) return;
    const day = getDay();
    if (index < day.water) { day.water = index; }
    else if (index === day.water && day.water < 8) {
      day.water += 1;
      if (day.earnedWater < day.water) { day.earnedWater += 1; state.totalXP = calculateXP()+1; }
      speakCompletion();
    } else return;
    updateDashboard(); saveAppState();
  }
  function initTasks() {
    document.addEventListener('click',event => {
      const row = event.target.closest('.task-row');
      if (row) { toggleTask(row); return; }
      const glass = event.target.closest('.water-glasses span');
      if (glass) addWaterGlass(glass);
    });
    document.addEventListener('keydown',event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const row = event.target.closest('.task-row'), glass = event.target.closest('.water-glasses span');
      if (!row && !glass) return;
      event.preventDefault();
      if (row) toggleTask(row); else addWaterGlass(glass);
    });
  }
  function initAuth() {
    const overlay = $('#auth-screen'), form = $('.auth-form'), tabs = $$('.auth-tabs button');
    let mode = 'login';
    tabs.forEach((tab,index) => tab.addEventListener('click',() => {
      mode = index === 1 ? 'create' : 'login';
      tabs.forEach((item,i) => item.classList.toggle('is-active',i===index));
      const button = $('.auth-submit');
      if (button) button.textContent = mode === 'create' ? 'Create account' : 'Continue';
    }));
    const submit = () => {
      const name = ($('#account-name')?.value||'').trim();
      const password = ($('#account-pin')?.value||'').trim();
      const remember = Boolean($('#remember-me')?.checked);
      if (!name || !/^\d{6}$/.test(password)) { showToast('Enter your name and a 6-digit password.'); return; }
      const existing = loadAppState();
      if (mode === 'create') {
        if (existing) { showToast('An account already exists on this device.'); return; }
        state = freshState(name,password);
      } else {
        if (!existing || existing.account.name !== name || existing.account.password !== password) { showToast('Account details do not match.'); return; }
        state = existing;
      }
      state.remember = remember; saveAppState();
      if (overlay) overlay.remove();
      updateDashboard(); showPage('home'); showToast('Welcome, '+name+'.');
    };
    if (form) form.addEventListener('submit',event => { event.preventDefault(); submit(); });
    const button = $('.auth-submit');
    if (button) button.addEventListener('click',submit);
    const saved = loadAppState();
    if (saved && saved.remember) {
      state = saved; if (overlay) overlay.remove();
      updateDashboard(); showPage('home');
    } else if (overlay) setOverlay(overlay,true);
  }
  function initCalendar() {
    const calendar = $('#year-calendar');
    if (!calendar || calendar.childElementCount) return;
    const fragment = document.createDocumentFragment();
    for (let day=1;day<=365;day+=1) {
      const cell = document.createElement('span');
      cell.dataset.day = String(day); cell.title = 'Day '+day;
      fragment.appendChild(cell);
    }
    calendar.appendChild(fragment);
  }

  const IMAGE_FILES = {'IMG1':'Meta_AI_981905867_2495280937881763_277011503396026654_n_20261224_135341.webp','IMG2':'Meta_AI_935258549_2192002538080318_2399514534915998293_n_20261224_135334.webp','IMG4':'Meta_AI_934716284_2454458411967767_6900474793277959294_n_20261224_135319.webp','IMG5':'Meta_AI_981607985_1685142331346096_1573296004665294258_n_20261224_135311.webp','IMG6':'Meta_AI_936119282_1159791746923529_2228319834758599313_n_20261224_135305.webp'};
  function setOverlay(overlay,open,display='flex'){
    if(!overlay)return;
    overlay.style.display=open?display:'none';
    overlay.style.pointerEvents=open?'auto':'none';
    overlay.setAttribute('aria-hidden',String(!open));
  }
  function safeInit(name,fn){
    try{fn();}
    catch(error){console.error('[v2] '+name+' init failed: '+(error&&error.name?error.name:'Error'),error);}
  }
  function initImages(){
    const viewer=$('#image-viewer');
    const content=viewer?$('.viewer-content',viewer):null;
    const close=viewer?$('button',viewer):null;
    $$('[data-image-slot]').forEach(slot=>{
      const img=$('img',slot);
      if(!img)return;
      const file=img.getAttribute('src')||'';
      let retries=0;
      img.onerror=()=>{
        if(retries<1&&file){retries+=1;img.src=file+'?retry='+retries;return;}
        const diagnostic=document.createElement('span');
        diagnostic.textContent=file||'Image failed to load';
        diagnostic.setAttribute('role','status');
        diagnostic.style.cssText='display:block;padding:8px;overflow-wrap:anywhere;font-size:10px;color:var(--muted,#aaa);';
        slot.replaceChildren(diagnostic);
      };
      slot.addEventListener('click',()=>{
        if(!content||!viewer||!img.naturalWidth)return;
        const full=img.cloneNode();full.loading='eager';content.replaceChildren(full);setOverlay(viewer,true);
      });
    });
    if(close&&viewer)close.addEventListener('click',()=>{setOverlay(viewer,false);if(content)content.replaceChildren();});
    if(viewer)viewer.addEventListener('click',e=>{if(e.target===viewer){setOverlay(viewer,false);if(content)content.replaceChildren();}});
  }
  function initIntro(){
    const overlay=$('#intro-screen'),video=$('#intro-video');
    if(!overlay||!video)return;
    const skip=$('.overlay-skip',overlay),mute=$('.intro-mute',overlay);
    let fallback=null;
    const close=()=>{try{video.pause();}catch(_){} overlay.remove();};
    const showFallback=(message)=>{
      video.style.display='none';
      if(!fallback){
        fallback=document.createElement('div');
        fallback.setAttribute('role','status');
        Object.assign(fallback.style,{position:'absolute',inset:'0',display:'grid',placeItems:'center',padding:'28px',textAlign:'center',color:'#fff',background:'#090b14',fontSize:'14px'});
        overlay.appendChild(fallback);
      }
      fallback.textContent=message;
    };
    const showPlayFallback=()=>{
      showFallback('Tap here to play the introduction');
      fallback.style.cursor='pointer';
      fallback.addEventListener('click',()=>{
        video.style.display='block';
        const attempt=video.play();
        if(attempt&&typeof attempt.then==='function')attempt.then(()=>fallback.remove()).catch(()=>showFallback('Introduction video could not play. Tap Skip to continue.'));
      },{once:true});
    };
    setOverlay(overlay,true);
    overlay.style.zIndex='75';
    video.muted=true;
    video.playsInline=true;
    video.setAttribute('playsinline','');
    video.setAttribute('muted','');
    video.setAttribute('autoplay','');
    if(skip){
      Object.assign(skip.style,{position:'absolute',top:'max(10px, env(safe-area-inset-top))',right:'10px',left:'auto',padding:'2px 3px',border:'0',background:'transparent',boxShadow:'none',color:'rgba(255,255,255,.78)',fontSize:'10px',lineHeight:'1',opacity:'.8'});
      skip.addEventListener('click',close,{once:true});
    }
    if(mute){
      Object.assign(mute.style,{position:'absolute',top:'max(10px, env(safe-area-inset-top))',right:'auto',left:'10px',bottom:'auto',padding:'2px 3px',border:'0',background:'transparent',boxShadow:'none',color:'rgba(255,255,255,.78)',fontSize:'13px',lineHeight:'1',opacity:'.8'});
      mute.addEventListener('click',()=>{
        video.muted=!video.muted;
        mute.textContent=video.muted?'♪':'♫';
        mute.setAttribute('aria-label',video.muted?'Unmute introduction video':'Mute introduction video');
      });
    }
    video.addEventListener('error',()=>showFallback('Introduction video is unavailable. Tap Skip to continue.'),{once:true});
    video.addEventListener('ended',close,{once:true});
    try{
      const attempt=video.play();
      if(attempt&&typeof attempt.catch==='function')attempt.catch(showPlayFallback);
    }catch(_){showPlayFallback();}
  }
  function initTimer(){const display=$('.timer-display'),toggle=$('#timer-toggle'),reset=$('#timer-reset');if(!display||!toggle||!reset)return;let remaining=1500,running=false,interval=null;const render=()=>{display.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');toggle.textContent=running?'Pause':'Start focus';};const stop=()=>{running=false;if(interval!==null)clearInterval(interval);interval=null;render();};toggle.addEventListener('click',()=>{if(running){stop();return;}if(remaining<=0)remaining=1500;running=true;render();interval=setInterval(()=>{remaining=Math.max(0,remaining-1);render();if(remaining===0){stop();showToast('Focus session complete.');}},1000);});reset.addEventListener('click',()=>{stop();remaining=1500;render();});$$('.timer-presets [data-minutes]').forEach(btn=>btn.addEventListener('click',()=>{stop();remaining=Number(btn.dataset.minutes)*60;$$('.timer-presets button').forEach(b=>b.classList.toggle('selected',b===btn));render();}));render();}
  function initThemes(){const key='my-life-system-theme',valid=['green','blue','purple','yellow'];let selected='blue';try{const saved=localStorage.getItem(key);if(valid.includes(saved))selected=saved;}catch(_){}const apply=name=>{selected=name;document.body.dataset.theme=name;$$('.theme-swatch').forEach(btn=>btn.classList.toggle('is-selected',btn.classList.contains('theme-'+name)));try{localStorage.setItem(key,name);}catch(_){}};$$('.theme-swatch').forEach(btn=>btn.addEventListener('click',()=>{const name=valid.find(n=>btn.classList.contains('theme-'+n));if(name)apply(name);}));apply(selected);}
  function launchConfetti(){
    let layer=$('.confetti-layer');
    if(!layer){layer=document.createElement('div');layer.className='confetti-layer';layer.setAttribute('aria-hidden','true');document.body.appendChild(layer);}
    layer.replaceChildren();
    for(let i=0;i<46;i++){
      const piece=document.createElement('i');piece.className='confetti-piece';
      piece.style.left=(Math.random()*100)+'%';
      piece.style.setProperty('--drift',((Math.random()-.5)*180)+'px');
      piece.style.animationDelay=(Math.random()*.28)+'s';
      piece.style.background=['#ffcf70','#7de3c0','#91a4ff','#f28ac7','#ffffff'][i%5];
      layer.appendChild(piece);
    }
    window.setTimeout(()=>{if(layer&&layer.isConnected)layer.remove();},1900);
  }
  function initMaths(){
    const q=$('#math-question'),a=$('#math-answer'),feedback=$('#math-feedback'),check=$('#math-check');
    if(!q||!a||!feedback||!check)return;
    let answer=20,solved=false;
    const next=()=>{const x=10+Math.floor(Math.random()*40),y=5+Math.floor(Math.random()*35);answer=x+y;solved=false;q.textContent=x+' + '+y+' = ?';a.value='';feedback.textContent='Solve to warm up your focus.';};
    $('#math-new')?.addEventListener('click',next);
    check.addEventListener('click',()=>{
      if(!a.value){feedback.textContent='Enter your answer first.';return;}
      if(Number(a.value)===answer){feedback.textContent='Correct. Nice work!';if(!solved){solved=true;launchConfetti();}}
      else feedback.textContent='Not quite. Try again.';
    });
    a.addEventListener('keydown',event=>{if(event.key==='Enter')check.click();});
    next();
  }
  function initSecret(){
    const trigger=$('#secret-rank-trigger'),overlay=$('#secret-screen'),panel=$('#secret-pin-panel'),gallery=$('#secret-gallery');
    const input=$('#secret-pin-input'),submit=$('#secret-pin-submit'),title=$('#secret-pin-title'),feedback=$('#secret-pin-feedback');
    const close=$('#secret-close'),key='my-life-secret-pin-v1';
    if(!trigger||!overlay||!panel||!gallery||!input||!submit)return;
    let holdTimer=null,opened=false,mode='create';
    const cancelHold=()=>{if(holdTimer!==null){clearTimeout(holdTimer);holdTimer=null;}};
    const open=()=>{
      if(opened)return;opened=true;
      const hasPin=Boolean(localStorage.getItem(key));mode=hasPin?'verify':'create';
      panel.hidden=false;gallery.hidden=true;input.value='';feedback.textContent='';
      title.textContent=hasPin?'Enter PIN':'Create PIN';submit.textContent=hasPin?'Unlock':'Save PIN';
      setOverlay(overlay,true);input.focus();
    };
    const startHold=event=>{if(event&&event.button!==undefined&&event.button!==0)return;cancelHold();holdTimer=window.setTimeout(open,2000);};
    trigger.addEventListener('pointerdown',startHold);
    ['pointerup','pointerleave','pointercancel','contextmenu'].forEach(type=>trigger.addEventListener(type,event=>{cancelHold();if(type==='contextmenu')event.preventDefault();}));
    trigger.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();startHold({});}});
    trigger.addEventListener('keyup',cancelHold);
    submit.addEventListener('click',()=>{
      const pin=input.value.trim();
      if(!/^\d{4,8}$/.test(pin)){feedback.textContent='Use 4–8 digits.';return;}
      if(mode==='create'){
        try{localStorage.setItem(key,pin);}catch(_){feedback.textContent='PIN could not be saved on this device.';return;}
        mode='confirm';title.textContent='Confirm PIN';submit.textContent='Confirm';input.value='';feedback.textContent='Enter the same PIN again.';return;
      }
      if(mode==='confirm'){
        if(pin!==localStorage.getItem(key)){feedback.textContent='PINs do not match.';input.value='';return;}
        panel.hidden=true;gallery.hidden=false;feedback.textContent='';mode='unlocked';return;
      }
      if(pin===localStorage.getItem(key)){panel.hidden=true;gallery.hidden=false;feedback.textContent='';}
      else{feedback.textContent='Incorrect PIN.';input.value='';}
    });
    input.addEventListener('keydown',event=>{if(event.key==='Enter')submit.click();});
    close?.addEventListener('click',()=>{opened=false;cancelHold();setOverlay(overlay,false);});
    overlay.addEventListener('click',event=>{if(event.target===overlay){opened=false;setOverlay(overlay,false);}});
  }
  function initBoss(){
    const overlay=$('#boss-screen'),video=$('#boss-video'),source=video?$('source',video):null;
    const launch=$('#boss-launch'),skip=overlay?$('.overlay-skip',overlay):null,mute=overlay?$('.overlay-mute',overlay):null;
    const quote=$('#boss-quote'),close=$('#boss-close');
    if(!overlay||!video||!source||!launch||!quote)return;
    const clips=['Meta_AI_boss-1_20261223_163420.mp4','Meta_AI_boss-2_20261223_163427.mp4','Meta_AI_boss-3_20261223_163440.mp4','Meta_AI_boss-4_20261223_163446.mp4'];
    let index=0;
    const showQuote=()=>{try{video.pause();}catch(_){}video.style.display='none';quote.hidden=false;if(skip)skip.hidden=true;if(mute)mute.hidden=true;if(close)close.hidden=false;};
    const playCurrent=()=>{source.src=clips[index];video.style.display='block';quote.hidden=true;if(close)close.hidden=true;video.load();const p=video.play();if(p&&p.catch)p.catch(showQuote);};
    const finish=()=>{index=clips.length-1;showQuote();};
    launch.addEventListener('click',()=>{index=0;setOverlay(overlay,true);if(skip)skip.hidden=false;if(mute)mute.hidden=false;video.muted=true;playCurrent();});
    video.addEventListener('ended',()=>{index+=1;if(index<clips.length)playCurrent();else showQuote();});
    video.addEventListener('error',()=>{if(index<clips.length-1){index+=1;playCurrent();}else showQuote();});
    skip?.addEventListener('click',finish);
    mute?.addEventListener('click',()=>{video.muted=!video.muted;mute.textContent=video.muted?'♪':'♫';mute.setAttribute('aria-label',video.muted?'Unmute boss videos':'Mute boss videos');});
    close?.addEventListener('click',()=>{try{video.pause();}catch(_){}setOverlay(overlay,false);});
  }
  function initMusic(){const audio=$('#focus-audio'),track=$('#music-track'),toggle=$('#music-toggle');if(!audio||!track||!toggle)return;const setTrack=()=>{audio.pause();audio.src=track.value;toggle.textContent='Play music';};track.addEventListener('change',setTrack);toggle.addEventListener('click',async()=>{if(!audio.src||!audio.src.endsWith(track.value))setTrack();if(!audio.paused){audio.pause();toggle.textContent='Play music';}else{try{await audio.play();toggle.textContent='Pause music';}catch(_){showToast('Music could not play on this device.');}}});audio.addEventListener('ended',()=>{toggle.textContent='Play music';});setTrack();}
  function initApp() {
    if (document.documentElement.dataset.v2Initialized === 'true') return;
    document.documentElement.dataset.v2Initialized = 'true';
    $$('.screen-overlay,.auth-overlay,.secret-overlay,#image-viewer').forEach(overlay=>setOverlay(overlay,false));
    safeInit('intro',initIntro);
    safeInit('navigation',initNavigation);
    safeInit('tasks',initTasks);
    safeInit('calendar',initCalendar);
    safeInit('auth',initAuth);
    safeInit('images',initImages);
    safeInit('timer',initTimer);
    safeInit('themes',initThemes);
    safeInit('maths',initMaths);
    safeInit('music',initMusic);
    safeInit('secret',initSecret);
    safeInit('boss',initBoss);
    if (state) { updateDashboard(); showPage('home'); }
    const initial = location.hash.replace('#','');
    if (state && initial) showPage(initial);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initApp,{once:true});
  else initApp();
})();