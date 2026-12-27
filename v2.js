(() => {
  'use strict';
  window.onerror = function(message,source,line,column,error){
    console.error('[MY LIFE SYSTEM] JavaScript error:',message,'at',source+':'+line+':'+column,error||'');
    return false;
  };
  const STORAGE_KEY = 'my-life-system-v2';
  const TASK_NAMES = ['Wake Up','No Phone 1 Hour','Workout','Clean Food','Water 8 Glass','Study Block 1','Study Block 2','Read / Skill','Journal','Clean Room','Prayer / Meditation','Sleep Early'];
  const VOICE_LINES = ['Super bro','Nice bro','Keep it'];
  let state = null;
  let activePage = 'home';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  let deferredInstallPrompt = null;
  let installButton = null;
  let installStatus = null;
  let installClickBound = false;
  const isStandaloneApp = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function refreshInstallButton() {
    if (!installButton) return;
    const installed = isStandaloneApp();
    installButton.hidden = installed;
    installButton.style.display = installed ? 'none' : '';
    if (installStatus && !installed && deferredInstallPrompt) {
      installStatus.textContent = 'Ready to install on this device.';
    } else if (installStatus && installed) {
      installStatus.textContent = 'Already installed.';
    }
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    refreshInstallButton();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installButton) { installButton.hidden = true; installButton.style.display = 'none'; }
    refreshInstallButton();
  });
  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  if (standaloneQuery.addEventListener) standaloneQuery.addEventListener('change', refreshInstallButton);
  else if (standaloneQuery.addListener) standaloneQuery.addListener(refreshInstallButton);
  const todayKey = () => {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const makeDay = () => ({tasks:Array(12).fill(false),earnedTasks:Array(12).fill(false),water:0,earnedWater:0,completed:false,completedPercentage:null,closed:false});
  const freshState = (name,password) => ({account:{name,password},remember:true,createdAt:todayKey(),totalXP:0,streak:0,lastPerfectDay:'',days:{[todayKey()]:makeDay()}});
  function normalizeArray(value) {
    if (Array.isArray(value)) return value;
    if (value == null) return [];
    if (typeof value === 'string') return value ? [value] : [];
    try { return Array.from(value); } catch (_) { return [value]; }
  }
  function normalizeAppState(saved) {
    if (!saved || !saved.account || !saved.days || typeof saved.days !== 'object' || Array.isArray(saved.days)) return null;
    Object.keys(saved.days).forEach(key => {
      const day = saved.days[key];
      if (!day || typeof day !== 'object' || Array.isArray(day)) { saved.days[key] = makeDay(); return; }
      day.tasks = normalizeArray(day.tasks).slice(0,12).map(value => value === true || value === 1 || value === 'true');
      day.earnedTasks = normalizeArray(day.earnedTasks).slice(0,12).map(value => value === true || value === 1 || value === 'true');
      while (day.tasks.length < 12) day.tasks.push(false);
      while (day.earnedTasks.length < 12) day.earnedTasks.push(false);
      day.water = Math.max(0,Math.min(8,Number(day.water)||0));
      day.earnedWater = Math.max(0,Math.min(8,Number(day.earnedWater)||0));
    });
    ['tabs','glasses','tasks','water'].forEach(key => {
      if (Object.prototype.hasOwnProperty.call(saved,key)) saved[key] = normalizeArray(saved[key]);
    });
    return saved;
  }
  function loadAppState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return normalizeAppState(saved);
    } catch (_) { return null; }
  }
  function saveAppState() {
    if (!state) return;
    try { state.xpHistory=state.xpHistory||{};state.xpHistory[todayKey()]=Math.max(0,Number(state.totalXP)||0);localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); }
    catch (_) { showToast('Could not save on this device.'); }
    scheduleLeaderboardSync();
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
    day.completed = Boolean(day.completed);day.closed = Boolean(day.closed);
    if(day.completedPercentage!==null&&day.completedPercentage!==undefined)day.completedPercentage=Math.max(0,Math.min(100,Number(day.completedPercentage)||0));
    return day;
  }
  let midnightCloseTimer=null;
  function closeExpiredDays(){if(!state||!state.days)return;const today=todayKey();let changed=false;Object.entries(state.days).forEach(([key,day])=>{if(key<today&&!day.completed&&!day.closed){day.closed=true;day.closedAt=Date.now();changed=true;}});if(changed)saveAppState();}
  function scheduleDayClose(){if(midnightCloseTimer!==null)clearTimeout(midnightCloseTimer);if(!state)return;closeExpiredDays();const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,1);midnightCloseTimer=setTimeout(()=>{closeExpiredDays();scheduleDayClose();},Math.max(1000,next.getTime()-now.getTime()));}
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
    document.body.classList.toggle('profile-active',pageName==='profile');
    const completeButton=$('#complete-day-button');if(completeButton)completeButton.hidden=pageName!=='tasks';
    document.querySelectorAll('[data-page]').forEach(page => {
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
      if (event.target.closest('#profile-chat-open')) { const chat=$('#profile-chat-screen'); if(chat)chat.hidden=false; }
      if (event.target.closest('#profile-chat-close')) { const chat=$('#profile-chat-screen'); if(chat)chat.hidden=true; showPage('profile'); }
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
    const profileDay=$('#profile-day-text'); if(profileDay) profileDay.textContent='Day '+dayNumber+' of becoming more consistent.';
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
    updateDayCounter(); updateTaskRows(); updateWaterUI(); updateTaskFocus(); renderProgress(); updateProfileIdentity();
  }
  function updateTaskRows() {
    const day = getDay(), rows = $$('.task-row',$('#daily-task-list')||document);
    rows.forEach((row,index) => {
      const done = Boolean(day.tasks[index]);const locked=Boolean(day.completed||day.closed);row.classList.toggle('is-locked',locked);row.setAttribute('aria-disabled',String(locked));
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
    const day = getDay();if(day.completed||day.closed){showToast('Today\'s tasks are locked.');return;}
    const wasDone = Boolean(day.tasks[index]);
    day.tasks[index] = !wasDone;
    const justCompleted = !wasDone && day.tasks.every(Boolean);
    if (!wasDone) {
      if (!day.earnedTasks[index]) { day.earnedTasks[index] = true; state.totalXP = calculateXP()+10; }
      speakCompletion();
    }
    updatePerfectDay();
    const awardNow = justCompleted && state.lastCelebratedDay !== todayKey();
    if (awardNow) state.lastCelebratedDay = todayKey();
    updateDashboard(); saveAppState();
    if (awardNow) playKeepOncePerDay('tasks');
  }
  function addWaterGlass(glass) {
    const glasses = $$('.water-glasses span'), index = glasses.indexOf(glass);
    if (index < 0) return;
    const day = getDay();if(day.completed||day.closed){showToast('Today\'s tasks are locked.');return;}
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
      state.remember = remember; saveAppState(); initWeeklyReview();closeExpiredDays();scheduleDayClose();
      if (overlay) setOverlay(overlay,false);
      updateDashboard(); showPage('home'); showToast('Welcome, '+name+'.');
    };
    if (form) form.addEventListener('submit',event => { event.preventDefault(); submit(); });
    const button = $('.auth-submit');
    if (button) button.addEventListener('click',submit);
    document.addEventListener('app:logout',()=>{
      if(state){state.remember=false;saveAppState();}
      state=null;mode='login';
      tabs.forEach((tab,index)=>tab.classList.toggle('is-active',index===0));
      const button=$('.auth-submit');if(button)button.textContent='Continue';
      const name=$('#account-name'),password=$('#account-pin'),rememberBox=$('#remember-me');
      if(name)name.value='';if(password)password.value='';if(rememberBox)rememberBox.checked=false;
      setOverlay(overlay,true);showToast('Logged out. Your data will stay safe.');
    });
    const saved = loadAppState();
    if (saved && saved.remember) {
      state = saved; if (overlay) setOverlay(overlay,false);
      initWeeklyReview(); updateDashboard(); showPage('home');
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
    const viewer=$('#image-viewer'),content=viewer?$('.viewer-content',viewer):null,close=viewer?$('button',viewer):null;
    $$('[data-image-slot]').forEach(slot=>{
      if(slot.closest('#boss-screen'))return;
      const img=$('img',slot);if(!img)return;
      img.draggable=false;
      const file=img.getAttribute('src')||'';let retries=0;
      img.onerror=()=>{
        if(retries<1&&file){retries+=1;img.src=file+'?retry='+retries;return;}
        const diagnostic=document.createElement('span');diagnostic.textContent=file||'Image failed to load';
        diagnostic.setAttribute('role','status');
        diagnostic.style.cssText='display:block;padding:8px;overflow-wrap:anywhere;font-size:10px;color:var(--muted,#aaa);';
        slot.replaceChildren(diagnostic);
      };
      slot.addEventListener('click',()=>{
        if(!content||!viewer)return;
        const openViewer=()=>{
          if(!img.naturalWidth)return;
          const full=img.cloneNode();full.loading='eager';full.draggable=false;content.replaceChildren(full);setOverlay(viewer,true);
        };
        if(img.complete){openViewer();return;}
        img.loading='eager';
        img.addEventListener('load',openViewer,{once:true});
      });
    });
    document.addEventListener('contextmenu',event=>{
      if(event.target.closest('#boss-screen'))return;
      if(event.target.closest('img,[data-image-slot],#image-viewer'))event.preventDefault();
    });
    document.addEventListener('dragstart',event=>{
      if(!event.target.closest('#boss-screen')&&event.target.closest('img'))event.preventDefault();
    });
    if(close&&viewer)close.addEventListener('click',()=>{setOverlay(viewer,false);if(content)content.replaceChildren();});
    if(viewer)viewer.addEventListener('click',e=>{if(e.target===viewer){setOverlay(viewer,false);if(content)content.replaceChildren();}});
  }
  function initIntro(){
    const overlay=$('#intro-screen'),video=$('#intro-video');if(!overlay||!video)return;
    const skip=$('.overlay-skip',overlay),mute=$('.intro-mute',overlay),key='my-life-intro-seen-date-v1',today=todayKey();
    let playButton=overlay.querySelector('.intro-play-button'),started=false;
    const markSeen=()=>{try{localStorage.setItem(key,today);}catch(_){}};
    const close=()=>{markSeen();try{video.pause();}catch(_){}overlay.remove();};
    let seen='';try{seen=localStorage.getItem(key)||'';}catch(_){}
    const forceIntro=new URLSearchParams(location.search).get('intro')==='1';
    if(seen===today&&!forceIntro){overlay.remove();return;}
    setOverlay(overlay,true);overlay.style.zIndex='75';
    video.removeAttribute('autoplay');video.removeAttribute('muted');video.muted=true;
    video.playsInline=true;video.setAttribute('playsinline','');video.preload='metadata';
    if(!playButton){
      playButton=document.createElement('button');playButton.type='button';playButton.className='intro-play-button';
      playButton.setAttribute('aria-label','Play introduction with sound');playButton.textContent='▶';overlay.appendChild(playButton);
    }
    Object.assign(playButton.style,{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',width:'76px',height:'76px',border:'1px solid rgba(255,255,255,.32)',borderRadius:'50%',background:'rgba(255,255,255,.08)',backdropFilter:'blur(8px)',color:'#fff',fontSize:'34px',padding:'0',display:'grid',placeItems:'center',zIndex:'3'});
    if(skip){
      Object.assign(skip.style,{position:'absolute',top:'max(10px, env(safe-area-inset-top))',right:'10px',left:'auto',padding:'2px 3px',border:'0',background:'transparent',boxShadow:'none',color:'rgba(255,255,255,.78)',fontSize:'10px',lineHeight:'1',opacity:'.8'});
      skip.addEventListener('click',close,{once:true});
    }
    if(mute){
      Object.assign(mute.style,{position:'absolute',top:'max(10px, env(safe-area-inset-top))',right:'auto',left:'10px',bottom:'auto',padding:'2px 3px',border:'0',background:'transparent',boxShadow:'none',color:'rgba(255,255,255,.78)',fontSize:'13px',lineHeight:'1',opacity:'.8'});
      mute.textContent='♫';mute.addEventListener('click',()=>{
        video.muted=!video.muted;mute.textContent=video.muted?'♪':'♫';
        mute.setAttribute('aria-label',video.muted?'Unmute introduction video':'Mute introduction video');
      });
    }
    const showPlay=()=>{playButton.hidden=false;playButton.style.display='grid';};
    const hidePlay=()=>{playButton.hidden=true;playButton.style.display='none';};
    const failed=()=>{started=false;hidePlay();};
    video.addEventListener('error',failed);
    video.addEventListener('playing',()=>{started=true;markSeen();hidePlay();});
    video.addEventListener('pause',()=>{if(!video.ended){started=false;showPlay();}});
    video.addEventListener('ended',close,{once:true});
    playButton.addEventListener('click',async()=>{
      if(started)return;
      started=true;hidePlay();
      try{video.muted=false;video.volume=1;const result=video.play();if(result&&typeof result.then==='function')await result;markSeen();}
      catch(_){failed();}
    });
  }
  function initTimer(){const display=$('.timer-display'),toggle=$('#timer-toggle'),reset=$('#timer-reset');if(!display||!toggle||!reset)return;let remaining=1500,running=false,interval=null;const render=()=>{display.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');toggle.textContent=running?'Pause':'Start focus';};const stop=()=>{running=false;if(interval!==null)clearInterval(interval);interval=null;render();};toggle.addEventListener('click',()=>{if(running){stop();return;}if(remaining<=0)remaining=1500;running=true;render();interval=setInterval(()=>{remaining=Math.max(0,remaining-1);render();if(remaining===0){stop();showToast('Focus session complete.');}},1000);});reset.addEventListener('click',()=>{stop();remaining=1500;render();});$$('.timer-presets [data-minutes]').forEach(btn=>btn.addEventListener('click',()=>{stop();remaining=Number(btn.dataset.minutes)*60;$$('.timer-presets button').forEach(b=>b.classList.toggle('selected',b===btn));render();}));render();}
  function initThemes(){const key='my-life-system-theme',valid=['green','blue','purple','yellow'],colors={green:'#65d6a0',blue:'#8292ff',purple:'#bd91ff',yellow:'#e7c45f'};let selected='blue';try{const saved=localStorage.getItem(key);if(valid.includes(saved))selected=saved;}catch(_){}const apply=name=>{selected=name;document.body.dataset.theme=name;const meta=$('meta[name="theme-color"]');if(meta)meta.setAttribute('content',colors[name]);$('.theme-swatch').forEach(btn=>btn.classList.toggle('is-selected',btn.classList.contains('theme-'+name)));const summary=$('#profile-theme-summary');if(summary)summary.textContent=({green:'Green',blue:'Blue Violet',purple:'Purple',yellow:'Yellow'}[name]||name)+' · Selected theme';try{localStorage.setItem(key,name);}catch(_){}};$$('.theme-swatch').forEach(btn=>btn.addEventListener('click',()=>{const name=valid.find(n=>btn.classList.contains('theme-'+n));if(name)apply(name);}));apply(selected);}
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
    const overlay=$('#secret-screen'),panel=$('#secret-pin-panel'),gallery=$('#secret-gallery');
    const input=$('#secret-pin-input'),submit=$('#secret-pin-submit'),title=$('#secret-pin-title'),feedback=$('#secret-pin-feedback');
    const close=$('#secret-close'),key='my-life-secret-pin-v1',profile=$('[data-nav="profile"]');
    if(!profile||!overlay||!panel||!gallery||!input||!submit)return;
    let opened=false,mode='create',clicks=0,firstTap=0,resetTimer=null;
    const stopSecretVideos=()=>{
      gallery.querySelectorAll('video[data-secret-video]').forEach(video=>{
        try{video.pause();video.removeAttribute('src');video.load();}catch(_){}
        video.controls=false;
        const button=gallery.querySelector('[data-secret-play="'+video.dataset.secretVideo+'"]');
        if(button){button.hidden=false;button.textContent='Play';}
      });
    };
    const bindSecretVideos=()=>{
      const videos=Array.from(gallery.querySelectorAll('video[data-secret-video]'));
      videos.forEach(video=>{
        if(video.dataset.bound==='1')return;
        video.dataset.bound='1';
        const id=video.dataset.secretVideo;
        const button=gallery.querySelector('[data-secret-play="'+id+'"]');
        if(!button)return;
        video.preload='none';video.controls=false;video.autoplay=false;video.playsInline=true;
        button.addEventListener('click',()=>{
          videos.forEach(other=>{
            if(other!==video){other.pause();other.controls=false;other.removeAttribute('src');other.load();
              const otherButton=gallery.querySelector('[data-secret-play="'+other.dataset.secretVideo+'"]');
              if(otherButton){otherButton.hidden=false;otherButton.textContent='Play';}
            }
          });
          if(!video.getAttribute('src'))video.src=video.dataset.videoSrc;
          video.preload='none';video.controls=true;button.hidden=true;video.load();
          const attempt=video.play();
          if(attempt&&attempt.catch)attempt.catch(()=>{button.hidden=false;button.textContent='Tap to play';});
        });
        video.addEventListener('ended',()=>{button.hidden=false;button.textContent='Play';});
        video.addEventListener('error',()=>{button.hidden=false;button.textContent='Retry';feedback.textContent='This video is unavailable right now.';});
      });
    };
    const open=()=>{
      if(opened)return;opened=true;clicks=0;firstTap=0;clearTimeout(resetTimer);
      const hasPin=Boolean(localStorage.getItem(key));mode=hasPin?'verify':'create';
      stopSecretVideos();panel.hidden=false;gallery.hidden=true;input.value='';feedback.textContent='';
      title.textContent=hasPin?'Enter PIN':'Create PIN';submit.textContent=hasPin?'Unlock':'Save PIN';
      setOverlay(overlay,true);input.focus();
    };
    profile.addEventListener('click',()=>{
      const now=Date.now();
      if(!firstTap||now-firstTap>2000){firstTap=now;clicks=0;}
      clicks+=1;
      if(clicks>=4){open();return;}
      clearTimeout(resetTimer);resetTimer=setTimeout(()=>{clicks=0;firstTap=0;},Math.max(0,2000-(now-firstTap)));
    });
    bindSecretVideos();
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
    close?.addEventListener('click',()=>{stopSecretVideos();opened=false;setOverlay(overlay,false);});
    overlay.addEventListener('click',event=>{if(event.target===overlay){stopSecretVideos();opened=false;setOverlay(overlay,false);}});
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
  function initShareApp(){const button=$('#share-app-button');if(!button)return;button.addEventListener('click',async()=>{const data={title:'MY LIFE SYSTEM 365',text:'365 days. Build yourself.',url:'https://godmode365.github.io/challenge365/'};if(navigator.share){try{await navigator.share(data);return;}catch(error){if(error&&error.name==='AbortError')return;}}try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(data.url);}else{const field=document.createElement('textarea');field.value=data.url;field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();document.execCommand('copy');field.remove();}showToast('Link copied bro');}catch(_){showToast('Could not copy link.');}});}
  function initMusic(){const audio=$('#focus-audio'),track=$('#music-track'),toggle=$('#music-toggle');if(!audio||!track||!toggle)return;const stop=()=>{audio.pause();toggle.textContent='Play music';};track.addEventListener('change',()=>{stop();audio.removeAttribute('src');audio.load();});toggle.addEventListener('click',async()=>{if(!audio.paused){stop();return;}if(!audio.src||!audio.src.endsWith(track.value)){audio.src=track.value;audio.load();}try{await audio.play();toggle.textContent='Pause music';}catch(_){showToast('Music could not play on this device.');}});audio.addEventListener('ended',stop);}

  const DAY_MS=86400000,dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),dateFromKey=k=>new Date(k+'T00:00:00');
  function completedDays(){return Object.entries(state.days||{}).filter(([,d])=>Array.isArray(d.tasks)&&d.tasks.length===12&&d.tasks.every(Boolean)).map(([k])=>k).sort();}
  function dayIndex(k){return Math.floor((dateFromKey(k)-dateFromKey(state.createdAt||todayKey()))/DAY_MS)+1;}
  function xpEarnedOn(d){return (Array.isArray(d.earnedTasks)?d.earnedTasks.filter(Boolean).length:0)*10+Math.max(0,Math.min(8,Number(d.earnedWater)||0));}
  function renderCalendar(){const grid=$('#year-calendar');if(!grid||!state)return;const done=new Set(completedDays()),start=dateFromKey(state.createdAt||todayKey());grid.querySelectorAll('[data-day]').forEach(cell=>{const n=Number(cell.dataset.day),k=dateKey(new Date(start.getTime()+(n-1)*DAY_MS)),ok=done.has(k);cell.classList.toggle('is-complete',ok);cell.title='Day '+n+' · '+k+(ok?' · 12/12 complete':'');cell.setAttribute('aria-label',cell.title);});}
  function renderGraphs(){
    if(!state)return;const daily=$('[data-chart="daily-completion"]'),xp=$('[data-chart="cumulative-xp"]');if(!daily||!xp)return;
    const start=dateFromKey(state.createdAt||todayKey()),now=dateFromKey(todayKey()),count=Math.max(1,Math.min(365,Math.floor((now-start)/DAY_MS)+1));
    const last7=Array.from({length:7},(_,i)=>{const d=new Date(now.getTime()-(6-i)*DAY_MS),entry=state.days[dateKey(d)];return {label:['S','M','T','W','T','F','S'][d.getDay()],value:entry&&Array.isArray(entry.tasks)?Math.round(entry.tasks.filter(Boolean).length/12*100):0};});
    const svg=(arr,max)=>{const w=320,h=142,p=24,iw=w-p-8,ih=h-p-12,pts=arr.map((v,i)=>({x:p+(arr.length===1?iw/2:i*iw/(arr.length-1)),y:12+ih-(Math.max(0,Math.min(max,v.value))/max)*ih})),path=pts.map((v,i)=>(i?'L':'M')+v.x.toFixed(1)+' '+v.y.toFixed(1)).join(' '),grid=[0,.5,1].map(t=>'<line x1="'+p+'" y1="'+(12+ih*(1-t))+'" x2="'+(w-8)+'" y2="'+(12+ih*(1-t))+'" stroke="rgba(160,170,210,.16)" stroke-dasharray="3 4"/>').join(''),dots=pts.map((v,i)=>'<circle cx="'+v.x+'" cy="'+v.y+'" r="3" fill="var(--accent)"><title>'+arr[i].label+': '+Math.round(arr[i].value)+'</title></circle>').join(''),labels=pts.map((v,i)=>'<text class="graph-label" x="'+v.x+'" y="'+(h-5)+'" text-anchor="middle">'+arr[i].label+'</text>').join('');return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Progress graph">'+grid+'<path d="'+path+'" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'+dots+labels+'</svg>';};
    daily.innerHTML=svg(last7,100);
    const xpHist=state.xpHistory||{},pts=[];let earned=0;
    for(let n=1;n<=count;n++){const k=dateKey(new Date(start.getTime()+(n-1)*DAY_MS)),d=state.days[k];if(d)earned+=xpEarnedOn(d);const saved=Number(xpHist[k]);pts.push({label:n===1?'D1':n%30===0?'D'+n:'',value:Number.isFinite(saved)&&saved>=0?saved:earned});}
    const max=Math.max(1,Number(state.totalXP)||1);if(pts.length)pts[pts.length-1].value=max;
    const step=Math.max(1,Math.ceil(pts.length/7)),sample=pts.filter((v,i)=>i===0||i===pts.length-1||i%step===0);xp.innerHTML=svg(sample,max);
  }
  function renderBadges(){const n=completedDays().length;$$('[data-badge]').forEach(card=>{const need=Number(card.dataset.badge),ok=n>=need;card.classList.toggle('is-unlocked',ok);card.setAttribute('aria-label',card.querySelector('strong').textContent+(ok?' unlocked':' locked'));});}
  function weekKey(){const d=dateFromKey(todayKey());d.setDate(d.getDate()-(d.getDay()+6)%7);return dateKey(d);}
  let reviewBound=false;
  function refreshReview(){if(!state)return;const r=state.weeklyReviews||{},w=weekKey();[['review-wins','wins'],['review-learned','learned'],['review-focus','focus']].forEach(([id,k])=>{const e=$('#'+id);if(e)e.value=r[w]?.[k]||'';});}
  function initWeeklyReview(){if(!state||reviewBound)return;reviewBound=true;state.weeklyReviews=state.weeklyReviews||{};const w=weekKey();[['review-wins','wins'],['review-learned','learned'],['review-focus','focus']].forEach(([id,k])=>{const e=$('#'+id);if(!e)return;e.value=state.weeklyReviews[w]?.[k]||'';e.addEventListener('input',()=>{state.weeklyReviews[w]=state.weeklyReviews[w]||{};state.weeklyReviews[w][k]=e.value;saveAppState();});});}
  function makePoster(){
    const canvas=$('#progress-poster'),screen=$('#poster-screen'),ctx=canvas&&canvas.getContext('2d');
    if(!canvas||!screen||!ctx||!state)return;
    const W=1080,H=1920,day=Math.max(1,Math.min(365,dayIndex(todayKey()))),tasks=getDay().tasks.slice(0,12),
      done=tasks.filter(Boolean).length,score=Math.round(done/12*100),xp=calculateXP(),level=calculateLevel().level,streak=calculateStreak(),
      accent=getComputedStyle(document.body).getPropertyValue('--accent').trim()||'#8292ff',
      gold='#ffc64d',panel='#171e30',line='#35415e',muted='#a9b2c7',
      instagramId=getInstagramId(),
      labels=['🌅','🚫','💪','🍗','💧','📚','🧠','📖','📓','🧹','🙏','🌙'],
      focus=[5,6,7],discipline=[0,1,8,9,10,11],energy=[2,3,4],
      stars=ids=>Math.round(ids.filter(i=>tasks[i]).length/ids.length*5);
    const last7=Array.from({length:7},(_,i)=>{
      const d=new Date(Date.now()-(6-i)*86400000),k=dateKey(d),entry=state.days[k];
      return {label:String(d.getDate()),value:entry&&Array.isArray(entry.tasks)?Math.round(entry.tasks.filter(Boolean).length/12*100):0};
    });
    const goku=new Image();goku.crossOrigin='anonymous';goku.src='Meta_AI_936119282_1159791746923529_2228319834758599313_n_20261224_135305.webp';
    const round=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};
    const text=(s,x,y,font,color,align='left')=>{ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(s,x,y);};
    const panelBox=(x,y,w,h)=>{round(x,y,w,h,28);ctx.fillStyle=panel;ctx.fill();ctx.strokeStyle=line;ctx.lineWidth=2;ctx.stroke();};
    const draw=(includePhoto=true)=>{
      ctx.clearRect(0,0,W,H);
      const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#090e1b');bg.addColorStop(1,'#0d1222');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      ctx.save();ctx.strokeStyle='rgba(150,164,205,.12)';ctx.lineWidth=2;
      for(let r=125;r<430;r+=38){ctx.beginPath();ctx.arc(935,160,r,0,Math.PI*2);ctx.stroke();}ctx.restore();
      text('MY LIFE SYSTEM',540,116,'500 70px Arial','#f7f8ff','center');
      text('365',540,195,'700 82px Arial',gold,'center');ctx.fillStyle=gold;ctx.fillRect(420,222,240,4);
      text('DAY '+String(day).padStart(2,'0')+'  •  '+(done===12?'PERFECT DAY':'IN PROGRESS'),540,286,'600 34px Arial','#f8e6b0','center');
      panelBox(48,330,984,500);text('TODAY COMPLETED',88,390,'600 34px Arial',accent);
      tasks.forEach((ok,i)=>{
        const y=428+i*32.1;ctx.beginPath();ctx.arc(105,y-7,11,0,Math.PI*2);ctx.fillStyle=ok?'#20c66b':'rgba(160,170,195,.16)';ctx.fill();
        if(ok){ctx.strokeStyle='#071a12';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(99,y-7);ctx.lineTo(104,y-1);ctx.lineTo(113,y-14);ctx.stroke();}
        text(labels[i]+' '+TASK_NAMES[i],134,y,'500 22px Arial','#f1f3fb');text(ok?'DONE':'',970,y,'500 18px Arial','#35df87','right');
      });
      panelBox(48,850,984,355);text('PROGRESS',88,910,'600 34px Arial',accent);text(score+'%',970,925,'600 70px Arial','#f8f9ff','right');
      round(88,945,904,18,9);ctx.fillStyle='rgba(160,170,195,.17)';ctx.fill();if(score){round(88,945,904*score/100,18,9);ctx.fillStyle=accent;ctx.fill();}
      text('LAST 7 DAYS',88,1018,'500 18px Arial',muted);
      const baseY=1140,barW=48,gap=72,startX=205;
      last7.forEach((item,i)=>{const x=startX+i*(barW+gap),height=Math.max(item.value?8:3,item.value*1.1);text(item.value+'%',x+barW/2,baseY-height-12,'500 17px Arial','#dce2f5','center');round(x,baseY-height,barW,height,10);ctx.fillStyle=accent;ctx.fill();text(item.label,x+barW/2,1175,'500 17px Arial',muted,'center');});
      panelBox(48,1225,984,220);
      ctx.save();ctx.beginPath();ctx.arc(160,1335,74,0,Math.PI*2);ctx.clip();if(includePhoto&&goku.complete&&goku.naturalWidth){const s=Math.max(148/goku.width,148/goku.height);ctx.drawImage(goku,160-goku.width*s/2,1335-goku.height*s/2,goku.width*s,goku.height*s);}else{const glow=ctx.createRadialGradient(160,1335,8,160,1335,78);glow.addColorStop(0,accent);glow.addColorStop(1,'#171e30');ctx.fillStyle=glow;ctx.fillRect(86,1261,148,148);ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.beginPath();ctx.arc(160,1335,69,0,Math.PI*2);ctx.stroke();ctx.font='700 76px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.shadowColor=accent;ctx.shadowBlur=18;ctx.fillText('⚡',160,1335);}ctx.restore();
      text('See the bigger picture: control your response',600,1315,'italic 600 27px Arial','#fff5df','center');
      text('when pressure rises.',600,1355,'italic 600 27px Arial','#fff5df','center');text("TODAY'S MOTIVATION",600,1410,'500 18px Arial',accent,'center');
      panelBox(48,1470,984,300);text('MY IMPROVEMENT',88,1530,'600 34px Arial',accent);
      [['Focus',stars(focus)],['Discipline',stars(discipline)],['Energy',stars(energy)]].forEach((row,i)=>{const y=1600+i*62;text(row[0],100,y,'500 27px Arial','#e7eaf4');for(let s=1;s<=5;s++)text(s<=row[1]?'★':'☆',455+s*65,y+2,'500 34px Arial',s<=row[1]?gold:'#667087','center');});
      text(xp+' XP  •  LEVEL '+level+'  •  STREAK '+streak+'  •  '+instagramId,540,1840,'600 24px Arial','#e9edf8','center');
      text('ONE DAY AT A TIME',540,1885,'500 17px Arial','#a7afc2','center');
    };
    canvas.__redrawPosterWithoutPhoto=()=>{canvas.width=W;canvas.height=H;draw(false);};
    const show=()=>{try{draw(true);}catch(_){try{canvas.__redrawPosterWithoutPhoto();}catch(__){}}screen.hidden=false;screen.style.display='flex';};
    const fallback=()=>{try{draw(false);}catch(_){canvas.width=W;canvas.height=H;draw(false);}screen.hidden=false;screen.style.display='flex';};
    if(goku.complete){if(goku.naturalWidth)show();else fallback();}else{goku.onload=show;goku.onerror=fallback;}

  }
  const INSTAGRAM_ID_KEY='my-life-instagram-id-v1';
  function normalizeInstagramId(value){
    const clean=String(value??'').trim().replace(/\s+/g,'');
    if(!clean)return '';
    return clean.startsWith('@')?clean:'@'+clean;
  }
  function getInstagramId(){
    let saved='';
    try{
      saved=localStorage.getItem(INSTAGRAM_ID_KEY)||localStorage.getItem('my-life-system-instagram-id')||'';
      if(saved)localStorage.setItem(INSTAGRAM_ID_KEY,normalizeInstagramId(saved));
    }catch(_){}
    return normalizeInstagramId(saved);
  }
  function initPoster(){
    const instagramInput=$('#instagram-id-input');
    if(instagramInput){
      instagramInput.value=getInstagramId();
      const saveInstagramId=()=>{
        const normalized=normalizeInstagramId(instagramInput.value);
        instagramInput.value=normalized;
        try{localStorage.setItem(INSTAGRAM_ID_KEY,normalized);}catch(_){showToast('Instagram ID could not be saved on this device.');}
      };
      instagramInput.addEventListener('change',saveInstagramId);
      instagramInput.addEventListener('blur',saveInstagramId);
      instagramInput.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();saveInstagramId();instagramInput.blur();}});
    }
    const loading=$('#poster-loading'),countEl=$('#poster-loading-count'),bar=$('#poster-loading-bar'),energy=$('#poster-loading-energy');
    let loadingFrame=0;
    const hideLoading=()=>{if(loadingFrame)cancelAnimationFrame(loadingFrame);loadingFrame=0;if(loading){loading.hidden=true;loading.style.display='none';}};
    const showLoading=()=>{
      if(!loading||!countEl||!bar||!energy){makePoster();return;}
      hideLoading();loading.hidden=false;loading.style.display='flex';countEl.textContent='0';bar.style.width='0%';energy.textContent='TICK TICK TICK';
      const start=performance.now(),duration=3000;
      const tick=now=>{
        try{
          const progress=Math.min(1,(now-start)/duration),value=Math.min(100,Math.floor(progress*100));
          countEl.textContent=String(value);bar.style.width=value+'%';
          if(progress<1){loadingFrame=requestAnimationFrame(tick);return;}
          energy.textContent='FULL ENERGY';
          setTimeout(()=>{hideLoading();try{makePoster();}catch(_){hideLoading();showToast('Poster could not be created.');}},180);
        }catch(_){hideLoading();showToast('Poster could not be created.');}
      };
      loadingFrame=requestAnimationFrame(tick);
    };
    $('#poster-button')?.addEventListener('click',showLoading);
    $('#poster-close')?.addEventListener('click',()=>{$('#poster-screen').hidden=true;});
    const getPosterBlob=async canvas=>{
      try{
        const first=await new Promise((resolve,reject)=>{try{canvas.toBlob(blob=>resolve(blob),'image/png');}catch(error){reject(error);}});
        if(first)return first;
      }catch(error){
        if(error&&error.name==='SecurityError'){
          try{canvas.__redrawPosterWithoutPhoto?.();}catch(_){}
          try{const retry=await new Promise((resolve,reject)=>{try{canvas.toBlob(blob=>resolve(blob),'image/png');}catch(e){reject(e);}});if(retry)return retry;}catch(_){}
        }else throw error;
      }
      if(canvas.__redrawPosterWithoutPhoto){
        try{canvas.__redrawPosterWithoutPhoto();const clean=await new Promise((resolve,reject)=>{try{canvas.toBlob(blob=>resolve(blob),'image/png');}catch(error){reject(error);}});if(clean)return clean;}catch(_){}
      }
      throw new Error('Poster export failed');
    };
    const downloadBlob=blob=>{
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='my-life-system-progress.png';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    $('#poster-download')?.addEventListener('click',async()=>{
      const canvas=$('#progress-poster');if(!canvas)return;
      try{downloadBlob(await getPosterBlob(canvas));}
      catch(_){showToast('Poster export failed. Please try again.');}
    });
    $('#poster-share')?.addEventListener('click',async()=>{
      const canvas=$('#progress-poster');if(!canvas)return;
      try{
        const blob=await getPosterBlob(canvas),file=new File([blob],'my-life-system-progress.png',{type:'image/png'});
        if(navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share)await navigator.share({files:[file],title:'My Life System progress'});
        else{downloadBlob(blob);showToast('Sharing unavailable; poster downloaded.');}
      }catch(error){if(error.name!=='AbortError')showToast('Share unavailable. Try Download poster.');}
    });
  }
  function initBackupRestore(){
    const input=$('#restore-file');
    const backupKeys=['my-life-secret-pin-v1','my-life-instagram-id-v1','my-life-system-theme','my-life-intro-seen-date-v1'];
    $('#backup-button')?.addEventListener('click',()=>{
      if(!state)return;
      const savedSettings={};
      backupKeys.forEach(key=>{try{const value=localStorage.getItem(key);if(value!==null)savedSettings[key]=value;}catch(_){}});
      const payload={format:'my-life-system-backup',version:2,exportedAt:new Date().toISOString(),state,localStorage:savedSettings};
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='my-life-system-backup.json';a.style.display='none';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      showToast('Backup downloaded.');
    });
    $('#restore-button')?.addEventListener('click',()=>{if(input){input.value='';input.click();}});
    input?.addEventListener('change',async()=>{
      const file=input.files?.[0];if(!file)return;
      try{
        const payload=JSON.parse(await file.text());
        const restored=payload&&payload.format==='my-life-system-backup'?payload.state:payload;
        const valid=restored&&restored.account&&typeof restored.account.name==='string'&&typeof restored.account.password==='string'&&restored.days&&typeof restored.days==='object'&&Number.isFinite(Number(restored.totalXP))&&Number(restored.totalXP)>=0&&typeof restored.createdAt==='string'&&Object.values(restored.days).every(day=>day&&Array.isArray(day.tasks)&&day.tasks.length===12&&day.tasks.every(value=>typeof value==='boolean')&&Array.isArray(day.earnedTasks)&&day.earnedTasks.length===12);
        if(!valid){showToast('Invalid backup. Nothing changed.');return;}
        if(!confirm('Restore this backup and replace saved progress and backed-up settings on this device? This cannot be undone.'))return;
        state=restored;
        saveAppState();
        const settings=payload&&payload.format==='my-life-system-backup'&&payload.localStorage&&typeof payload.localStorage==='object'?payload.localStorage:{};
        backupKeys.forEach(key=>{if(Object.prototype.hasOwnProperty.call(settings,key)&&typeof settings[key]==='string'){try{localStorage.setItem(key,settings[key]);}catch(_){}}});
        const theme=localStorage.getItem('my-life-system-theme');
        if(['green','blue','purple','yellow'].includes(theme||'')){
          document.body.dataset.theme=theme;
          const themeColors={green:'#65d6a0',blue:'#8292ff',purple:'#bd91ff',yellow:'#e7c45f'};const themeMeta=$('meta[name="theme-color"]');if(themeMeta)themeMeta.setAttribute('content',themeColors[theme]);
          $$('.theme-swatch').forEach(button=>button.classList.toggle('is-selected',button.classList.contains('theme-'+theme)));
        }
        const instagram=$('#instagram-id-input');
        if(instagram)instagram.value=localStorage.getItem('my-life-instagram-id-v1')||'@itz_vicky_empire';
        refreshReview();updateDashboard();renderProgress();
        showToast('Backup restored.');
      }catch(_){showToast('Could not read backup. Nothing changed.');}
      finally{input.value='';}
    });
  }
  function renderProgress(){renderCalendar();renderGraphs();renderBadges();}
  function initInstall() {
    installButton = $('#install-button');
    installStatus = installButton ? $('small', installButton) : null;
    if (installButton && !installClickBound) {
      installClickBound = true;
      installButton.addEventListener('click', async () => {
        if (isStandaloneApp()) { refreshInstallButton(); return; }
        const promptEvent = deferredInstallPrompt;
        if (!promptEvent) {
          if (installStatus) installStatus.textContent = 'To install: open browser menu ⋮ → Add to Home screen (or Install app), then confirm.';
          return;
        }
        deferredInstallPrompt = null;
        try {
          await promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice && choice.outcome === 'accepted') {
            if (installStatus) installStatus.textContent = 'Installation accepted. Finish the browser confirmation if shown.';
            installButton.hidden = true;
            installButton.style.display = 'none';
          } else {
            if (installStatus) installStatus.textContent = 'Not installed. Use browser menu ⋮ → Add to Home screen.';
            refreshInstallButton();
          }
        } catch (_) {
          refreshInstallButton();
          if (installStatus) installStatus.textContent = 'Install prompt unavailable. Open browser menu ⋮ → Add to Home screen.';
        }
      });
    }
    refreshInstallButton();
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      const appBase = new URL('./', location.href);
      const workerUrl = new URL('sw.js', appBase);
      navigator.serviceWorker.register(workerUrl.href, {
        scope: appBase.pathname,
        updateViaCache: 'none'
      }).then(registration => {
        if (registration.waiting) registration.waiting.postMessage({type:'SKIP_WAITING'});
      }).catch(() => {
        if (installStatus) installStatus.textContent = 'Offline setup unavailable. Use browser menu ⋮ → Add to Home screen.';
      });
    }
  }

  function initVault(){
    const screen=$('#transformation-vault'),viewer=$('#vault-viewer'),gallery=$('#vault-gallery');
    const keepScreen=$('#keep-working-screen'),keepVideo=$('#keep-working-video'),keepSkip=$('#keep-working-skip'),keepPlay=$('#keep-working-play');
    const input=$('#vault-photo-input'),add=$('#vault-add-photo'),back=$('#vault-back');
    const viewerBack=$('#vault-viewer-back'),viewerHold=$('#vault-viewer-hold');
    const viewerImage=$('#vault-viewer-image'),viewerMeta=$('#vault-viewer-meta');
    const deleteButton=$('#vault-delete-photo'),compare=$('#vault-compare-open');
    const comparePanel=$('#vault-compare-panel'),compareClose=$('#vault-compare-close');
    const compareDay1=$('#vault-compare-day1'),compareToday=$('#vault-compare-today');
    const dayPill=$('.day-chip'),bottomNav=$('.bottom-nav');
    if(!screen||!viewer||!gallery||!input||!add||!dayPill)return;
    const DB_NAME='my-life-transformation-vault-v1',STORE='photos';
    let dbPromise=null,records=[],urls=[],activeRecord=null,uploadedThisVisit=false;
    let holdTimer=null,holdFrame=0,holdStart=0,holdPointer=null,holdComplete=false;
    let revealTimer=null,revealPointer=null;
    const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
    const dayNumber=()=>{const n=Number($('.day-chip strong')?.textContent);return Number.isFinite(n)&&n>0?n:1;};
    const openDB=()=>{
      if(dbPromise)return dbPromise;
      dbPromise=new Promise((resolve,reject)=>{
        if(!('indexedDB'in window)){reject(new Error('IndexedDB unavailable'));return;}
        const request=indexedDB.open(DB_NAME,1);
        request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'date'});};
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('Could not open photo storage'));
        request.onblocked=()=>reject(new Error('Photo storage is busy. Close other app tabs and retry.'));
      });
      return dbPromise;
    };
    const transact=(mode,action)=>openDB().then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let request;
      try{request=action(store);}catch(error){reject(error);return;}
      tx.oncomplete=()=>resolve(request?request.result:undefined);
      tx.onerror=()=>reject(tx.error||new Error('Photo storage failed'));
      tx.onabort=()=>reject(tx.error||new Error('Photo storage was cancelled'));
      if(request){request.onerror=()=>reject(request.error||new Error('Photo storage request failed'));}
    }));
    const readAll=()=>transact('readonly',store=>store.getAll()).then(items=>(items||[]).sort((a,b)=>a.date.localeCompare(b.date)));
    const revokeUrls=()=>{urls.forEach(url=>URL.revokeObjectURL(url));urls=[];};
    const makeUrl=blob=>{const url=URL.createObjectURL(blob);urls.push(url);return url;};
    const dateLabel=value=>{const parts=String(value||'').split('-');return parts.length===3?parts[2]+'/'+parts[1]+'/'+parts[0]:value;};
    const makeCard=(record,extraClass='')=>{
      const card=document.createElement('article');card.className='vault-photo-card '+extraClass;
      card.dataset.vaultDate=record.date;card.tabIndex=0;
      const image=document.createElement('img');image.src=makeUrl(record.blob);image.alt='Private workout photo from Day '+record.day;image.draggable=false;
      const actions=document.createElement('div');actions.className='vault-photo-actions';
      const eye=document.createElement('button');eye.type='button';eye.className='vault-photo-action vault-eye';eye.setAttribute('aria-label','Hold to reveal photo');eye.textContent='◎';
      const trash=document.createElement('button');trash.type='button';trash.className='vault-photo-action vault-trash';trash.setAttribute('aria-label','Delete photo');trash.textContent='♜';
      actions.append(eye,trash);
      const label=document.createElement('div');label.className='vault-photo-label';
      const strong=document.createElement('strong');strong.textContent='Day '+String(record.day).padStart(2,'0');
      const small=document.createElement('small');small.textContent=dateLabel(record.date);
      label.append(strong,small);card.append(image,actions,label);return card;
    };
    const render=()=>{
      revokeUrls();gallery.replaceChildren();
      if(!records.length){const empty=document.createElement('p');empty.className='vault-empty';empty.textContent='No photos yet. Add your first workout photo.';gallery.append(empty);}
      else records.slice().reverse().forEach(record=>gallery.append(makeCard(record)));
      if(add)add.textContent=records.some(record=>record.date===today())?'▣  Replace Today Photo':'▣  Add Today Photo';
      const first=records.find(record=>Number(record.day)===1),latest=records.find(record=>record.date===today());
      const canCompare=Boolean(first&&latest&&Number(latest.day)>=2);
      if(compare)compare.hidden=!canCompare;
      if(canCompare){
        if(compareDay1)compareDay1.src=makeUrl(first.blob);
        if(compareToday)compareToday.src=makeUrl(latest.blob);
      }else{
        if(compareDay1)compareDay1.removeAttribute('src');
        if(compareToday)compareToday.removeAttribute('src');
        if(comparePanel)comparePanel.hidden=true;
      }
    };
    const setReveal=(node,on)=>{if(node)node.classList.toggle('is-revealed',!!on);};
    const openViewer=record=>{
      activeRecord=record;viewerImage.src=makeUrl(record.blob);viewerImage.style.filter='none';viewerImage.style.transform='none';
      viewerMeta.textContent='DAY '+String(record.day).padStart(2,'0')+' · '+dateLabel(record.date);
      viewer.hidden=false;viewer.classList.add('is-clear-view');viewerHold.classList.add('is-revealed');setReveal(viewerHold,true);deleteButton.disabled=false;
    };
    const closeViewer=()=>{viewer.hidden=true;viewer.classList.remove('is-clear-view');activeRecord=null;setReveal(viewerHold,false);viewerHold.classList.remove('is-revealed');if(viewerImage){viewerImage.style.removeProperty('filter');viewerImage.style.removeProperty('transform');viewerImage.removeAttribute('src');}};
    const openVault=async()=>{
      if(!state){showToast('Please sign in to open your Vault.');return;}
      uploadedThisVisit=false;
      try{
        await openDB();records=await readAll();
        $('#vault-current-day').textContent=String(dayNumber()).padStart(2,'0');
        render();screen.hidden=false;screen.classList.add('is-open');
        if(bottomNav)bottomNav.style.display='none';
        document.body.classList.add('vault-open');
      }catch(error){showToast(error&&error.message?error.message:'Could not open private photo storage.');}
    };
    const markKeepPlayed=()=>{
      try{localStorage.setItem('mls-keep-working-played-date-v1',today());localStorage.removeItem('mls-vault-upload-date-v1');}catch(_){}
    };
    const finishKeep=()=>{
      markKeepPlayed();keepVideo.pause();keepVideo.removeAttribute('src');keepVideo.load();
      setOverlay(keepScreen,false);keepPlay.hidden=true;showPage('home');
    };
    const playKeep=()=>{
      keepScreen.hidden=false;setOverlay(keepScreen,true);
      keepVideo.pause();keepVideo.preload='none';keepVideo.src='keep-working-discipline.mp4';keepPlay.hidden=true;keepVideo.load();
      keepVideo.addEventListener('playing',markKeepPlayed,{once:true});
      const attempt=keepVideo.play();if(attempt&&attempt.catch)attempt.catch(()=>{keepPlay.hidden=false;});
    };
    keepVideo.addEventListener('ended',finishKeep);keepVideo.addEventListener('error',()=>{keepPlay.hidden=false;});
    keepSkip.addEventListener('click',finishKeep);
    keepPlay.addEventListener('click',()=>{keepPlay.hidden=true;const attempt=keepVideo.play();if(attempt&&attempt.catch)attempt.catch(()=>{keepPlay.hidden=false;});});
    const closeVault=()=>{
      let shouldPlay=uploadedThisVisit;try{
        const day=today(),pending=localStorage.getItem('mls-vault-upload-date-v1'),played=localStorage.getItem('mls-keep-working-played-date-v1');
        shouldPlay=(pending===day||uploadedThisVisit)&&played!==day;
      }catch(_){}
      uploadedThisVisit=false;closeViewer();screen.hidden=true;screen.classList.remove('is-open');document.body.classList.remove('vault-open');
      if(bottomNav)bottomNav.style.display='';if(comparePanel)comparePanel.hidden=true;revokeUrls();records=[];
      if(shouldPlay)playKeep();else showPage('home');
    };
    const compressPhoto=async file=>{
      if(!file||!file.type||!file.type.startsWith('image/'))throw new Error('Choose an image file.');
      let bitmap=null,source=null,width=0,height=0;
      if('createImageBitmap'in window){
        try{bitmap=await createImageBitmap(file);source=bitmap;width=bitmap.width;height=bitmap.height;}catch(_){}
      }
      if(!source){
        source=await new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Could not read this photo.'));};img.src=url;});
        width=source.naturalWidth;height=source.naturalHeight;
      }
      if(!width||!height)throw new Error('This photo could not be processed.');
      const scale=Math.min(1,1080/Math.max(width,height)),canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
      const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Photo compression is unavailable.');
      ctx.drawImage(source,0,0,canvas.width,canvas.height);if(bitmap)bitmap.close();
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not compress this photo.')),'image/jpeg',0.82));
      return blob;
    };
    const revealBind=(node,imageNode)=>{
      if(!node||node.dataset.vaultRevealBound==='1')return;node.dataset.vaultRevealBound='1';
      const start=event=>{
        if(event.button!==undefined&&event.button!==0)return;
        revealPointer=event.pointerId;clearTimeout(revealTimer);
        revealTimer=setTimeout(()=>{if(revealPointer===event.pointerId)setReveal(node,true);},420);
      };
      const end=event=>{
        if(revealPointer!==null&&event.pointerId!==undefined&&event.pointerId!==revealPointer)return;
        clearTimeout(revealTimer);revealTimer=null;revealPointer=null;setReveal(node,false);
      };
      node.addEventListener('pointerdown',start);node.addEventListener('pointerup',end);
      node.addEventListener('pointercancel',end);node.addEventListener('pointerleave',end);
      node.addEventListener('contextmenu',event=>event.preventDefault());
      if(imageNode)imageNode.draggable=false;
    };
    const holdStartEvent=event=>{
      if(event.button!==undefined&&event.button!==0)return;
      if(!event.isPrimary)return;
      holdPointer=event.pointerId;holdComplete=false;holdStart=performance.now();holdStartX=event.clientX;
      dayPill.classList.add('vault-hold-active');dayPill.style.setProperty('--vault-hold-progress','0%');
      const tick=now=>{
        if(holdPointer!==event.pointerId)return;
        const progress=Math.min(1,(now-holdStart)/900);
        dayPill.style.setProperty('--vault-hold-progress',(progress*100)+'%');
        if(progress>=1){holdComplete=true;cancelHold();try{navigator.vibrate?.(30);}catch(_){}openVault();}
        else holdFrame=requestAnimationFrame(tick);
      };
      holdFrame=requestAnimationFrame(tick);
    };
    const cancelHold=()=>{
      if(holdTimer!==null)clearTimeout(holdTimer);holdTimer=null;
      if(holdFrame)cancelAnimationFrame(holdFrame);holdFrame=0;
      holdPointer=null;dayPill.classList.remove('vault-hold-active');
      dayPill.style.setProperty('--vault-hold-progress','0%');
    };
    dayPill.addEventListener('pointerdown',holdStartEvent);
    dayPill.addEventListener('pointerup',cancelHold);
    dayPill.addEventListener('pointercancel',cancelHold);
    dayPill.addEventListener('lostpointercapture',cancelHold);
    let holdStartX=0,holdStartY=0;
    dayPill.addEventListener('pointerdown',event=>{holdStartX=event.clientX;holdStartY=event.clientY;});
    dayPill.addEventListener('pointermove',event=>{if(holdPointer!==null&&(Math.abs(event.clientX-holdStartX)>12||Math.abs(event.clientY-holdStartY)>12))cancelHold();});
    window.addEventListener('scroll',cancelHold,{passive:true});
    dayPill.addEventListener('contextmenu',event=>event.preventDefault());
    dayPill.addEventListener('selectstart',event=>event.preventDefault());
    add.addEventListener('click',async()=>{
      const existing=records.find(record=>record.date===today());
      if(existing&&!window.confirm('Replace today\'s photo? The previous photo will be replaced.'))return;
      input.value='';input.click();
    });
    input.addEventListener('change',async()=>{
      const file=input.files&&input.files[0];if(!file)return;
      try{
        const blob=await compressPhoto(file),date=today();
        const record={date,day:dayNumber(),blob,mime:'image/jpeg',updatedAt:Date.now()};
        await transact('readwrite',store=>store.put(record));
        records=await readAll();render();uploadedThisVisit=true;try{localStorage.setItem('mls-vault-upload-date-v1',date);}catch(_){}showToast('Today photo saved privately on this device.');
      }catch(error){showToast(error&&error.message?error.message:'Could not save this photo.');}
      finally{input.value='';}
    });
    const deletePhoto=async date=>{
      if(!window.confirm('Delete this workout photo permanently?'))return;
      try{await transact('readwrite',store=>store.delete(date));records=await readAll();render();showToast('Photo deleted.');}
      catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}
    };
    const onCardClick=event=>{
      const control=event.target.closest('button');if(control)return;
      const card=event.target.closest('[data-vault-date]');if(!card)return;
      const record=records.find(item=>item.date===card.dataset.vaultDate);if(record)openViewer(record);
    };
    const bindCardHolds=root=>{
      root.querySelectorAll('[data-vault-date]').forEach(card=>{
        if(card.dataset.vaultHoldBound==='1')return;card.dataset.vaultHoldBound='1';
        let timer=null,held=false,activeNode=null;
        const start=(event,node,delay)=>{
          if(event.button!==undefined&&event.button!==0)return;
          event.preventDefault();event.stopPropagation();held=false;activeNode=node;
          clearTimeout(timer);
          timer=setTimeout(()=>{held=true;setReveal(card,true);},delay);
        };
        const end=event=>{
          if(event){event.preventDefault();event.stopPropagation();}
          clearTimeout(timer);timer=null;if(held)setReveal(card,false);held=false;activeNode=null;
        };
        card.addEventListener('pointerdown',event=>{
          if(event.target.closest('button'))return;
          start(event,card,160);
        });
        card.querySelector('.vault-eye')?.addEventListener('pointerdown',event=>start(event,card,100));
        card.querySelector('.vault-eye')?.addEventListener('pointerup',end);
        card.querySelector('.vault-eye')?.addEventListener('pointercancel',end);
        card.querySelector('.vault-eye')?.addEventListener('pointerleave',end);
        card.querySelector('.vault-trash')?.addEventListener('click',event=>{
          event.preventDefault();event.stopPropagation();deletePhoto(card.dataset.vaultDate);
        });
        card.addEventListener('pointerup',end);card.addEventListener('pointercancel',end);card.addEventListener('pointerleave',end);
        card.addEventListener('contextmenu',event=>event.preventDefault());
      });
    };
    gallery.addEventListener('click',onCardClick);
    const observer=new MutationObserver(()=>bindCardHolds(gallery));
    observer.observe(gallery,{childList:true});
    revealBind(viewerHold,viewerImage);
    compare?.addEventListener('click',()=>{if(!compare.hidden&&comparePanel)comparePanel.hidden=false;});
    compareClose?.addEventListener('click',()=>{if(comparePanel)comparePanel.hidden=true;});
    comparePanel?.addEventListener('click',event=>{if(event.target===comparePanel)comparePanel.hidden=true;});
    viewerBack.addEventListener('click',closeViewer);
    deleteButton.addEventListener('click',async()=>{
      if(!activeRecord)return;
      if(!window.confirm('Delete this workout photo permanently?'))return;
      const date=activeRecord.date;
      try{await transact('readwrite',store=>store.delete(date));closeViewer();records=await readAll();render();showToast('Photo deleted.');}
      catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}
    });
    back.addEventListener('click',closeVault);
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(comparePanel&&!comparePanel.hidden)comparePanel.hidden=true;else if(!viewer.hidden)closeViewer();else if(!screen.hidden)closeVault();}});
  }
  function playDayVideo(file,returnPage,onPlaying){
    const screen=$('#day-video-screen'),video=$('#day-complete-video'),skip=$('#day-video-skip'),play=$('#day-video-play');
    if(!screen||!video||!skip||!play){showPage(returnPage||'tasks');return;}
    let finished=false;
    const finish=()=>{
      if(finished)return;finished=true;video.pause();video.removeAttribute('src');video.load();
      setOverlay(screen,false);screen.hidden=true;play.hidden=true;showPage(returnPage||'tasks');
    };
    skip.onclick=finish;video.onended=finish;video.onerror=()=>{play.hidden=false;};
    if(onPlaying)video.addEventListener('playing',onPlaying,{once:true});
    play.onclick=()=>{play.hidden=true;const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{play.hidden=false;});};
    document.addEventListener('keydown',function escapeVideo(event){if(event.key==='Escape'&&!screen.hidden){document.removeEventListener('keydown',escapeVideo);finish();}});
    video.pause();video.preload='none';video.src=file;screen.hidden=false;setOverlay(screen,true);play.hidden=true;video.load();
    const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{play.hidden=false;});
  }
  function playKeepOncePerDay(returnPage){
    const key='mls-keep-working-played-date-v1',today=todayKey();
    try{
      if(localStorage.getItem(key)===today){showPage(returnPage||'tasks');return;}
      // Mark before playback so Skip, an ended video, or a quick re-tick cannot replay it today.
      localStorage.setItem(key,today);
      localStorage.removeItem('mls-vault-upload-date-v1');
    }catch(_){}
    playDayVideo('keep-working-discipline.mp4',returnPage);
  }
  function initCompleteDay(){
    const trigger=$('#complete-day-button'),modal=$('#complete-day-confirm'),pct=$('#complete-day-percentage'),cancel=$('#complete-day-cancel'),accept=$('#complete-day-accept');
    if(!trigger||!modal||!pct||!cancel||!accept)return;
    const close=()=>{setOverlay(modal,false);modal.hidden=true;};
    const refreshGate=()=>{
      const locked=new Date().getHours()<18;
      trigger.disabled=locked;
      trigger.textContent=locked?'Complete Day opens after 6 PM':'Complete Day';
      trigger.setAttribute('aria-label',trigger.textContent);
    };
    refreshGate();window.setInterval(refreshGate,15000);
    trigger.addEventListener('click',()=>{
      refreshGate();
      const day=getDay();
      if(new Date().getHours()<18)return;
      if(day.completed||day.closed){showToast('Today is already closed.');return;}
      pct.textContent='Today completion: '+calculateScore()+'%';modal.hidden=false;setOverlay(modal,true);
    });
    cancel.addEventListener('click',close);
    accept.addEventListener('click',()=>{
      const day=getDay();if(day.completed||day.closed){close();return;}
      const score=calculateScore();day.completed=true;day.completedPercentage=score;day.completedAt=Date.now();
      saveAppState();updateDashboard();close();
      if(score<50)playDayVideo('devil-dialogue.mp4','tasks');
      else if(score===100)playKeepOncePerDay('tasks');
      else playDayVideo('award-chief-guest.mp4','tasks');
    });
  }
  function initLogout(){
    const button=$('#logout-button');
    if(!button)return;
    button.addEventListener('click',()=>{
      if(!window.confirm('Logout? Your data will stay safe.'))return;
      document.dispatchEvent(new Event('app:logout'));
    });
  }

  const LEADERBOARD_CONFIG={url:'https://zqohovwxmedccjqdsdeb.supabase.co',anonKey:'sb_publishable_M7BhEy6SjLQsiYphU32WpA_imK4D69Y'};
  const LEADERBOARD_ID_KEY='mls-leaderboard-player-id-v1';
  let leaderboardSyncTimer=null,leaderboardSyncInFlight=false,leaderboardLastSyncAt=0;
  function getLeaderboardPlayerId(){const name=String(state?.account?.name||'player').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'player';const id='mls-name-'+name.slice(0,48);try{localStorage.setItem(LEADERBOARD_ID_KEY,id);}catch(_){}return id;}
  function leaderboardDayNumber(){
    const start=new Date((state?.createdAt||todayKey())+'T00:00:00'),now=new Date(todayKey()+'T00:00:00');
    return Math.min(365,Math.max(1,Math.floor((now-start)/86400000)+1));
  }
  function leaderboardWeekXP(){
    let total=0;const today=new Date(todayKey()+'T00:00:00');
    for(let i=0;i<7;i++){const d=new Date(today);d.setDate(today.getDate()-i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const entry=state?.days?.[key];if(entry)total+=xpEarnedOn(entry);}
    return Math.max(0,total);
  }
  async function getLeaderboardAvatarData(){try{const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('mls-profile-photo-v1',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});let blob=null;if(db.objectStoreNames.contains('photos'))blob=await new Promise((resolve,reject)=>{const req=db.transaction('photos','readonly').objectStore('photos').get('avatar');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});db.close();if(!blob){const img=$('#profile-photo-preview');if(img?.src?.startsWith('blob:'))blob=await(await fetch(img.src)).blob();}if(!blob)return '';const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const side=Math.min(bitmap.width,bitmap.height),sx=(bitmap.width-side)/2,sy=(bitmap.height-side)/2;canvas.getContext('2d').drawImage(bitmap,sx,sy,side,side,0,0,128,128);bitmap.close();return canvas.toDataURL('image/jpeg',.62);}catch(_){return '';}}
  async function leaderboardPlayerPayload(){
    return {id:getLeaderboardPlayerId(),name:String(state?.account?.name||'').trim(),instagram:getInstagramId(),avatar:await getLeaderboardAvatarData(),xp:calculateXP(),streak:calculateStreak(),day:leaderboardDayNumber(),week_xp:leaderboardWeekXP(),updated_at:new Date().toISOString()};
  }
  async function upsertLeaderboardPlayer(){
    if(!state||!String(state.account?.name||'').trim())return false;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const payload=await leaderboardPlayerPayload();const response=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?on_conflict=id',{method:'POST',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(payload),signal:controller.signal});
      if(!response.ok)throw new Error('sync');await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?name=eq.'+encodeURIComponent(payload.name)+'&id=neq.'+encodeURIComponent(payload.id),{method:'DELETE',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,Prefer:'return=minimal'}});leaderboardLastSyncAt=Date.now();return true;
    }finally{clearTimeout(timer);}
  }
  function scheduleLeaderboardSync(){
    if(!state||localStorage.getItem('mls-leaderboard-joined')!=='1')return;
    if(leaderboardSyncTimer)clearTimeout(leaderboardSyncTimer);
    leaderboardSyncTimer=setTimeout(async()=>{if(leaderboardSyncInFlight||Date.now()-leaderboardLastSyncAt<5000)return;leaderboardSyncInFlight=true;try{await upsertLeaderboardPlayer();}catch(_){}finally{leaderboardSyncInFlight=false;}},1800);
  }
  function updateProfileIdentity(){
    if(!state)return;
    const name=String(state.account?.name||'Player').trim()||'Player',xp=calculateXP(),level=calculateLevel();
    const start=new Date((state.createdAt||todayKey())+'T00:00:00'),now=new Date(todayKey()+'T00:00:00');
    const dayNumber=Math.min(365,Math.max(1,Math.floor((now-start)/86400000)+1));
    const set=(id,value)=>{const node=$('#'+id);if(node)node.textContent=String(value);};
    set('profile-name',name);set('profile-photo-initial',Array.from(name)[0].toUpperCase());set('profile-level',level.level);
    set('profile-day-text','Day '+String(dayNumber).padStart(2,'0')+' - Beast Mode');set('profile-day-pill','DAY '+String(dayNumber).padStart(2,'0'));set('profile-streak',calculateStreak());
    set('profile-xp',xp.toLocaleString('en-IN'));set('profile-progress-label','Level '+level.level);set('profile-progress-value',level.progress);
    const fill=$('#profile-progress-fill');if(fill)fill.style.width=level.progress+'%';
    const instagram=$('#instagram-id-input'),summary=$('#profile-instagram-summary');
    if(summary)summary.textContent=(instagram&&instagram.value.trim())||getInstagramId()||'Add your Instagram ID';
  }
  function initProfilePhoto(){
    const button=$('#profile-photo-button'),input=$('#profile-photo-input'),preview=$('#profile-photo-preview'),initial=$('#profile-photo-initial');
    if(!button||!input||!preview||!initial)return;
    const dbOpen=()=>new Promise((resolve,reject)=>{const req=indexedDB.open('mls-profile-photo-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('photos');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const show=blob=>{if(!blob)return;const url=URL.createObjectURL(blob);preview.onload=()=>URL.revokeObjectURL(url);preview.src=url;preview.hidden=false;initial.hidden=true;};
    dbOpen().then(db=>{const tx=db.transaction('photos','readonly'),req=tx.objectStore('photos').get('avatar');req.onsuccess=()=>show(req.result);}).catch(()=>{});
    button.addEventListener('click',()=>input.click());
    input.addEventListener('change',()=>{
      const file=input.files&&input.files[0];if(!file||!file.type.startsWith('image/'))return;
      const image=new Image(),url=URL.createObjectURL(file);
      image.onload=()=>{
        const scale=Math.min(1,320/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        canvas.toBlob(blob=>{URL.revokeObjectURL(url);if(!blob)return;dbOpen().then(db=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(blob,'avatar');tx.oncomplete=()=>{show(blob);scheduleLeaderboardSync();};}).catch(()=>showToast('Photo could not be saved on this device.'));},'image/jpeg',.66);
      };image.onerror=()=>URL.revokeObjectURL(url);image.src=url;
    });
    updateProfileIdentity();
    const themePanel=$('#profile-theme-settings'),instagramPanel=$('#profile-instagram-settings');
    const togglePanel=panel=>{if(panel)panel.hidden=!panel.hidden;};
    $('#profile-theme-toggle')?.addEventListener('click',()=>togglePanel(themePanel));
    $('#profile-theme-close')?.addEventListener('click',()=>{if(themePanel)themePanel.hidden=true;});
    $('#profile-instagram-toggle')?.addEventListener('click',()=>togglePanel(instagramPanel));
    const instagram=$('#instagram-id-input'),summary=$('#profile-instagram-summary'),rowSummary=$('#profile-instagram-row-summary');
    const renderInstagram=()=>{const value=instagram?normalizeInstagramId(instagram.value):getInstagramId();if(summary)summary.textContent=value||'Add your Instagram ID';if(rowSummary)rowSummary.textContent=value||'Save your Instagram username';};
    const saveInstagram=()=>{if(!instagram)return;const value=normalizeInstagramId(instagram.value);instagram.value=value;try{localStorage.setItem(INSTAGRAM_ID_KEY,value);localStorage.setItem('my-life-system-instagram-id',value);}catch(_){showToast('Instagram ID could not be saved on this device.');}renderInstagram();};
    if(instagram){instagram.value=getInstagramId();renderInstagram();instagram.addEventListener('input',renderInstagram);instagram.addEventListener('change',saveInstagram);instagram.addEventListener('blur',saveInstagram);instagram.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();saveInstagram();instagram.blur();}});}
    $('#instagram-save-button')?.addEventListener('click',()=>{saveInstagram();if(instagramPanel)instagramPanel.hidden=true;showToast('Instagram ID saved.');});
  }
  function initFocusFullScreens(){
    const maths=$('#maths-game-screen'),music=$('#focus-music-screen'),audio=$('#focus-audio'),track=$('#music-track');
    if(!maths||!music||!audio||!track)return;
    let mathTimer=null,answerTimeout=null,remaining=60,score=0,best=Number(localStorage.getItem('mls-maths-best')||0),answer=0,active=false;
    const ring=$('#maths-timer-ring'),time=$('#maths-time'),scoreEl=$('#maths-score'),bestEl=$('#maths-best'),question=$('#maths-game-question'),entry=$('#maths-answer-input'),form=$('#math-answer-form'),submit=$('#maths-submit'),feedback=$('#maths-game-feedback'),confetti=$('#maths-confetti'),play=$('#music-play-full'),title=$('#music-song-title'),progress=$('#music-progress');
    const syncMathViewport=()=>{
      const vv=window.visualViewport;
      if(vv){maths.style.setProperty('--math-visible-height',Math.round(vv.height)+'px');maths.classList.toggle('keyboard-open',document.activeElement===entry);}
      else maths.classList.toggle('keyboard-open',document.activeElement===entry);
    };
    entry?.addEventListener('focus',syncMathViewport);
    entry?.addEventListener('blur',()=>{maths.classList.remove('keyboard-open');});
    window.visualViewport?.addEventListener('resize',syncMathViewport);
    window.visualViewport?.addEventListener('scroll',syncMathViewport);
    const names=['Track 1','Track 2','Beast Mode','Rise Again','No Excuses','Stay Hard'];
    const stopMath=()=>{active=false;if(mathTimer){clearInterval(mathTimer);mathTimer=null;}if(answerTimeout){clearTimeout(answerTimeout);answerTimeout=null;}if(entry)entry.disabled=false;};
    const updateClock=()=>{if(time)time.textContent=String(remaining);if(ring)ring.style.strokeDashoffset=String(276.46*(1-remaining/60));};
    const makeQuestion=()=>{
      const x=2+Math.floor(Math.random()*28),y=2+Math.floor(Math.random()*20);answer=x+y;
      if(question)question.textContent=x+' + '+y+' = ?';
      if(entry){entry.value='';entry.disabled=false;}
      if(submit)submit.disabled=false;
      if(feedback)feedback.textContent='Type your answer and press Enter.';
      const panel=maths.querySelector('.maths-game-panel');panel?.classList.remove('math-correct','math-wrong');
      if(confetti)confetti.replaceChildren();
      entry?.focus({preventScroll:true});
    };
    const finishMath=()=>{stopMath();if(feedback)feedback.textContent='Time up! Final score: '+score;if(submit)submit.hidden=true;const again=$('#maths-start');if(again){again.hidden=false;again.textContent='PLAY AGAIN';}};
    const startMath=()=>{
      stopMath();score=0;remaining=60;active=true;
      if(scoreEl)scoreEl.textContent='0';if(bestEl)bestEl.textContent=String(best);
      const again=$('#maths-start');if(again)again.hidden=true;if(submit)submit.hidden=false;
      updateClock();makeQuestion();
      mathTimer=setInterval(()=>{if(!active)return;remaining=Math.max(0,remaining-1);updateClock();if(remaining===0)finishMath();},1000);
    };
    const answerMath=()=>{
      if(!active||!entry||entry.disabled)return;
      const raw=entry.value.trim();if(raw===''){entry.focus();return;}
      const good=Number(raw)===answer,panel=maths.querySelector('.maths-game-panel');
      entry.disabled=true;if(submit)submit.disabled=true;
      if(good){
        score++;if(scoreEl)scoreEl.textContent=String(score);
        if(score>best){best=score;localStorage.setItem('mls-maths-best',String(best));if(bestEl)bestEl.textContent=String(best);}
        panel?.classList.remove('math-wrong');panel?.classList.add('math-correct');
        if(feedback)feedback.textContent='Correct! +1 point';
        if(confetti){const bits=Array.from({length:14},(_,i)=>{const bit=document.createElement('i');bit.style.setProperty('--i',String(i));return bit;});confetti.replaceChildren(...bits);}
      }else{
        panel?.classList.remove('math-correct');panel?.classList.add('math-wrong');
        if(feedback)feedback.textContent='Correct answer: '+answer;
      }
      answerTimeout=setTimeout(()=>{answerTimeout=null;if(active)makeQuestion();},1000);
    };
    $('#open-maths')?.addEventListener('click',()=>{maths.hidden=false;startMath();});
    form?.addEventListener('submit',event=>{event.preventDefault();answerMath();});
    $('#maths-start')?.addEventListener('click',()=>{startMath();});
    const updateTrackTitle=()=>{if(title)title.textContent=names[track.selectedIndex]||'Focus Music';};
    let musicRequest=0;
    const playSelectedTrack=async()=>{
      const request=++musicRequest;
      audio.pause();audio.removeAttribute('src');audio.preload='none';
      if(progress)progress.value='0';
      const elapsedNode=$('#music-elapsed'),remainingNode=$('#music-remaining');
      if(elapsedNode)elapsedNode.textContent='00:00';if(remainingNode)remainingNode.textContent='--:--';
      updateTrackTitle();
      audio.src=track.value;audio.load();
      try{await audio.play();if(request===musicRequest&&play)play.textContent='Ⅱ';}
      catch(_){if(request===musicRequest&&play)play.textContent='▶';showToast('This track could not play on this device.');}
    };
    const changeTrack=step=>{
      track.selectedIndex=(track.selectedIndex+step+track.options.length)%track.options.length;
      playSelectedTrack();
    };
    track.addEventListener('change',()=>playSelectedTrack());
    $('#open-music')?.addEventListener('click',()=>{music.hidden=false;updateTrackTitle();if(play)play.textContent=audio.paused?'▶':'Ⅱ';});
    $('#music-prev')?.addEventListener('click',()=>changeTrack(-1));
    $('#music-next')?.addEventListener('click',()=>changeTrack(1));
    play?.addEventListener('click',async()=>{
      if(!audio.paused){audio.pause();play.textContent='▶';return;}
      if(!audio.getAttribute('src')){audio.src=track.value;audio.preload='none';audio.load();}
      try{await audio.play();play.textContent='Ⅱ';}catch(_){play.textContent='▶';showToast('This track could not play on this device.');}
    });
    audio.preload='none';
    audio.addEventListener('timeupdate',()=>{
      if(!audio.duration)return;
      if(progress)progress.value=String(Math.round(audio.currentTime/audio.duration*1000));
      const elapsed=new Date(audio.currentTime*1000).toISOString().slice(14,19);
      const remainingText='-'+new Date(Math.max(0,audio.duration-audio.currentTime)*1000).toISOString().slice(14,19);
      const elapsedNode=$('#music-elapsed'),remainingNode=$('#music-remaining');
      if(elapsedNode)elapsedNode.textContent=elapsed;if(remainingNode)remainingNode.textContent=remainingText;
    });
    progress?.addEventListener('input',()=>{if(audio.duration)audio.currentTime=Number(progress.value)/1000*audio.duration;});
    audio.addEventListener('ended',()=>{changeTrack(1);});
    audio.addEventListener('play',()=>{if(play)play.textContent='Ⅱ';});
    audio.addEventListener('pause',()=>{if(play)play.textContent='▶';});
    $$('[data-close-focus]').forEach(button=>button.addEventListener('click',()=>{
      const id=button.dataset.closeFocus;
      if(id==='maths'){stopMath();maths.hidden=true;maths.classList.remove('keyboard-open');entry?.blur();if(submit)submit.hidden=false;const panel=maths.querySelector('.maths-game-panel');panel?.classList.remove('math-correct','math-wrong');}
      else if(id==='music'){musicRequest++;audio.pause();audio.currentTime=0;audio.removeAttribute('src');audio.load();if(play)play.textContent='▶';music.hidden=true;}
      else if(id==='leaderboard')$('#leaderboard-screen').hidden=true;
    }));
    const currentId=getLeaderboardPlayerId();
    const board=$('#leaderboard-screen'),boardRows=$('#leaderboard-list'),podium=$('#leaderboard-podium'),status=$('#leaderboard-status');
    let leaderboardJoined=false;
    const syncLeaderboardActions=()=>{const join=$('#leaderboard-join'),leave=$('#leaderboard-leave'),joined=leaderboardJoined;if(join)join.hidden=joined;if(leave)leave.hidden=!joined;const joinedNote=$('#leaderboard-joined-note');if(joinedNote)joinedNote.hidden=!joined;};
    const setLeaderboardJoined=joined=>{leaderboardJoined=!!joined;if(leaderboardJoined)localStorage.setItem('mls-leaderboard-joined','1');else localStorage.removeItem('mls-leaderboard-joined');syncLeaderboardActions();};
    const renderEmptyBoard=()=>{podium.replaceChildren();boardRows.replaceChildren();const empty=document.createElement('div');empty.className='leaderboard-empty';const title=document.createElement('strong');title.textContent='No players yet.';const sub=document.createElement('span');sub.textContent='Be the first to join.';empty.append(title,sub);podium.appendChild(empty);status.textContent='No players yet. Be the first to join.';syncLeaderboardActions();};
    const initials=name=>Array.from(String(name||'P').trim()||'P')[0].toUpperCase();
    const weekLabel=()=>{const now=new Date(),day=(now.getDay()+6)%7,start=new Date(now);start.setDate(now.getDate()-day);const end=new Date(start);end.setDate(start.getDate()+6);const fmt=d=>d.toLocaleDateString('en-IN',{month:'short',day:'numeric'});const date=$('#leaderboard-date');if(date)date.textContent='THIS WEEK  •  '+fmt(start)+' – '+fmt(end);};
    const renderBoardRows=rows=>{
      podium.replaceChildren();boardRows.replaceChildren();
      rows.slice(0,3).forEach((row,index)=>{
        const rank=index+1,item=document.createElement('article');item.className='podium-person lb2-person rank-'+rank+(row.id===currentId?' is-current-player':'');
        const crown=document.createElement('span');crown.className='podium-crown lb2-crown';crown.textContent=rank===1?'♛':'';crown.setAttribute('aria-hidden','true');
        const avatar=document.createElement('div');avatar.className='podium-avatar lb2-avatar';if(row.avatar){const photo=document.createElement('img');photo.src=row.avatar;photo.alt='';photo.loading='lazy';avatar.appendChild(photo);}else avatar.textContent=initials(row.name);
        const name=document.createElement('strong');name.textContent=String(row.name||'Player');name.className='lb2-name';
        const instagram=document.createElement('small');instagram.className='podium-instagram lb2-instagram';instagram.textContent=row.instagram||'';
        const level=document.createElement('small');level.className='podium-level lb2-day';level.textContent='Day '+Number(row.day||1);
        const streak=document.createElement('span');streak.className='podium-streak lb2-streak';streak.textContent=Number(row.streak||0)+' day';
        const xp=document.createElement('span');xp.className='podium-xp lb2-xp';xp.textContent=Number(row.xp||0).toLocaleString('en-IN')+' XP';
        const block=document.createElement('b');block.className='podium-block lb2-rankbox';block.innerHTML=rank+'<small>'+(rank===1?'ST':rank===2?'ND':'RD')+'</small>';
        item.append(crown,avatar,name,instagram,level,streak,xp,block);podium.appendChild(item);
      });
      rows.slice(3).forEach((row,index)=>{
        const item=document.createElement('article');item.className='leaderboard-row lb2-row'+(row.id===currentId?' is-current-player':'');
        const rank=document.createElement('b');rank.className='leaderboard-rank';rank.textContent=String(index+4);
        const avatar=document.createElement('span');avatar.className='leaderboard-avatar lb2-list-avatar';if(row.avatar){const photo=document.createElement('img');photo.src=row.avatar;photo.alt='';photo.loading='lazy';avatar.appendChild(photo);}else avatar.textContent=initials(row.name);
        const person=document.createElement('span');person.className='leaderboard-person';
        const name=document.createElement('strong');name.textContent=String(row.name||'Player');
        const instagram=document.createElement('small');instagram.className='leaderboard-instagram';instagram.textContent=row.instagram||'';
        const level=document.createElement('small');level.textContent='Day '+Number(row.day||1);person.append(name,instagram,level);
        const streak=document.createElement('span');streak.className='leaderboard-row-streak';streak.textContent='🔥 '+Number(row.streak||0);
        const xp=document.createElement('b');xp.className='leaderboard-row-xp';xp.textContent='ϟ '+Number(row.xp||0).toLocaleString('en-IN')+' XP';
        item.append(rank,avatar,person,streak,xp);boardRows.appendChild(item);
      });
      status.textContent=rows.some(row=>row.id===currentId)?'You’re on the leaderboard':'';syncLeaderboardActions();
    };
    let leaderboardRequest=0;
    async function loadLeaderboard(tab){
      // Fail closed while the database is checked: a saved flag alone never proves membership.
      setLeaderboardJoined(false);
      $('[data-board-tab]').forEach(b=>b.classList.toggle('active',b.dataset.boardTab===tab));weekLabel();const request=++leaderboardRequest;
      status.textContent='Loading players…';podium.replaceChildren();boardRows.replaceChildren();
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
      try{
        const response=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?select=id,name,instagram,avatar,xp,streak,day,week_xp,updated_at&limit=500',{headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey},signal:controller.signal});
        if(!response.ok)throw new Error('load');let rows=await response.json();if(request!==leaderboardRequest)return;
        const ownRow=rows.some(row=>String(row.id)===String(currentId));
        // Database presence is authoritative; stale local flags cannot keep a deleted player joined.
        setLeaderboardJoined(ownRow);
        const unique=new Map();rows.forEach(row=>{const key=String(row.name||'').trim().toLowerCase(),old=unique.get(key);if(!old||String(row.updated_at||'')>String(old.updated_at||''))unique.set(key,row);});rows=Array.from(unique.values());
        const metric=tab==='xp'?'xp':tab==='week'?'week_xp':'streak';rows.sort((a,b)=>(Number(b[metric])||0)-(Number(a[metric])||0)||(Number(b.xp)||0)-(Number(a.xp)||0)||(Number(b.day)||0)-(Number(a.day)||0));
        if(!rows.length){setLeaderboardJoined(false);renderEmptyBoard();return;}renderBoardRows(rows);
      }catch(_){if(request===leaderboardRequest){setLeaderboardJoined(false);renderEmptyBoard();status.textContent='Check internet and try again.';}}
      finally{clearTimeout(timer);}
    }
    $('#leaderboard-open')?.addEventListener('click',()=>{
      board.hidden=false;
      setLeaderboardJoined(false);
      loadLeaderboard('streak');
    });
    $$('[data-board-tab]').forEach(button=>button.addEventListener('click',()=>loadLeaderboard(button.dataset.boardTab)));
    $('#leaderboard-join')?.addEventListener('click',async()=>{
      const name=String(state?.account?.name||'').trim();if(!name){showToast('Sign in to join the leaderboard.');return;}
      const button=$('#leaderboard-join');if(button){button.disabled=true;button.textContent='Joining…';}
      try{await upsertLeaderboardPlayer();setLeaderboardJoined(true);localStorage.removeItem('mls-leaderboard-hidden');showToast('You’re on the leaderboard.');await loadLeaderboard(document.querySelector('[data-board-tab].active')?.dataset.boardTab||'streak');}
      catch(_){showToast('Check internet and try again.');}
      finally{if(button){button.disabled=false;button.innerHTML='♜ &nbsp; Join Leaderboard <span>›</span>';}}
    });
    $('#leaderboard-leave')?.addEventListener('click',async()=>{if(!confirm('Leave the leaderboard? Your entry will be deleted.'))return;const button=$('#leaderboard-leave');if(button)button.disabled=true;try{const response=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?id=eq.'+encodeURIComponent(getLeaderboardPlayerId()),{method:'DELETE',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,Prefer:'return=minimal'}});if(!response.ok)throw Error('delete');setLeaderboardJoined(false);localStorage.removeItem('mls-leaderboard-hidden');showToast('You left the leaderboard.');await loadLeaderboard(document.querySelector('[data-board-tab].active')?.dataset.boardTab||'streak');}catch(_){showToast('Check internet and try again.');}finally{if(button)button.disabled=false;}});
  }


  function initFriendsChat(){
    const screen=$('#profile-chat-screen'),listView=$('#friends-list-view'),threadView=$('#friends-thread-view'),list=$('#friends-list'),listStatus=$('#friends-list-status'),threadStatus=$('#friends-thread-status'),messages=$('#friends-message-list'),input=$('#friends-message-input'),compose=$('#friends-compose');
    if(!screen||!listView||!threadView||!list||!messages||!compose)return;
    let selectedFriend=null,pollTimer=null,pollBusy=false,lastMessageKey='',nearBottom=true,requestSerial=0,unreadTimer=null,unreadBusy=false;const READ_KEY='mls-chat-last-read-v1',NOTIFIED_KEY='mls-chat-last-notified-v1';let unreadByFriend={};
    const api=LEADERBOARD_CONFIG.url+'/rest/v1/';
    const headers={apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey};
    const me=()=>getLeaderboardPlayerId();
    const myName=()=>String(state?.account?.name||'').trim()||'Player';
    const setStatus=(el,value)=>{if(el)el.textContent=value||'';};
    const readMap=()=>{try{return JSON.parse(localStorage.getItem(READ_KEY)||'{}')||{};}catch(_){return {};}};
    const setBadge=(el,count)=>{if(!el)return;el.textContent=count>9?'9+':String(count);el.hidden=!count;};
    const paintUnread=()=>{const total=Object.values(unreadByFriend).reduce((a,b)=>a+b,0);setBadge($('#profile-bell-unread'),total);setBadge($('#profile-nav-unread'),total);list.querySelectorAll('[data-friend-id]').forEach(row=>{const n=unreadByFriend[row.dataset.friendId]||0;let badge=row.querySelector('.chat2-unread-badge');if(n&&!badge){badge=document.createElement('i');badge.className='chat2-unread-badge';row.appendChild(badge);}if(badge){badge.textContent=n>9?'9+':String(n);badge.hidden=!n;}row.classList.toggle('chat2-has-unread',n>0);const preview=row.querySelector('.chat2-last-preview');if(preview){preview.textContent=n?String(n)+' unread message'+(n===1?'':'s'):'';preview.hidden=!n;}const name=row.querySelector('.friends-list-copy strong');if(name)name.style.fontWeight=n?'800':'';});};
    const chatIsOpenFor=id=>!screen.hidden&&!threadView.hidden&&selectedFriend&&String(selectedFriend.id)===String(id);
    async function refreshUnread(notify=true){
      if(unreadBusy||document.visibilityState==='hidden'||localStorage.getItem('mls-leaderboard-joined')!=='1')return;
      unreadBusy=true;
      try{
        const rows=await request('messages?select=id,sender_id,created_at&receiver_id=eq.'+encodeURIComponent(me())+'&order=created_at.desc&limit=1000');
        const read=readMap(),counts={},newest={};
        (Array.isArray(rows)?rows:[]).forEach(row=>{const sender=String(row.sender_id||'');if(!sender||sender===String(me())||chatIsOpenFor(sender))return;const stamp=Date.parse(row.created_at||'')||0;if(stamp<=(Date.parse(read[sender]||'')||0))return;counts[sender]=(counts[sender]||0)+1;if(!newest[sender]||stamp>(Date.parse(newest[sender].created_at)||0))newest[sender]=row;});
        unreadByFriend=counts;paintUnread();
        if(notify&&'Notification'in window&&Notification.permission==='granted'){
          let seen={};try{seen=JSON.parse(localStorage.getItem(NOTIFIED_KEY)||'{}')||{};}catch(_){}
          for(const id of Object.keys(newest)){const row=newest[id];if(seen[id]===String(row.id)||chatIsOpenFor(id))continue;try{const detail=await request('messages?select=id,sender_name,message&id=eq.'+encodeURIComponent(row.id)+'&limit=1');const item=Array.isArray(detail)?detail[0]:null;if(item)new Notification(String(item.sender_name||'New message'),{body:String(item.message||'').slice(0,120),tag:'mls-chat-'+id});seen[id]=String(row.id);}catch(_){}}
          try{localStorage.setItem(NOTIFIED_KEY,JSON.stringify(seen));}catch(_){}
        }
      }catch(_){}
      finally{unreadBusy=false;}
    }
    const markFriendRead=id=>{const read=readMap();read[String(id)]=new Date().toISOString();try{localStorage.setItem(READ_KEY,JSON.stringify(read));}catch(_){}delete unreadByFriend[String(id)];paintUnread();};
    const stopPolling=()=>{if(pollTimer){clearInterval(pollTimer);pollTimer=null;}pollBusy=false;};
    const close=()=>{stopPolling();requestSerial++;selectedFriend=null;input.blur();screen.hidden=true;listView.hidden=false;threadView.hidden=true;messages.replaceChildren();setStatus(listStatus,'');refreshUnread(false);};
    const scrollIfNear=()=>{if(nearBottom)messages.scrollTop=messages.scrollHeight;};
    messages.addEventListener('scroll',()=>{nearBottom=messages.scrollHeight-messages.scrollTop-messages.clientHeight<100;});
    const timeLabel=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});};
    const avatar=(name)=>String(name||'P').trim().charAt(0).toUpperCase()||'P';
    async function request(path,options={}){
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
      try{const response=await fetch(api+path,{...options,headers:{...headers,...(options.headers||{})},signal:controller.signal});if(!response.ok)throw new Error('request');if(response.status===204)return null;const body=await response.text();if(!body)return null;try{return JSON.parse(body);}catch(_){return null;}}
      finally{clearTimeout(timer);}
    }
    function showEmpty(text,join){
      list.replaceChildren();const empty=document.createElement('div');empty.className='friends-list-empty';empty.textContent=text;list.appendChild(empty);
      if(join){const button=document.createElement('button');button.className='friends-join-button';button.type='button';button.textContent='Open Leaderboard';button.addEventListener('click',()=>{close();$('#leaderboard-open')?.click();});list.appendChild(button);}
    }
    async function loadFriends(){
      stopPolling();selectedFriend=null;listView.hidden=false;threadView.hidden=true;list.replaceChildren();setStatus(listStatus,'Loading friends…');
      if(localStorage.getItem('mls-leaderboard-joined')!=='1'){setStatus(listStatus,'');showEmpty('Join Leaderboard first to chat with friends.',true);return;}
      try{
        let rows;try{rows=await request('players?select=id,name,instagram,avatar,streak,day&limit=250');}catch(_){rows=await request('players?select=id,name,instagram,streak,day&limit=250');}
        const friends=(Array.isArray(rows)?rows:[]).filter(row=>String(row.id)!==String(me()));
        setStatus(listStatus,'');
        if(!friends.length){showEmpty('No friends yet. Share the app and ask your friend to join Leaderboard.',false);return;}
        list.replaceChildren();
        friends.forEach(friend=>{
          const button=document.createElement('button');button.type='button';button.className='friends-list-row chat2-friend-row';button.dataset.friendId=String(friend.id);
          const avatarEl=document.createElement('span');avatarEl.className='friends-avatar chat2-avatar';if(friend.avatar){const photo=document.createElement('img');photo.src=friend.avatar;photo.alt='';photo.loading='lazy';avatarEl.appendChild(photo);}else avatarEl.textContent=avatar(friend.name);
          const copy=document.createElement('span');copy.className='friends-list-copy';
          const name=document.createElement('strong');name.textContent=String(friend.name||'Player');
          const detail=document.createElement('small');detail.textContent=[friend.instagram||'','Day '+Number(friend.day||1),Number(friend.streak||0)+' day streak'].filter(Boolean).join(' · ');
          copy.append(name,detail);const preview=document.createElement('small');preview.className='chat2-last-preview';preview.hidden=true;copy.appendChild(preview);const arrow=document.createElement('span');arrow.className='friends-list-arrow';arrow.textContent='›';button.append(avatarEl,copy,arrow);const unreadCount=unreadByFriend[String(friend.id)]||0;if(unreadCount){const badge=document.createElement('i');badge.className='chat2-unread-badge';badge.textContent=unreadCount>9?'9+':String(unreadCount);button.appendChild(badge);preview.textContent=unreadCount+' unread message'+(unreadCount===1?'':'s');preview.hidden=false;name.style.fontWeight='800';}
          button.addEventListener('click',()=>openThread(friend));list.appendChild(button);
        });
      }catch(_){setStatus(listStatus,'Check internet and try again.');showEmpty('Could not load friends. Reopen chat to retry.',false);}
    }
    function renderMessages(rows,force){
      const wasNear=messages.scrollHeight-messages.scrollTop-messages.clientHeight<100;
      const key=rows.map(row=>String(row.id||row.created_at)+':'+String(row.message)).join('|');
      if(!force&&key===lastMessageKey)return;
      lastMessageKey=key;messages.replaceChildren();
      if(!rows.length){const empty=document.createElement('div');empty.className='friends-thread-empty';empty.textContent='Say hello to start chatting.';messages.appendChild(empty);}
      rows.forEach(row=>{
        const bubble=document.createElement('article');bubble.className='friends-message '+(String(row.sender_id)===String(me())?'mine':'theirs');
        const body=document.createElement('div');body.textContent=String(row.message||'');const time=document.createElement('time');time.textContent=timeLabel(row.created_at);bubble.append(body,time);messages.appendChild(bubble);
      });
      nearBottom=wasNear||force;scrollIfNear();
    }
    async function fetchThread(serial,force=false){
      if(!selectedFriend||serial!==requestSerial||pollBusy)return;
      pollBusy=true;
      try{
        const mine=encodeURIComponent(me()),friend=encodeURIComponent(selectedFriend.id);
        const filter='(and(sender_id.eq.'+mine+',receiver_id.eq.'+friend+'),and(sender_id.eq.'+friend+',receiver_id.eq.'+mine+'))';
        const rows=await request('messages?select=id,sender_id,sender_name,receiver_id,message,created_at&or='+encodeURIComponent(filter)+'&order=created_at.asc&limit=500');
        if(serial===requestSerial&&selectedFriend)renderMessages(Array.isArray(rows)?rows:[],force);
        setStatus(threadStatus,'');
      }catch(_){if(serial===requestSerial)setStatus(threadStatus,'Check internet and try again.');}
      finally{pollBusy=false;}
    }
    function startPolling(serial){stopPolling();pollTimer=setInterval(()=>{if(screen.hidden||threadView.hidden||!selectedFriend){stopPolling();return;}fetchThread(serial);},3000);}
    async function openThread(friend){
      stopPolling();requestSerial++;const serial=requestSerial;selectedFriend=friend;markFriendRead(friend.id);lastMessageKey='';
      listView.hidden=true;threadView.hidden=false;messages.replaceChildren();
      const threadAvatar=$('#friends-thread-avatar');threadAvatar.className='friends-avatar chat2-avatar';threadAvatar.replaceChildren();if(friend.avatar){const photo=document.createElement('img');photo.src=friend.avatar;photo.alt='';threadAvatar.appendChild(photo);}else threadAvatar.textContent=avatar(friend.name);$('#friends-thread-name').textContent=String(friend.name||'Player');$('#friends-thread-instagram').textContent=friend.instagram?String(friend.instagram):'';
      setStatus(threadStatus,'Loading messages…');nearBottom=true;
      await fetchThread(serial,true);if(serial===requestSerial&&selectedFriend)startPolling(serial);
    }
    $('#profile-chat-open')?.addEventListener('click',()=>{screen.hidden=false;loadFriends();refreshUnread(false);});
    const permissionButton=document.createElement('button');permissionButton.type='button';permissionButton.className='chat2-notification-permission';permissionButton.textContent='Turn on notifications';permissionButton.hidden=!('Notification'in window)||Notification.permission!=='default';permissionButton.addEventListener('click',async()=>{try{const result=await Notification.requestPermission();permissionButton.hidden=result!=='default';if(result==='granted')refreshUnread(false);}catch(_){permissionButton.hidden=true;}});
    const chatTitle=$('#friends-list-view')?.querySelector('.friends-chat-section-title');if(chatTitle&&!permissionButton.isConnected)chatTitle.appendChild(permissionButton);
    input.setAttribute('type','text');input.setAttribute('name','chatmessage');input.setAttribute('autocomplete','off');input.setAttribute('autocorrect','off');input.setAttribute('autocapitalize','sentences');input.setAttribute('spellcheck','false');input.setAttribute('inputmode','text');input.setAttribute('data-lpignore','true');input.setAttribute('data-form-type','other');
    const startUnreadChecks=()=>{if(unreadTimer)clearInterval(unreadTimer);unreadTimer=setInterval(()=>{if(document.visibilityState==='visible')refreshUnread(true);},15000);};
    const stopUnreadChecks=()=>{if(unreadTimer){clearInterval(unreadTimer);unreadTimer=null;}};
    refreshUnread(false);if(document.visibilityState==='visible')startUnreadChecks();
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){refreshUnread(true);startUnreadChecks();}else stopUnreadChecks();});
    window.addEventListener('focus',()=>{if(document.visibilityState==='visible')refreshUnread(true);});
    $('#profile-chat-close')?.addEventListener('click',close);
    $('#friends-chat-back')?.addEventListener('click',()=>{if(selectedFriend){stopPolling();requestSerial++;selectedFriend=null;messages.replaceChildren();threadView.hidden=true;listView.hidden=false;loadFriends();refreshUnread(false);}else close();});
    $('#friends-retry')?.addEventListener('click',loadFriends);
    compose.classList.add('chat2-composer');threadView.classList.add('chat2-thread');messages.classList.add('chat2-messages');input.classList.add('chat2-input');
    compose.addEventListener('submit',async event=>{
      event.preventDefault();const textValue=input.value.trim();if(!textValue||!selectedFriend)return;
      const friend=selectedFriend,button=$('#friends-send-button');button.disabled=true;
      const optimistic={id:'local-'+Date.now(),sender_id:me(),sender_name:myName(),receiver_id:friend.id,message:textValue,created_at:new Date().toISOString()};
      const current=[...messages.querySelectorAll('.friends-message')].map(el=>({}));void current;
      const bubble=document.createElement('article');bubble.className='friends-message mine';const body=document.createElement('div');body.textContent=textValue;const time=document.createElement('time');time.textContent=timeLabel(optimistic.created_at);bubble.append(body,time);
      const empty=messages.querySelector('.friends-thread-empty');if(empty)empty.remove();messages.appendChild(bubble);messages.scrollTop=messages.scrollHeight;nearBottom=true;input.value='';
      try{
        await request('messages',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({sender_id:me(),sender_name:myName(),receiver_id:friend.id,message:textValue})});
        lastMessageKey='';setStatus(threadStatus,'');const serial=requestSerial;await fetchThread(serial,true);
      }catch(_){setStatus(threadStatus,'Message could not send. Check internet and try again.');}
      finally{button.disabled=false;}
    });
    const syncViewport=()=>{if(!screen.hidden&&threadView&&!threadView.hidden){const vv=window.visualViewport;if(vv)screen.style.setProperty('--chat-visible-height',Math.round(vv.height)+'px');}};
    window.visualViewport?.addEventListener('resize',syncViewport);
    screen.addEventListener('transitionend',syncViewport);
    window.addEventListener('pagehide',()=>{if(unreadTimer)clearInterval(unreadTimer);stopPolling();},{once:true});
  }

  function initApp() {
    if (document.documentElement.dataset.v2Initialized === 'true') return;
    document.documentElement.dataset.v2Initialized = 'true';
    safeInit('install',initInstall);
    $$('.screen-overlay,.auth-overlay,.secret-overlay,#image-viewer').forEach(overlay=>setOverlay(overlay,false));
    safeInit('intro',initIntro);
    safeInit('poster',initPoster);
    safeInit('navigation',initNavigation);
    safeInit('tasks',initTasks);
    safeInit('complete-day',initCompleteDay);
    safeInit('calendar',initCalendar);
    safeInit('auth',initAuth);
    safeInit('backup-restore',initBackupRestore);
    safeInit('logout',initLogout);
    safeInit('images',initImages);
    safeInit('timer',initTimer);
    safeInit('themes',initThemes);
    safeInit('maths',initMaths);
    safeInit('share-app',initShareApp);
    safeInit('profile-photo',initProfilePhoto);
    safeInit('friends-chat',initFriendsChat);
    safeInit('focus-full-screens',initFocusFullScreens);
    safeInit('secret',initSecret);
    safeInit('boss',initBoss);
    safeInit('vault',initVault);
    if (state) { initWeeklyReview(); updateDashboard(); showPage('home'); renderProgress(); }
    const initial = location.hash.replace('#','');
    if (state && initial) showPage(initial);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initApp,{once:true});
  else initApp();
})();