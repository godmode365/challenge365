(() => {
  'use strict';
  // V84: prevent browser zoom gestures on app surfaces; keep photo viewer pinch-zoom.
  const isViewerPhoto = target => !!(target && target.closest && target.closest('#personal-note-viewer img, #vault-viewer img'));
  document.addEventListener('gesturestart', event => { if (!isViewerPhoto(event.target)) event.preventDefault(); }, {passive:false});
  document.addEventListener('gesturechange', event => { if (!isViewerPhoto(event.target)) event.preventDefault(); }, {passive:false});
  document.addEventListener('gestureend', event => { if (!isViewerPhoto(event.target)) event.preventDefault(); }, {passive:false});
  document.addEventListener('touchmove', event => { if (event.touches && event.touches.length > 1 && !isViewerPhoto(event.target)) event.preventDefault(); }, {passive:false});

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
    document.addEventListener('click', function (event) {
      const link = event.target && event.target.closest ? event.target.closest('.bottom-nav [data-nav]') : null;
      if (!link) return;
      const page = link.dataset.nav;
      if (!['home','tasks','progress','focus','profile'].includes(page)) return;
      event.preventDefault();
      event.stopPropagation();
      showPage(page);
      try { history.replaceState(null, '', '#' + page); } catch (_) {}
    }, true);
    document.addEventListener('click', function (event) {
      const shortcut = event.target.closest && event.target.closest('.profile-shortcut');
      if (shortcut) showPage('profile');
    });
    window.addEventListener('hashchange', function () {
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
    const profileDay=$('#profile-day-text'); if(profileDay) profileDay.textContent='Day '+dayNumber+' of becoming more consistent.'; if(typeof updateProfileIdentity==='function')updateProfileIdentity();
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
    updateDayCounter(); updateTaskRows(); updateWaterUI(); updateTaskFocus(); renderProgress();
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
    /* Reward playback is triggered only by Complete Day. */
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
    const overlay=$('#auth-screen'),form=$('#auth-create-form'),nameInput=$('#account-name');
    const heading=$('#auth-heading'),subtitle=$('#auth-subtitle'),continueButton=$('#auth-continue-button'),continueName=$('#auth-continue-name');
    const loggedOutKey='my-life-system-logged-out-v1';
    const showCreate=()=>{
      if(heading)heading.innerHTML='Create <span>account.</span>';
      if(subtitle)subtitle.textContent='Start your journey with your name.';
      if(form)form.hidden=false;if(continueButton)continueButton.hidden=true;
      if(nameInput)nameInput.value='';
      if(overlay)setOverlay(overlay,true);
    };
    const enterHome=(saved,message)=>{
      state=saved;state.remember=true;saveAppState();
      try{localStorage.removeItem(loggedOutKey);}catch(_){}
      document.dispatchEvent(new Event('app:login'));
      initWeeklyReview();closeExpiredDays();scheduleDayClose();
      if(overlay)setOverlay(overlay,false);
      updateDashboard();if(typeof updateProfileIdentity==='function')updateProfileIdentity();
      showPage('home');if(message)showToast(message);
    };
    if(form)form.addEventListener('submit',event=>{
      event.preventDefault();
      const name=(nameInput?.value||'').trim();
      if(!name){showToast('Enter your name to create your account.');return;}
      if(loadAppState()){showToast('An account already exists on this device.');return;}
      state=freshState(name,'');state.remember=true;saveAppState();
      document.dispatchEvent(new Event('app:login'));initWeeklyReview();closeExpiredDays();scheduleDayClose();
      try{localStorage.removeItem(loggedOutKey);}catch(_){}
      if(overlay)setOverlay(overlay,false);
      updateDashboard();if(typeof updateProfileIdentity==='function')updateProfileIdentity();
      showPage('home');showToast('Welcome, '+name+'.');
    });
    if(continueButton)continueButton.addEventListener('click',()=>{
      const saved=loadAppState();
      if(!saved){showCreate();return;}
      enterHome(saved,'Welcome back, '+saved.account.name+'.');
    });
    document.addEventListener('app:logout',()=>{
      if(state){state.remember=false;saveAppState();}
      try{localStorage.setItem(loggedOutKey,'1');}catch(_){}
      state=null;
      const saved=loadAppState();
      if(heading)heading.innerHTML='Welcome <span>back.</span>';
      if(subtitle)subtitle.textContent='Continue your saved journey.';
      if(form)form.hidden=true;
      if(continueName)continueName.textContent=saved?.account?.name||'';
      if(continueButton)continueButton.hidden=!saved;
      if(overlay)setOverlay(overlay,true);
      showToast('Signed out. Your data is safe.');
    });
    const saved=loadAppState();
    let explicitlyLoggedOut=false;try{explicitlyLoggedOut=localStorage.getItem(loggedOutKey)==='1';}catch(_){}
    if(saved&&!explicitlyLoggedOut){
      enterHome(saved,'');
    }else if(saved&&explicitlyLoggedOut){
      if(heading)heading.innerHTML='Welcome <span>back.</span>';
      if(subtitle)subtitle.textContent='Continue your saved journey.';
      if(form)form.hidden=true;
      if(continueName)continueName.textContent=saved.account.name;
      if(continueButton)continueButton.hidden=false;
      if(overlay)setOverlay(overlay,true);
    }else showCreate();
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
    const overlay=$('#intro-screen'),video=$('#intro-video'),spinner=$('#intro-video-spinner');if(!overlay||!video)return;
    const skip=$('.overlay-skip',overlay),mute=$('.intro-mute',overlay),key='my-life-intro-seen-date-v1',today=todayKey();
    let playButton=overlay.querySelector('.intro-play-button'),started=false;
    const markSeen=()=>{try{localStorage.setItem(key,today);}catch(_){}};
    const close=()=>{markSeen();try{video.pause();}catch(_){}overlay.remove();};
    let seen='';try{seen=localStorage.getItem(key)||'';}catch(_){}
    const forceIntro=new URLSearchParams(location.search).get('intro')==='1';
    if(seen===today&&!forceIntro){overlay.remove();return;}
    setOverlay(overlay,true);overlay.style.zIndex='75';
    video.removeAttribute('autoplay');video.removeAttribute('muted');video.muted=true;video.removeAttribute('src');video.querySelectorAll('source').forEach(node=>node.removeAttribute('src'));
    video.playsInline=true;video.setAttribute('playsinline','');video.preload='none';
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
    const failed=()=>{started=false;if(spinner)spinner.hidden=true;showPlay();};
    video.addEventListener('error',failed);
    video.addEventListener('playing',()=>{started=true;if(spinner)spinner.hidden=true;markSeen();hidePlay();});
    video.addEventListener('waiting',()=>{if(started&&spinner)spinner.hidden=false;});
    video.addEventListener('click',()=>{if(!video.paused)video.pause();});
    video.addEventListener('pause',()=>{if(!video.ended){started=false;showPlay();}});
    video.addEventListener('ended',close,{once:true});
    playButton.addEventListener('click',async()=>{
      if(started)return;
      started=true;hidePlay();if(spinner)spinner.hidden=false;
      try{video.muted=false;video.volume=1;if(!video.src){video.src='Meta_AI_intro_20261223_163413.mp4';video.preload='none';video.load();}const result=video.play();if(result&&typeof result.then==='function')await result;markSeen();}
      catch(_){failed();}
    });
  }
  function initTimer(){const display=$('.timer-display'),toggle=$('#timer-toggle'),reset=$('#timer-reset');if(!display||!toggle||!reset)return;let remaining=1500,running=false,interval=null;const render=()=>{display.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');toggle.textContent=running?'Pause':'Start focus';};const stop=()=>{running=false;if(interval!==null)clearInterval(interval);interval=null;render();};toggle.addEventListener('click',()=>{if(running){stop();return;}if(remaining<=0)remaining=1500;running=true;render();interval=setInterval(()=>{remaining=Math.max(0,remaining-1);render();if(remaining===0){stop();showToast('Focus session complete.');}},1000);});reset.addEventListener('click',()=>{stop();remaining=1500;render();});$$('.timer-presets [data-minutes]').forEach(btn=>btn.addEventListener('click',()=>{stop();remaining=Number(btn.dataset.minutes)*60;$$('.timer-presets button').forEach(b=>b.classList.toggle('selected',b===btn));render();}));render();}
  function initThemes(){const key='my-life-system-theme',valid=['purple','green','blue','yellow'],colors={purple:'#bd91ff',green:'#65d6a0',blue:'#8292ff',yellow:'#e7c45f'};let selected='purple';try{const saved=localStorage.getItem(key);if(valid.includes(saved))selected=saved;}catch(_){}const apply=name=>{selected=name;document.body.dataset.theme=name;const meta=$('meta[name="theme-color"]');if(meta)meta.setAttribute('content',colors[name]);$$('.theme-swatch').forEach(btn=>btn.classList.toggle('is-selected',btn.classList.contains('theme-'+name)));try{localStorage.setItem(key,name);}catch(_){}};$$('.theme-swatch').forEach(btn=>btn.addEventListener('click',()=>{const name=valid.find(n=>btn.classList.contains('theme-'+n));if(name)apply(name);}));apply(selected);}
  function initSecret(){
    const overlay=$('#secret-screen'),panel=$('#secret-pin-panel'),gallery=$('#secret-gallery');
    const input=$('#secret-pin-input'),submit=$('#secret-pin-submit'),title=$('#secret-pin-title'),feedback=$('#secret-pin-feedback');
    const close=$('#secret-close'),key='my-life-secret-pin-v1';
    if(!overlay||!panel||!gallery||!input||!submit)return;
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
      setOverlay(overlay,true);setTimeout(()=>input.focus(),80);
    };
    document.addEventListener('click',event=>{const profileTap=event.target.closest&&event.target.closest('.bottom-nav [data-nav="profile"]');if(!profileTap)return;const now=Date.now();if(!firstTap||now-firstTap>2500){firstTap=now;clicks=0;}clicks++;if(clicks>=4){open();return;}clearTimeout(resetTimer);resetTimer=setTimeout(()=>{clicks=0;firstTap=0;},Math.max(0,2500-(now-firstTap)));},true);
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
      if(pin===localStorage.getItem(key)){
        try{localStorage.setItem('my-life-skill-creator-mode-v1','1');window.dispatchEvent(new Event('skill-creator-mode-change'));}
        catch(_){feedback.textContent='Creator mode could not be saved on this device.';return;}
        panel.hidden=true;gallery.hidden=false;feedback.textContent='';
      }
      else{feedback.textContent='Incorrect PIN.';input.value='';}
    });
    input.addEventListener('keydown',event=>{if(event.key==='Enter')submit.click();});
    close?.addEventListener('click',()=>{stopSecretVideos();opened=false;setOverlay(overlay,false);});
    overlay.addEventListener('click',event=>{if(event.target===overlay){stopSecretVideos();opened=false;setOverlay(overlay,false);}});
  }

  
  function initPersonalNotes(){
    const screen=$('#personal-notes-screen'),viewer=$('#personal-note-viewer');
    const grid=$('#personal-notes-grid'),image=$('#personal-note-viewer-image'),caption=$('#personal-note-viewer-title');
    const open=$('#personal-notes-open'),back=$('#personal-notes-back'),close=$('#personal-notes-close'),viewerClose=$('#personal-note-viewer-close');
    if(!screen||!viewer||!grid||!open)return;
    let viewerHistoryOpen=false,closingFromPop=false;
    const closeViewer=(fromPop=false)=>{
      if(viewer.hidden)return;
      viewer.hidden=true;image.removeAttribute('src');
      if(viewerHistoryOpen&&!fromPop&&!closingFromPop){viewerHistoryOpen=false;history.back();}
      else viewerHistoryOpen=false;
    };
    const openViewer=(src,title)=>{
      if(!src)return;
      image.src=src;image.alt=title||'Image';caption.textContent=title||'';
      viewer.hidden=false;
      if(!viewerHistoryOpen){history.pushState({challenge365ImageViewer:true},'','#image-viewer');viewerHistoryOpen=true;}
    };
    const closeNotes=()=>{closeViewer();screen.hidden=true;};
    open.addEventListener('click',()=>{screen.hidden=false;});
    back?.addEventListener('click',closeNotes);
    close?.addEventListener('click',closeNotes);
    viewerClose?.addEventListener('click',()=>closeViewer());
    document.addEventListener('click',event=>{
      const note=event.target.closest('[data-note-image]');
      const pillar=event.target.closest('#main-pillars-cards .main-pillar-card > img');
      const added=event.target.closest('.indexed-media-card img');
      if(!note&&!pillar&&!added)return;
      if(added&&event.target.closest('.indexed-media-delete'))return;
      event.preventDefault();
      const src=note?note.dataset.noteImage:(pillar?pillar.currentSrc||pillar.src:added.currentSrc||added.src);
      const title=note?note.dataset.noteTitle:(pillar?pillar.alt:added.alt);
      openViewer(src,title);
    });
    viewer.addEventListener('click',event=>{if(event.target===viewer)closeViewer();});
    window.addEventListener('popstate',()=>{
      if(!viewer.hidden){closingFromPop=true;closeViewer(true);closingFromPop=false;}
    });
  }

  function initMainPillars(){
    const screen=$('#main-pillars-screen'),notes=$('#personal-notes-screen'),open=$('#main-pillars-open');
    const back=$('#main-pillars-back'),close=$('#main-pillars-close'),save=$('#main-pillars-save');
    const dateLabel=$('#main-pillars-date'),history=$('#main-pillars-history-list'),cards=$$('#main-pillars-cards .main-pillar-card');
    if(!screen||!notes||!open||!save||!history||cards.length!==4)return;
    const storageKey='my-life-main-pillars-daily-v1';
    const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
    const prettyDate=key=>{const d=new Date(key+'T00:00:00');return Number.isNaN(d.getTime())?key:d.toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'});};
    const read=()=>{try{const value=JSON.parse(localStorage.getItem(storageKey)||'{}');return value&&typeof value==='object'?value:{};}catch(_){return {};}};
    const write=store=>{try{localStorage.setItem(storageKey,JSON.stringify(store));return true;}catch(_){showToast('Could not save Main Pillars notes on this device.');return false;}};
    let activeDate=today();
    const fillToday=()=>{
      activeDate=today();if(dateLabel)dateLabel.textContent=prettyDate(activeDate);
      const record=read()[activeDate]||{};
      cards.forEach((card,i)=>{const item=(record.pillars||[])[i]||{};const tick=$('.main-pillar-tick',card),note=$('.main-pillar-note',card);tick.checked=Boolean(item.done);note.value=typeof item.note==='string'?item.note:'';});
    };
    const renderHistory=()=>{
      const store=read(),days=Object.keys(store).filter(key=>/^\\d{4}-\\d{2}-\\d{2}$/.test(key)&&key!==activeDate).sort((a,b)=>b.localeCompare(a));
      history.replaceChildren();
      if(!days.length){const empty=document.createElement('p');empty.className='main-pillars-empty';empty.textContent='No previous saved days yet.';history.appendChild(empty);return;}
      days.forEach(key=>{
        const record=store[key]||{},items=Array.isArray(record.pillars)?record.pillars:[];
        const count=items.filter(item=>item&&item.done).length;
        const details=document.createElement('details');details.className='main-pillars-day';
        const summary=document.createElement('summary');
        const title=document.createElement('strong');title.textContent=prettyDate(key)+' · Day '+(Math.max(1,Math.floor((new Date(key+'T00:00:00')-new Date((state&&state.createdAt||key)+'T00:00:00'))/86400000)+1));
        const total=document.createElement('span');total.textContent=count+'/4 pillars completed';
        const dots=document.createElement('span');dots.className='main-pillars-dots';dots.textContent='⋯';dots.setAttribute('aria-hidden','true');
        summary.append(title,total,dots);details.appendChild(summary);
        const body=document.createElement('div');body.className='main-pillars-day-summary';
        const labels=['LOOKSMAXXING','PHYSICALMAXXING','STUDYMAXXING','SKILLMAXXING'];
        labels.forEach((label,i)=>{const row=document.createElement('p');const item=items[i]||{};row.textContent=label+': '+(item.note&&String(item.note).trim()?String(item.note).trim():'No note added.')+(item.done?' ✓':'');body.appendChild(row);});
        details.appendChild(body);history.appendChild(details);
      });
    };
    const openPage=()=>{fillToday();renderHistory();screen.hidden=false;};
    const closePage=()=>{screen.hidden=true;};
    open.addEventListener('click',openPage);back?.addEventListener('click',closePage);close?.addEventListener('click',closePage);
    save.addEventListener('click',()=>{
      const store=read();
      store[activeDate]={date:activeDate,pillars:cards.map(card=>({done:$('.main-pillar-tick',card).checked,note:$('.main-pillar-note',card).value.trim()}))};
      if(write(store)){showToast('Today’s Main Pillars note saved.');renderHistory();}
    });
    fillToday();renderHistory();
  }


  function initIndexedMediaAdds(){
    const DB='challenge365-media-v1',STORE='uploads',MAX_VIDEO=50*1024*1024;
    const openDB=()=>new Promise((resolve,reject)=>{
      if(!('indexedDB' in window)){reject(new Error('IndexedDB is unavailable in this browser.'));return;}
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('Storage could not open.'));
    });
    const transact=async(mode,work)=>{
      const db=await openDB();
      return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result;
        try{result=work(store);}catch(e){db.close();reject(e);return;}
        tx.oncomplete=()=>{db.close();resolve(result&&result.result!==undefined?result.result:result);};
        tx.onerror=()=>{db.close();reject(tx.error||new Error('Storage operation failed.'));};
        tx.onabort=()=>{db.close();reject(tx.error||new Error('Storage operation was cancelled.'));};
      });
    };
    const all=()=>transact('readonly',store=>new Promise((resolve,reject)=>{const r=store.getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);}));
    const put=item=>transact('readwrite',store=>store.put(item));
    const del=id=>transact('readwrite',store=>store.delete(id));
    const compress=async file=>{
      if(!file.type.startsWith('image/'))return file;
      if(!('createImageBitmap' in window))return file;
      const bitmap=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));canvas.width=1;canvas.height=1;
      return blob||file;
    };
    const zones=[
      {id:'secret',button:'#media-plus-secret',input:'#media-file-secret',host:$('#secret-screen .secret-video-list'),types:['video/']},
      {id:'notes',button:'#media-plus-notes',input:'#media-file-notes',host:$('#personal-notes-grid'),types:['image/']},
      {id:'pillars',button:'#media-plus-pillars',input:'#media-file-pillars',host:$('#main-pillars-cards'),types:['image/','video/']}
    ].filter(z=>z.host&&$(z.button)&&$(z.input));
    if(!zones.length)return;
    const urls=new Map();
    const makeId=()=> 'upload-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
    const render=async()=>{
      let records=[];try{records=await all();}catch(_){return;}
      zones.forEach(zone=>{
        zone.host.querySelectorAll('[data-indexed-media="1"]').forEach(node=>node.remove());
        records.filter(item=>item.zone===zone.id).forEach(item=>{
          const url=URL.createObjectURL(item.blob);urls.set(item.id,url);
          const card=document.createElement('article');card.className='indexed-media-card';card.dataset.indexedMedia='1';
          const title=document.createElement('strong');title.textContent=item.name||'Added media';
          const remove=document.createElement('button');remove.type='button';remove.className='indexed-media-delete';remove.textContent='Delete';remove.setAttribute('aria-label','Delete '+(item.name||'media'));
          remove.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();try{await del(item.id);const old=urls.get(item.id);if(old)URL.revokeObjectURL(old);urls.delete(item.id);render();}catch(_){showToast('Could not delete this file.');}});
          card.append(title);
          if(item.kind==='video'){
            const play=document.createElement('button');play.type='button';play.className='indexed-media-play';play.textContent='▶ Tap to play video';
            const video=document.createElement('video');video.preload='none';video.playsInline=true;video.controls=false;video.hidden=true;video.src=url;
            play.addEventListener('click',()=>{video.hidden=false;video.controls=true;play.hidden=true;const p=video.play();if(p&&p.catch)p.catch(()=>{video.hidden=true;play.hidden=false;showToast('Video could not play.');});});
            card.append(play,video);
          }else{
            const image=document.createElement('img');image.src=url;image.alt=item.name||'Added image';image.loading='lazy';image.decoding='async';
            card.append(image);
          }
          card.append(remove);zone.host.append(card);
        });
      });
    };
    zones.forEach(zone=>{
      const button=$(zone.button),input=$(zone.input);
      button.addEventListener('click',()=>input.click());
      input.addEventListener('change',async()=>{
        const file=input.files&&input.files[0];input.value='';if(!file)return;
        if(!zone.types.some(type=>file.type.startsWith(type))){showToast('Choose a supported image or video file.');return;}
        if(file.type.startsWith('video/')&&file.size>MAX_VIDEO){showToast('Video is over 50 MB. Choose a smaller video to avoid filling browser storage.');return;}
        try{
          if(navigator.storage&&navigator.storage.estimate){const usage=await navigator.storage.estimate();const available=(usage.quota||0)-(usage.usage||0);if(file.size>available*.8){showToast('Not enough browser storage space for this file.');return;}}
          const blob=file.type.startsWith('image/')?await compress(file):file;
          await put({id:makeId(),zone:zone.id,name:file.name,kind:file.type.startsWith('video/')?'video':'image',mime:blob.type||file.type,blob,createdAt:Date.now()});
          showToast('Media saved on this device.');await render();
        }catch(error){showToast(error&&error.name==='QuotaExceededError'?'Browser storage is full. Delete an upload or choose a smaller file.':'Could not save this file. Check browser storage permission.');}
      });
    });
    render();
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
  function initMusic(){
    const audio=$('#focus-audio'),track=$('#music-track'),toggle=$('#music-toggle'),card=$('.music-card');
    if(!audio||!track||!toggle||!card)return;
    const options=Array.from(track.options);
    const wrap=document.createElement('div');wrap.className='music-player-enhanced';
    const title=document.createElement('strong');title.className='music-current-title';
    const cover=document.createElement('div');cover.className='music-headphone-icon';cover.setAttribute('aria-hidden','true');
    cover.innerHTML='<div class="music-particles" aria-hidden="true">'+Array.from({length:12},(_,i)=>'<i style="--p:'+i+'"></i>').join('')+'</div><svg viewBox="0 0 160 110" role="img" aria-label="Headphones" xmlns="http://www.w3.org/2000/svg"><path d="M25 59V48a55 55 0 0 1 110 0v11" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><rect x="16" y="51" width="25" height="43" rx="10" fill="none" stroke="currentColor" stroke-width="8"/><rect x="119" y="51" width="25" height="43" rx="10" fill="none" stroke="currentColor" stroke-width="8"/><path d="M66 69h7l5-13 7 27 6-17h7" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const seekRow=document.createElement('div');seekRow.className='music-seek-row';
    const current=document.createElement('span');current.className='music-time-current';current.textContent='00:00';
    const seek=document.createElement('input');seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.className='music-seek';seek.setAttribute('aria-label','Seek track');
    const total=document.createElement('span');total.className='music-time-total';total.textContent='00:00';seekRow.append(current,seek,total);
    const controls=document.createElement('div');controls.className='music-player-controls';
    const prev=document.createElement('button'),play=document.createElement('button'),next=document.createElement('button');
    prev.type=play.type=next.type='button';prev.textContent='|◀';next.textContent='▶|';play.textContent='▶';
    prev.setAttribute('aria-label','Previous track');next.setAttribute('aria-label','Next track');play.setAttribute('aria-label','Play music');play.className='music-main-play';controls.append(prev,play,next);
    const volumeRow=document.createElement('div');volumeRow.className='music-volume-row';
    const quiet=document.createElement('button');quiet.type='button';quiet.className='music-volume-icon music-volume-icon-small';quiet.setAttribute('aria-label','Mute');quiet.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/></svg>';
    const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='1';volume.step='0.01';volume.value='1';volume.className='music-volume';volume.setAttribute('aria-label','Music volume');
    const loud=document.createElement('button');loud.type='button';loud.className='music-volume-icon music-volume-icon-large';loud.setAttribute('aria-label','Set full volume');loud.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M15 8a6 6 0 0 1 0 8M17.5 5.5a9.5 9.5 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    volumeRow.append(quiet,volume,loud);
    const playlistToggle=document.createElement('button');playlistToggle.type='button';playlistToggle.className='music-playlist-toggle';playlistToggle.textContent='Playlist';playlistToggle.setAttribute('aria-expanded','false');
    const list=document.createElement('div');list.className='music-track-list';list.hidden=true;
    options.forEach((option,i)=>{const item=document.createElement('button');item.type='button';item.textContent=option.textContent||('Track '+(i+1));item.addEventListener('click',()=>selectTrack(i,true));list.appendChild(item);});
    track.hidden=true;toggle.hidden=true;
    const equalizer=document.createElement('div');equalizer.className='music-equalizer';equalizer.setAttribute('aria-hidden','true');for(let n=0;n<25;n++){const bar=document.createElement('i');bar.style.setProperty('--bar',String(n));equalizer.appendChild(bar);}
    wrap.append(title,cover,equalizer,seekRow,controls,volumeRow,playlistToggle,list);card.appendChild(wrap);
    watchVisibleMotion(wrap,'music-in-view');
    let index=Math.max(0,track.selectedIndex),lastVolume=1;
    const themes=[
      {cls:'track-theme-wave',title:'🎧 TRACK 1'},
      {cls:'track-theme-wave',title:'🎧 TRACK 2'},
      {cls:'track-theme-fire',title:'🔥 BEAST MODE 🔥'},
      {cls:'track-theme-sunrise',title:'🌅 RISE AGAIN'},
      {cls:'track-theme-lightning',title:'⚡ NO EXCUSES ⚡'},
      {cls:'track-theme-steel',title:'💪 STAY HARD'}
    ];
    const fmt=value=>{if(!Number.isFinite(value)||value<0)return '00:00';const n=Math.floor(value);return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};
    const sync=()=>{
      const theme=themes[index]||{cls:'track-theme-wave',title:options[index]?.textContent||'FOCUS MUSIC'};
      wrap.classList.remove('track-theme-wave','track-theme-fire','track-theme-sunrise','track-theme-lightning','track-theme-steel');
      wrap.classList.add(theme.cls);title.textContent=theme.title;
      list.querySelectorAll('button').forEach((item,i)=>{item.classList.toggle('is-current',i===index);item.setAttribute('aria-current',i===index?'true':'false');});
    };
    const syncPlayback=()=>{const active=!audio.paused&&!audio.ended;wrap.classList.toggle('is-playing',active);play.textContent=active?'Ⅱ':'▶';play.setAttribute('aria-label',active?'Pause music':'Play music');};
    async function selectTrack(i,autoplay){
      index=(i+options.length)%options.length;track.selectedIndex=index;audio.pause();audio.src=options[index].value;audio.load();sync();syncPlayback();seek.value='0';current.textContent='00:00';total.textContent='00:00';
      if(autoplay){try{await audio.play();}catch(_){showToast('Music could not play on this device.');}}
      syncPlayback();
    }
    prev.addEventListener('click',()=>selectTrack(index-1,true));
    next.addEventListener('click',()=>selectTrack(index+1,true));
    play.addEventListener('click',async()=>{if(!audio.src)await selectTrack(index,false);if(audio.paused){try{await audio.play();}catch(_){showToast('Music could not play on this device.');}}else audio.pause();syncPlayback();});
    playlistToggle.addEventListener('click',()=>{list.hidden=!list.hidden;playlistToggle.setAttribute('aria-expanded',String(!list.hidden));playlistToggle.classList.toggle('is-open',!list.hidden);});
    audio.addEventListener('loadedmetadata',()=>{total.textContent=fmt(audio.duration);});
    audio.addEventListener('timeupdate',()=>{current.textContent=fmt(audio.currentTime);if(Number.isFinite(audio.duration)&&audio.duration>0)seek.value=String(Math.round(audio.currentTime/audio.duration*1000));});
    seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=audio.duration*Number(seek.value)/1000;});
    volume.addEventListener('input',()=>{const v=Number(volume.value);if(v>0)lastVolume=v;audio.volume=v;audio.muted=v===0;quiet.setAttribute('aria-label',audio.muted?'Unmute':'Mute');});
    quiet.addEventListener('click',()=>{if(audio.muted||audio.volume===0){audio.muted=false;audio.volume=lastVolume||1;volume.value=String(audio.volume);}else{lastVolume=audio.volume||Number(volume.value)||1;audio.muted=true;}quiet.setAttribute('aria-label',audio.muted?'Unmute':'Mute');quiet.classList.toggle('is-muted',audio.muted);});
    loud.addEventListener('click',()=>{audio.muted=false;audio.volume=1;lastVolume=1;volume.value='1';quiet.setAttribute('aria-label','Mute');quiet.classList.remove('is-muted');});
    audio.volume=1;
    audio.addEventListener('ended',()=>selectTrack(index+1,true));
    audio.addEventListener('pause',syncPlayback);
    audio.addEventListener('play',syncPlayback);
    sync();syncPlayback();
  }
  function initStudyTips(){
    const viewer=$('#study-tips-viewer'),open=$('#study-tips-open'),close=$('#study-tips-close');
    if(!viewer||!open||!close)return;
    const hide=()=>{viewer.hidden=true;};
    open.addEventListener('click',()=>{viewer.hidden=false;});
    close.addEventListener('click',hide);
    viewer.addEventListener('click',event=>{if(event.target===viewer)hide();});
  }
  const DAY_MS=86400000,dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),dateFromKey=k=>new Date(k+'T00:00:00');
  function completedDays(){const saved=Array.isArray(state.completedDays)?state.completedDays:[];const derived=Object.entries(state.days||{}).filter(([,d])=>Boolean(d.completed)||(Array.isArray(d.tasks)&&d.tasks.length===12&&d.tasks.every(Boolean))).map(([k])=>k);return Array.from(new Set([...saved,...derived])).sort();}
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
    if(!clean)return '@itz_vicky_empire';
    return clean.startsWith('@')?clean:'@'+clean;
  }
  function getInstagramId(){
    let saved='';
    try{saved=localStorage.getItem(INSTAGRAM_ID_KEY)||'';}catch(_){}
    const normalized=normalizeInstagramId(saved);
    try{localStorage.setItem(INSTAGRAM_ID_KEY,normalized);}catch(_){}
    return normalized;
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
        if(['purple','green','blue','yellow'].includes(theme||'')){
          document.body.dataset.theme=theme;
          const themeColors={purple:'#bd91ff',green:'#65d6a0',blue:'#8292ff',yellow:'#e7c45f'};const themeMeta=$('meta[name="theme-color"]');if(themeMeta)themeMeta.setAttribute('content',themeColors[theme]);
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
    const preview=$('#vault-photo-preview'),previewImage=$('#vault-preview-image'),previewDay=$('#vault-preview-day'),saveButton=$('#vault-save-photo'),downloadButton=$('#vault-download-photo');
    const viewerBack=$('#vault-viewer-back'),viewerHold=$('#vault-viewer-hold');
    const viewerImage=$('#vault-viewer-image'),viewerMeta=$('#vault-viewer-meta');
    const deleteButton=$('#vault-delete-photo'),compare=$('#vault-compare-open');
    const comparePanel=$('#vault-compare-panel'),compareClose=$('#vault-compare-close');
    const compareDay1=$('#vault-compare-day1'),compareToday=$('#vault-compare-today');
    const dayPill=$('.day-chip'),bottomNav=$('.bottom-nav');
    if(!screen||!viewer||!gallery||!input||!add||!dayPill)return;
    const DB_NAME='my-life-transformation-vault-v1',STORE='vaultPhotos';
    let dbPromise=null,records=[],urls=[],activeRecord=null,uploadedThisVisit=false;
    let holdTimer=null,holdFrame=0,holdStart=0,holdPointer=null,holdComplete=false;
    let revealTimer=null,revealPointer=null;
    const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
    const dayNumber=()=>{const n=Number($('.day-chip strong')?.textContent);return Number.isFinite(n)&&n>0?n:1;};
    const openDB=()=>{
      if(dbPromise)return dbPromise;
      dbPromise=new Promise((resolve,reject)=>{
        if(!('indexedDB'in window)){reject(new Error('IndexedDB unavailable'));return;}
        const request=indexedDB.open(DB_NAME,2);
        request.onupgradeneeded=event=>{
          const db=request.result,tx=request.transaction;
          if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});
          if(event.oldVersion<2&&db.objectStoreNames.contains('photos')){
            const legacy=tx.objectStore('photos').getAll();
            legacy.onsuccess=()=>{const target=tx.objectStore(STORE);(legacy.result||[]).forEach(item=>target.put({...item,id:'legacy-'+item.date}));};
          }
        };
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
      card.dataset.vaultId=record.id;card.tabIndex=0;
      const image=document.createElement('img');image.src=makeUrl(record.blob);image.alt='Private workout photo from Day '+record.day;image.draggable=false;
      const actions=document.createElement('div');actions.className='vault-photo-actions';
      const trash=document.createElement('button');trash.type='button';trash.className='vault-photo-action vault-trash';trash.setAttribute('aria-label','Delete photo');trash.textContent='♜';
      actions.append(trash);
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
      preview.hidden=true;previewImage.removeAttribute('src');previewDay.hidden=true;input.value='';
      let shouldPlay=uploadedThisVisit;try{
        const day=today(),pending=localStorage.getItem('mls-vault-upload-date-v1'),played=localStorage.getItem('mls-keep-working-played-date-v1');
        shouldPlay=(pending===day||uploadedThisVisit)&&played!==day;
      }catch(_){}
      uploadedThisVisit=false;closeViewer();screen.hidden=true;screen.classList.remove('is-open');document.body.classList.remove('vault-open');
      if(bottomNav)bottomNav.style.display='';if(comparePanel)comparePanel.hidden=true;revokeUrls();records=[];
      if(shouldPlay)playKeep();else showPage('home');
    };
    const compressPhoto=async(file,day)=>{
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
      ctx.textAlign='center';ctx.textBaseline='top';ctx.font='800 '+Math.max(24,Math.round(canvas.width*.065))+'px Arial,sans-serif';ctx.lineWidth=Math.max(3,Math.round(canvas.width*.006));ctx.strokeStyle='rgba(0,0,0,.48)';ctx.fillStyle='#fff';
      const label='DAY '+String(day).padStart(2,'0'),x=canvas.width/2,y=Math.max(16,Math.round(canvas.height*.035));ctx.strokeText(label,x,y);ctx.fillText(label,x,y);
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
      input.value='';input.click();
    });
    input.addEventListener('change',()=>{
      const file=input.files&&input.files[0];if(!file)return;
      preview.hidden=false;saveButton.disabled=true;previewImage.removeAttribute('src');previewImage.alt='';
      previewDay.hidden=true;
      const reader=new FileReader();
      reader.onload=()=>{
        if(typeof reader.result!=='string')return;
        previewImage.onload=()=>{previewDay.hidden=false;saveButton.disabled=false;};
        previewImage.onerror=()=>{previewImage.removeAttribute('src');preview.hidden=true;showToast('Could not preview this photo. Please choose another image.');};
        previewImage.src=reader.result;
        const day=dayNumber();previewDay.textContent='DAY '+String(day).padStart(2,'0');
        preview.dataset.selectedDay=String(day);
      };
      reader.onerror=()=>{preview.hidden=true;showToast('Could not read this photo. Please choose another image.');};
      reader.readAsDataURL(file);
    });
    let vaultSaveInProgress=false;
    saveButton.addEventListener('click',async()=>{
      if(vaultSaveInProgress)return;
      const file=input.files&&input.files[0];
      if(!file){showToast('Please select a photo first.');return;}
      vaultSaveInProgress=true;saveButton.disabled=true;
      const originalLabel=saveButton.textContent;saveButton.textContent='SAVING...';
      try{
        const day=Number(preview.dataset.selectedDay)||dayNumber(),date=today();
        const blob=await compressPhoto(file,day);
        if(!blob||!blob.size)throw new Error('Photo processing returned an empty file.');
        const latest=await readAll();
        const existingToday=latest.find(item=>item.date===date);
        const id=existingToday?existingToday.id:'photo-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
        const savedRecord={id,date,day,blob,mime:'image/jpeg',updatedAt:Date.now()};
        const db=await openDB();
        await new Promise((resolve,reject)=>{
          let tx;
          try{tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(savedRecord);}
          catch(error){reject(error);return;}
          tx.oncomplete=()=>resolve();
          tx.onerror=()=>reject(tx.error||new Error('IndexedDB could not save this photo.'));
          tx.onabort=()=>reject(tx.error||new Error('Photo save was cancelled.'));
        });
        const refreshed=await readAll();
        const confirmed=refreshed.find(item=>item.id===id);
        if(!confirmed||!confirmed.blob||!confirmed.blob.size)throw new Error('Save could not be verified in the Vault.');
        records=refreshed;render();
        preview.hidden=true;previewImage.removeAttribute('src');previewDay.hidden=true;input.value='';
        uploadedThisVisit=true;try{localStorage.setItem('mls-vault-upload-date-v1',date);}catch(_){}
        showToast('Photo saved privately in Vault.');
      }catch(error){
        showToast(error&&error.message?error.message:'Could not save this photo. Please try again.');
      }finally{
        vaultSaveInProgress=false;saveButton.disabled=false;saveButton.textContent=originalLabel||'SAVE IN VAULT';
      }
    });
    const deletePhoto=async id=>{
      if(!window.confirm('Delete this workout photo permanently?'))return;
      try{await transact('readwrite',store=>store.delete(id));records=await readAll();render();showToast('Photo deleted.');}
      catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}
    };
    const onCardClick=event=>{
      const control=event.target.closest('button');if(control)return;
      const card=event.target.closest('[data-vault-id]');if(!card)return;
      const record=records.find(item=>item.id===card.dataset.vaultId);if(record)openViewer(record);
    };
    const bindCardHolds=root=>{
      root.querySelectorAll('[data-vault-id]').forEach(card=>{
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
        card.querySelector('.vault-trash')?.addEventListener('click',event=>{
          event.preventDefault();event.stopPropagation();deletePhoto(card.dataset.vaultId);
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
    downloadButton.addEventListener('click',()=>{
      if(!activeRecord)return;
      const url=URL.createObjectURL(activeRecord.blob),link=document.createElement('a');
      link.href=url;link.download='DAY-'+String(activeRecord.day).padStart(2,'0')+'-PRIVATE-VAULT.jpg';
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
    });
    deleteButton.addEventListener('click',async()=>{
      if(!activeRecord)return;
      if(!window.confirm('Delete this workout photo permanently?'))return;
      const id=activeRecord.id;
      try{await transact('readwrite',store=>store.delete(id));closeViewer();records=await readAll();render();showToast('Photo deleted.');}
      catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}
    });
    back.addEventListener('click',closeVault);
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(comparePanel&&!comparePanel.hidden)comparePanel.hidden=true;else if(!viewer.hidden)closeViewer();else if(!screen.hidden)closeVault();}});
  }
  function playDayVideo(file,returnPage,onPlaying){
 const screen=$('#day-video-screen'),video=$('#day-complete-video'),skip=$('#day-video-skip'),play=$('#day-video-play'),spinner=$('#day-video-spinner');
 if(!screen||!video||!skip||!play){showPage(returnPage||'tasks');return;}
 let finished=false,started=false;
 const finish=()=>{if(finished)return;finished=true;document.removeEventListener('keydown',onKey);video.pause();video.removeAttribute('src');video.preload='none';video.load();if(spinner)spinner.hidden=true;setOverlay(screen,false);screen.hidden=true;play.hidden=true;showPage(returnPage||'tasks');};
 const onKey=e=>{if(e.key==='Escape'&&!screen.hidden)finish();};
 const showButton=()=>{play.hidden=false;play.textContent='▶';if(spinner)spinner.hidden=true;};
 const begin=()=>{started=true;play.hidden=true;if(spinner)spinner.hidden=false;video.preload='none';video.poster='IMG_06d976ce-2857-4f93-b098-7e61440a5007.jpg';video.muted=false;video.volume=1;video.src=file;video.load();const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{started=false;showButton();});};
 skip.textContent='×';skip.setAttribute('aria-label','Close video');skip.onclick=finish;video.onended=finish;video.onerror=()=>{started=false;showButton();play.textContent='Tap to retry';};
 video.onplaying=()=>{started=true;if(spinner)spinner.hidden=true;play.hidden=true;if(onPlaying)onPlaying();};video.onwaiting=()=>{if(started&&spinner)spinner.hidden=false;};
 video.onpause=()=>{if(!video.ended&&!finished){started=false;showButton();}};
 play.textContent='▶';play.hidden=false;play.onclick=()=>{if(!video.src){begin();return;}if(video.paused){started=true;play.hidden=true;if(spinner)spinner.hidden=false;const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{started=false;showButton();});}else{video.pause();}};
 video.onclick=()=>{if(!video.src){begin();return;}if(video.paused){started=true;play.hidden=true;if(spinner)spinner.hidden=false;const attempt=video.play();if(attempt&&attempt.catch)attempt.catch(()=>{started=false;showButton();});}else video.pause();};
 video.pause();video.removeAttribute('src');video.preload='none';video.poster='IMG_06d976ce-2857-4f93-b098-7e61440a5007.jpg';video.muted=false;if(spinner)spinner.hidden=true;screen.hidden=false;setOverlay(screen,true);document.addEventListener('keydown',onKey);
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
 const trigger=$('#complete-day-button'),modal=$('#complete-day-confirm'),pct=$('#complete-day-percentage'),cancel=$('#complete-day-cancel'),accept=$('#complete-day-accept');if(!trigger||!modal||!pct||!cancel||!accept)return;
 const close=()=>{setOverlay(modal,false);modal.hidden=true;};const refreshGate=()=>{const locked=new Date().getHours()<18;trigger.disabled=locked;trigger.textContent=locked?'Complete Day opens after 6 PM':'Complete Day';trigger.setAttribute('aria-label',trigger.textContent);};refreshGate();
 trigger.addEventListener('click',()=>{refreshGate();const day=getDay();if(new Date().getHours()<18)return;if(day.completed||day.closed){showToast("Today's tasks are already completed.");return;}pct.textContent='Today completion: '+calculateScore()+'%';modal.hidden=false;setOverlay(modal,true);});cancel.addEventListener('click',close);
 accept.addEventListener('click',()=>{const day=getDay();if(day.completed||day.closed){close();return;}const score=calculateScore();day.completed=true;day.completedPercentage=score;day.completedAt=Date.now();state.completedDays=Array.from(new Set([...(Array.isArray(state.completedDays)?state.completedDays:[]),todayKey()]));saveAppState();renderCalendar();updateDashboard();close();if(score<50)playDayVideo('devil-dialogue.mp4','tasks');else if(score<=70)playDayVideo('videos/nottherealyeash_20261227_194317532.mp4','tasks');else if(score<=90)playDayVideo('videos/cooleditz_r_20261227_195935314.mp4','tasks');else if(score<100)playDayVideo('videos/arul_prakash_16_20261227_195558103.mp4','tasks');else playKeepOncePerDay('tasks');});
}

  function initResetAccount(){
    const trigger=$('#reset-account-button'),modal=$('#reset-account-confirm');
    const cancel=$('#reset-account-cancel'),accept=$('#reset-account-accept');
    if(!trigger||!modal||!cancel||!accept)return;
    const close=()=>{setOverlay(modal,false);modal.hidden=true;};
    trigger.addEventListener('click',()=>{modal.hidden=false;setOverlay(modal,true);});
    cancel.addEventListener('click',close);
    modal.addEventListener('click',event=>{if(event.target===modal)close();});
    accept.addEventListener('click',async()=>{
      accept.disabled=true;
      try{
        const keys=[];
        for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key&&(key.startsWith('my-life-')||key.startsWith('mls-')))keys.push(key);}
        keys.forEach(key=>localStorage.removeItem(key));
        const databases=[
          ['challenge365-media-v1',1,['uploads']],
          ['my-life-transformation-vault-v1',2,['vaultPhotos']],
          ['mls-profile-photo-v1',1,['photos']]
        ];
        await Promise.all(databases.map(([name,version,stores])=>new Promise(resolve=>{
          let request;
          try{request=indexedDB.open(name,version);}catch(_){resolve();return;}
          request.onupgradeneeded=()=>{};
          request.onerror=()=>resolve();
          request.onblocked=()=>resolve();
          request.onsuccess=()=>{
            const db=request.result;
            try{
              const available=stores.filter(store=>db.objectStoreNames.contains(store));
              if(!available.length){db.close();resolve();return;}
              const tx=db.transaction(available,'readwrite');
              available.forEach(store=>tx.objectStore(store).clear());
              tx.oncomplete=()=>{db.close();resolve();};
              tx.onerror=()=>{db.close();resolve();};
              tx.onabort=()=>{db.close();resolve();};
            }catch(_){db.close();resolve();}
          };
        })));
        state=null;
        if(midnightCloseTimer!==null){clearTimeout(midnightCloseTimer);midnightCloseTimer=null;}
        close();
        const auth=$('#auth-screen'),heading=$('#auth-heading'),subtitle=$('#auth-subtitle'),form=$('#auth-create-form'),continueButton=$('#auth-continue-button'),nameInput=$('#account-name');
        if(heading)heading.innerHTML='Create <span>account.</span>';
        if(subtitle)subtitle.textContent='Start your journey with your name.';
        if(form)form.hidden=false;
        if(continueButton)continueButton.hidden=true;
        if(nameInput)nameInput.value='';
        if(auth)setOverlay(auth,true);
        showToast('Account reset. Start fresh from Day 1.');
      }catch(_){showToast('Reset could not be completed. Please try again.');}
      finally{accept.disabled=false;}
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
  let leaderboardLastSyncAt=0;
  function getLeaderboardPlayerId(create=false){let id='';try{id=localStorage.getItem(LEADERBOARD_ID_KEY)||'';}catch(_){}if(id||!create||!state?.account?.name)return id;const login=String(state.account.name).trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'player';id='mls-login-'+login.slice(0,48);try{localStorage.setItem(LEADERBOARD_ID_KEY,id);}catch(_){}return id;}
  function leaderboardDayNumber(){
    const start=new Date((state?.createdAt||todayKey())+'T00:00:00'),now=new Date(todayKey()+'T00:00:00');
    return Math.min(365,Math.max(1,Math.floor((now-start)/86400000)+1));
  }
  function leaderboardWeekXP(){
    let total=0;const today=new Date(todayKey()+'T00:00:00');
    for(let i=0;i<7;i++){const d=new Date(today);d.setDate(today.getDate()-i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const entry=state?.days?.[key];if(entry)total+=(Array.isArray(entry.earnedTasks)?entry.earnedTasks.filter(Boolean).length*10:0)+(Number(entry.earnedWater)||0);}
    return Math.max(0,total);
  }
  async function getLeaderboardAvatarData(){try{const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('mls-profile-photo-v1',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});let blob=null;if(db.objectStoreNames.contains('photos'))blob=await new Promise((resolve,reject)=>{const req=db.transaction('photos','readonly').objectStore('photos').get('avatar');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});db.close();if(!blob){const img=$('#profile-photo-preview');if(img?.src?.startsWith('blob:'))blob=await(await fetch(img.src)).blob();}if(!blob)return '';const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const side=Math.min(bitmap.width,bitmap.height),sx=(bitmap.width-side)/2,sy=(bitmap.height-side)/2;canvas.getContext('2d').drawImage(bitmap,sx,sy,side,side,0,0,128,128);bitmap.close();return canvas.toDataURL('image/jpeg',.62);}catch(_){return '';}}
  async function leaderboardPlayerPayload(){return {id:getLeaderboardPlayerId(true),name:getDisplayName(),instagram:getInstagramId(),avatar:await getLeaderboardAvatarData(),xp:calculateXP(),streak:calculateStreak(),day:leaderboardDayNumber(),week_xp:leaderboardWeekXP(),updated_at:new Date().toISOString()};}
  async function upsertLeaderboardPlayer(){
    if(!state||!String(state.account?.name||'').trim())return false;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const payload=await leaderboardPlayerPayload();const response=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?on_conflict=id',{method:'POST',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(payload),signal:controller.signal});
      if(!response.ok)throw new Error('sync');leaderboardLastSyncAt=Date.now();return true;
    }finally{clearTimeout(timer);}
  }
  const DISPLAY_NAME_KEY='mls-display-name-v1';
  function getDisplayName(){try{return String(localStorage.getItem(DISPLAY_NAME_KEY)||state?.account?.name||'Player').trim()||'Player';}catch(_){return String(state?.account?.name||'Player').trim()||'Player';}}
  function updateProfileIdentity(){if(!state)return;const name=getDisplayName(),day=leaderboardDayNumber();const set=(id,v)=>{const n=$('#'+id);if(n)n.textContent=String(v);};set('profile-name',name);set('profile-photo-initial',Array.from(name)[0].toUpperCase());set('brand-avatar-initial',Array.from(name)[0].toUpperCase());set('profile-day-text','Day '+day+' of becoming more consistent.');}
  function initProfilePhoto(){
    const avatar=$('#profile-account-avatar'),input=$('#profile-photo-input'),preview=$('#profile-photo-preview'),initial=$('#profile-photo-initial'),editor=$('#profile-name-editor'),nameInput=$('#profile-display-name-input');if(!avatar||!input||!preview||!initial)return;
    const dbOpen=()=>new Promise((resolve,reject)=>{const req=indexedDB.open('mls-profile-photo-v1',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('photos'))req.result.createObjectStore('photos');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const show=blob=>{const hi=$('#brand-avatar-image'),hm=$('#brand-avatar-initial');if(!blob){preview.hidden=true;preview.removeAttribute('src');initial.hidden=false;if(hi){hi.hidden=true;hi.removeAttribute('src');}if(hm)hm.hidden=false;return;}const u=URL.createObjectURL(blob);preview.onload=()=>URL.revokeObjectURL(u);preview.src=u;preview.hidden=false;initial.hidden=true;if(hi){const hu=URL.createObjectURL(blob);hi.onload=()=>URL.revokeObjectURL(hu);hi.src=hu;hi.hidden=false;if(hm)hm.hidden=true;}};
    dbOpen().then(db=>{const req=db.transaction('photos','readonly').objectStore('photos').get('avatar');req.onsuccess=()=>show(req.result||null);}).catch(()=>{});
    if(nameInput)nameInput.value=getDisplayName();
    $('#profile-name-edit')?.addEventListener('click',()=>{if(editor)editor.hidden=!editor.hidden;if(nameInput)nameInput.value=getDisplayName();});
    $('#profile-name-save')?.addEventListener('click',()=>{const v=String(nameInput?.value||'').trim().replace(/\s+/g,' ').slice(0,32);if(!v){showToast('Enter a display name.');return;}try{localStorage.setItem(DISPLAY_NAME_KEY,v);}catch(_){}updateProfileIdentity();if(editor)editor.hidden=true;if(localStorage.getItem('mls-leaderboard-joined')==='1')upsertLeaderboardPlayer().catch(()=>{});showToast('Display name saved.');});
    const choose=()=>input.click();$('#profile-photo-change')?.addEventListener('click',choose);avatar.addEventListener('click',choose);
    input.addEventListener('change',()=>{const file=input.files&&input.files[0];if(!file||!file.type.startsWith('image/'))return;const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const scale=Math.min(1,320/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);cv.toBlob(blob=>{URL.revokeObjectURL(url);if(!blob)return;dbOpen().then(db=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(blob,'avatar');tx.oncomplete=()=>{show(blob);if(localStorage.getItem('mls-leaderboard-joined')==='1')upsertLeaderboardPlayer().catch(()=>{});};tx.onerror=()=>showToast('Photo could not be saved.');}).catch(()=>showToast('Photo could not be saved.'));},'image/jpeg',.72);};img.onerror=()=>URL.revokeObjectURL(url);img.src=url;});
    updateProfileIdentity();const instagram=$('#instagram-id-input');if(instagram){instagram.value=getInstagramId();const save=()=>{const v=normalizeInstagramId(instagram.value);instagram.value=v;try{localStorage.setItem(INSTAGRAM_ID_KEY,v);localStorage.setItem('my-life-system-instagram-id',v);}catch(_){}if(localStorage.getItem('mls-leaderboard-joined')==='1')upsertLeaderboardPlayer().catch(()=>{});};instagram.addEventListener('change',save);instagram.addEventListener('blur',save);}
  }
  function initLeaderboard(){
    const board=$('#leaderboard-screen'),list=$('#leaderboard-list'),status=$('#leaderboard-status');let joined=false,seq=0,own=null;
    const norm=v=>String(v||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
    const myId=()=>norm(getLeaderboardPlayerId()),myNames=[norm(state?.account?.name),norm(getDisplayName())].filter(Boolean);
    const match=rows=>rows.find(r=>(myId()&&norm(r.id)===myId())||(norm(r.name)&&myNames.includes(norm(r.name)))||(norm(r.instagram)&&norm(r.instagram)===norm(getInstagramId())))||null;
    const actions=()=>{const jn=$('#leaderboard-join'),lv=$('#leaderboard-leave');if(jn)jn.hidden=joined;if(lv)lv.hidden=!joined;if(joined)status.textContent='You are in the leaderboard.';};
    const setJoined=v=>{joined=!!v;try{if(joined)localStorage.setItem('mls-leaderboard-joined','1');else localStorage.removeItem('mls-leaderboard-joined');}catch(_){}actions();};
    const empty=m=>{list.replaceChildren();own=null;setJoined(false);status.textContent=m;};
    const stars=n=>Math.max(0,Math.min(5,Math.floor(Math.max(0,n)/20)+1));
    const dedupe=rows=>{const seenIds=new Set(),seenInstagram=new Set(),unique=[],duplicates=[];rows.forEach(r=>{const id=norm(r.id),ig=norm(r.instagram),duplicate=(id&&seenIds.has(id))||(ig&&seenInstagram.has(ig));if(duplicate){duplicates.push(r);return;}if(id)seenIds.add(id);if(ig)seenInstagram.add(ig);unique.push(r);});return {unique,duplicates};};
    const render=rows=>{list.replaceChildren();rows.forEach((r,i)=>{const pts=Math.max(0,Number(r.xp)||0),item=document.createElement('article');item.className='leaderboard-v3-row'+(match([r])?' is-current-player':'');const rank=document.createElement('b');rank.className='leaderboard-v3-rank';rank.textContent=i===0?'🥇':i===1?'🥈':i===2?'🥉':String(i+1);const av=document.createElement('span');av.className='leaderboard-v3-avatar';if(r.avatar){const im=document.createElement('img');im.src=r.avatar;im.alt='';im.loading='lazy';av.appendChild(im);}else av.textContent=Array.from(String(r.name||'P'))[0].toUpperCase();const person=document.createElement('span');person.className='leaderboard-v3-person';const nm=document.createElement('strong');nm.textContent=r.name||'Player';const ig=document.createElement('small');ig.textContent='◎ '+String(r.instagram||'');const dy=document.createElement('small');dy.textContent='▦ Day '+Number(r.day||1);person.append(nm,ig,dy);const st=document.createElement('span');st.className='leaderboard-v3-stars';st.textContent='★'.repeat(stars(Number(r.xp)||0))+'☆'.repeat(5-stars(Number(r.day_points)||0));const sc=document.createElement('b');sc.className='leaderboard-v3-points';sc.textContent=pts.toLocaleString('en-IN')+'\nXP';item.append(rank,av,person,st,sc);list.appendChild(item);});status.textContent=joined?'You are in the leaderboard.':'';};
    async function load(){status.textContent='Loading players…';const n=++seq,ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6500);try{const res=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?select=id,name,instagram,avatar,xp,day,updated_at&limit=500',{headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey},signal:ctl.signal});if(!res.ok)throw Error('fetch');const data=await res.json();if(n!==seq)return;const sorted=(Array.isArray(data)?data:[]).sort((a,b)=>(Number(b.xp)||0)-(Number(a.xp)||0)||(Number(b.day)||0)-(Number(a.day)||0));const result=dedupe(sorted),rows=result.unique;if(result.duplicates.length)result.duplicates.forEach(r=>{if(r.id)fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?id=eq.'+encodeURIComponent(r.id),{method:'DELETE',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,Prefer:'return=minimal'}}).catch(()=>{});});own=match(rows);setJoined(!!own);if(!rows.length){empty('No players yet. Be the first to join.');return;}render(rows);}catch(_){if(n===seq)empty('Could not load players. You can still join.');}finally{clearTimeout(timer);}}
    document.addEventListener('click',e=>{if(e.target.closest('#leaderboard-open')){e.preventDefault();let unlocked=false;try{unlocked=localStorage.getItem('mls-leaderboard-join-code-ok-v1')==='1';}catch(_){}if(!unlocked){const entered=window.prompt('Enter Join Code');if(entered===null)return;if(entered.trim().toUpperCase()!=='LIFE365'){showToast('Wrong code bro, LIFE365 try pannu');return;}try{localStorage.setItem('mls-leaderboard-join-code-ok-v1','1');}catch(_){showToast('Could not save join code on this device.');return;}}board.hidden=false;setJoined(false);load();}if(e.target.closest('[data-close-focus="leaderboard"]'))board.hidden=true;});
    const copyJoinText=async text=>{try{await navigator.clipboard.writeText(text);showToast('Copied! Share pannunga.');}catch(_){const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();try{document.execCommand('copy');showToast('Copied! Share pannunga.');}catch(__){showToast('Copy failed.');}area.remove();}};
    $('#leaderboard-copy-code')?.addEventListener('click',()=>copyJoinText('LIFE365'));
    $('#leaderboard-share-code')?.addEventListener('click',()=>copyJoinText('MY LIFE SYSTEM 365 Leaderboard Join Code: LIFE365\nApp Link: https://godmode365.github.io/challenge365/install.html'));
    $('#leaderboard-join')?.addEventListener('click',async()=>{if(joined)return;const btn=$('#leaderboard-join');if(btn){btn.disabled=true;btn.textContent='Joining…';}try{await upsertLeaderboardPlayer();own={id:getLeaderboardPlayerId(),name:getDisplayName()};setJoined(true);await load();}catch(_){setJoined(false);showToast('Could not join. Check your connection.');}finally{if(btn){btn.disabled=false;btn.textContent='Join Leaderboard　→';actions();}}});
    $('#leaderboard-leave')?.addEventListener('click',async()=>{if(!confirm('Leave the leaderboard? Your entry will be deleted.'))return;const btn=$('#leaderboard-leave'),id=own?.id||getLeaderboardPlayerId();if(btn)btn.disabled=true;try{const res=await fetch(LEADERBOARD_CONFIG.url+'/rest/v1/players?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{apikey:LEADERBOARD_CONFIG.anonKey,Authorization:'Bearer '+LEADERBOARD_CONFIG.anonKey,Prefer:'return=minimal'}});if(!res.ok)throw Error('delete');own=null;setJoined(false);$('#leaderboard-join').hidden=false;$('#leaderboard-leave').hidden=true;await load();}catch(_){showToast('Could not leave. Check your connection.');}finally{if(btn)btn.disabled=false;}});
  }
  
function initV79TaskTools(){
 const list=$('#daily-task-list'),toggle=$('#change-task-toggle');if(!list||!toggle)return;
 const nameKey='my-life-task-names-v1',unlockKey='my-life-skill-channels-unlocked-v1',pinKey='my-life-secret-pin-v1',slotsKey='my-life-skill-custom-channels-v1';
 let names={};try{names=JSON.parse(localStorage.getItem(nameKey)||'{}')||{};}catch(_){}
 const rows=()=>$$('.task-row',list);rows().forEach((r,i)=>{if(names[i]!==undefined){const n=$('.task-name',r);if(n)n.textContent=String(names[i]);}});
 let edit=false;const apply=()=>{list.classList.toggle('task-edit-mode',edit);toggle.textContent='Change Task: '+(edit?'ON':'OFF');toggle.setAttribute('aria-pressed',String(edit));list.querySelectorAll('.task-edit').forEach(p=>{p.hidden=!edit;p.tabIndex=edit?0:-1;p.setAttribute('aria-hidden',String(!edit));});};
 toggle.addEventListener('click',()=>{edit=!edit;apply();});apply();
 list.addEventListener('click',e=>{const p=e.target.closest('.task-edit');if(!p||!edit)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();const r=p.closest('.task-row'),i=rows().indexOf(r),n=$('.task-name',r),v=prompt('Edit task name:',n?.textContent||'');if(v===null||!v.trim())return;const s=v.trim();if(n)n.textContent=s;names[i]=s;try{localStorage.setItem(nameKey,JSON.stringify(names));}catch(_){showToast('Could not save task name.');}},true);
 const co=$('#skill-channels-overlay');
 const openChannels=()=>setOverlay(co,true),closeChannels=()=>setOverlay(co,false);
 const skillLaunch=$('#skill-channels-launch');
 const skillLaunchImage=$('.skill-channels-launch-image',skillLaunch),skillLaunchFallback=$('.skill-channels-launch-fallback',skillLaunch);
 if(skillLaunchImage&&skillLaunchFallback){
  const showImage=()=>{skillLaunchImage.style.display='block';skillLaunchFallback.hidden=true;};
  const showFallback=()=>{skillLaunchImage.style.display='none';skillLaunchFallback.hidden=false;};
  skillLaunchImage.addEventListener('load',showImage,{once:true});skillLaunchImage.addEventListener('error',showFallback,{once:true});
  if(skillLaunchImage.complete){if(skillLaunchImage.naturalWidth)showImage();else showFallback();}
 }
 skillLaunch?.addEventListener('click',e=>{e.preventDefault();openChannels();});
 $('#skill-channels-close')?.addEventListener('click',closeChannels);
 co?.addEventListener('click',e=>{if(e.target===co)closeChannels();});
 const customList=$('#custom-channels-list'),addCustom=$('#custom-channel-add'),customForm=$('#custom-channel-form');
 const customTitle=$('#custom-channel-title'),customPurpose=$('#custom-channel-purpose'),customUrl=$('#custom-channel-url');
 const skillsPanel=co?.querySelector('.skills-panel');
 const readyMadeChannels=skillsPanel?Array.from(skillsPanel.children).filter(node=>node.matches('article.skills-channel-card')):[];
 const applyCreatorMode=()=>{
  let creator=false;try{creator=localStorage.getItem('my-life-skill-creator-mode-v1')==='1';}catch(_){}
  readyMadeChannels.forEach(card=>{card.hidden=!creator;});
  skillsPanel?.classList.toggle('creator-mode-off',!creator);
 };
 window.addEventListener('skill-creator-mode-change',applyCreatorMode);
 applyCreatorMode();
 const customSave=$('#custom-channel-save'),customCancel=$('#custom-channel-cancel');
 let editingIndex=null;
 const readCustom=()=>{try{const value=JSON.parse(localStorage.getItem(slotsKey)||'[]');return Array.isArray(value)?value:[];}catch(_){return [];}};
 const writeCustom=data=>{try{localStorage.setItem(slotsKey,JSON.stringify(data));return true;}catch(_){showToast('Could not save channel.');return false;}};
 const openCustomForm=index=>{
  const data=readCustom(),item=Number.isInteger(index)?(data[index]||{}):{};
  editingIndex=Number.isInteger(index)?index:null;
  customTitle.value=item.title||'';customPurpose.value=item.purpose||'';customUrl.value=item.url||'';
  customForm.hidden=false;addCustom.hidden=true;
  setTimeout(()=>{customForm.scrollIntoView({behavior:'smooth',block:'center'});customTitle.focus({preventScroll:true});},80);
 };
 const renderCustom=()=>{
  if(!customList)return;
  customList.replaceChildren();
  readCustom().forEach((item,index)=>{
   if(!item||!item.title||!item.url)return;
   const card=document.createElement('article');card.className='skills-channel-card custom-channel-card';
   const heading=document.createElement('h3');heading.textContent=item.title;
   const purpose=document.createElement('p');purpose.className='custom-channel-use';purpose.textContent=item.purpose||'';
   const link=document.createElement('a');link.className='custom-channel-open';link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open Channel';
   const manage=document.createElement('div');manage.className='custom-channel-manage';manage.hidden=true;
   const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';
   const del=document.createElement('button');del.type='button';del.textContent='Delete';
   edit.addEventListener('click',()=>openCustomForm(index));
   del.addEventListener('click',()=>{
    if(!confirm('Delete this custom channel?'))return;
    const data=readCustom();data.splice(index,1);
    if(writeCustom(data)){renderCustom();showToast('Channel deleted.');}
   });
   manage.append(edit,del);card.append(heading,purpose,link,manage);
   let pressTimer=0;
   const stopPress=()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=0;}};
   card.addEventListener('pointerdown',event=>{
    if(event.target.closest('a,button'))return;
    stopPress();pressTimer=setTimeout(()=>{manage.hidden=false;pressTimer=0;},600);
   });
   ['pointerup','pointerleave','pointercancel'].forEach(type=>card.addEventListener(type,stopPress));
   card.addEventListener('contextmenu',event=>{event.preventDefault();manage.hidden=false;});
   customList.append(card);
  });
 };
 addCustom?.addEventListener('click',()=>openCustomForm(null));
 customCancel?.addEventListener('click',()=>{
  customForm.hidden=true;addCustom.hidden=false;editingIndex=null;
  customTitle.value='';customPurpose.value='';customUrl.value='';
 });
 customSave?.addEventListener('click',()=>{
  const title=customTitle.value.trim(),purpose=customPurpose.value.trim(),rawUrl=customUrl.value.trim();
  if(!title||!rawUrl){showToast('Name and link podu bro.');return;}
  let parsed;try{parsed=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl)?rawUrl:'https://'+rawUrl);}catch(_){showToast('Valid YouTube link podu.');return;}
  const host=parsed.hostname.toLowerCase().replace(/^www\./,'');
  if(!['youtube.com','youtu.be','m.youtube.com'].includes(host)||!['http:','https:'].includes(parsed.protocol)){showToast('Valid YouTube link podu.');return;}
  const data=readCustom(),item={title,purpose,url:parsed.href};
  if(editingIndex===null)data.push(item);else data[editingIndex]=item;
  if(writeCustom(data)){
   customForm.hidden=true;addCustom.hidden=false;editingIndex=null;
   customTitle.value='';customPurpose.value='';customUrl.value='';
   renderCustom();showToast('Channel saved.');
  }
 });
 renderCustom();

}
      function watchVisibleMotion(element,className){
    if(!element)return;
    if(!('IntersectionObserver' in window)){element.classList.add(className);return;}
    let inView=false;
    const apply=()=>element.classList.toggle(className,inView&&document.visibilityState==='visible');
    const observer=new IntersectionObserver(entries=>{inView=entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>0);apply();},{threshold:0.08});
    observer.observe(element);
    document.addEventListener('visibilitychange',apply,{passive:true});
  }
  function initQuickMaths(){
    const card=$('#quick-maths-card'),form=$('#quick-maths-form'),answer=$('#quick-maths-answer'),question=$('#quick-maths-question'),feedback=$('#quick-maths-feedback'),scoreNode=$('#quick-maths-score'),correctNode=$('#quick-maths-correct'),comboNode=$('#quick-maths-combo'),particles=$('#quick-maths-particles'),checkButton=$('#quick-maths-check');
    if(!card||!form||!answer||!question||!feedback||!scoreNode||!correctNode||!comboNode||!particles||!checkButton)return;
    let current=null,score=0,correct=0,combo=0,busy=false;
    const makeQuestion=()=>{const kind=Math.floor(Math.random()*3);let a,b,op;if(kind===0){a=2+Math.floor(Math.random()*28);b=1+Math.floor(Math.random()*Math.min(20,30-a));op='+';}else if(kind===1){a=5+Math.floor(Math.random()*25);b=1+Math.floor(Math.random()*a);op='−';}else{a=2+Math.floor(Math.random()*9);b=2+Math.floor(Math.random()*8);op='×';}return {text:a+' '+op+' '+b+' = ?',value:kind===0?a+b:kind===1?a-b:a*b};};
    const next=()=>{current=makeQuestion();question.textContent=current.text;answer.value='';feedback.textContent='';feedback.className='quick-maths-feedback';card.classList.remove('qm-correct','qm-wrong','qm-empty');void question.offsetWidth;question.classList.add('qm-enter');answer.disabled=false;checkButton.disabled=false;busy=false;if(card.classList.contains('qm-in-view'))answer.focus({preventScroll:true});};
    const burst=()=>{particles.classList.remove('qm-burst-run');particles.replaceChildren();void particles.offsetWidth;for(let i=0;i<16;i++){const p=document.createElement('i'),angle=(i*22.5)*Math.PI/180,distance=34+(i%4)*12;p.style.setProperty('--qm-x',(Math.cos(angle)*distance).toFixed(1)+'px');p.style.setProperty('--qm-y',(Math.sin(angle)*distance).toFixed(1)+'px');p.style.setProperty('--qm-delay',(i%5)*14+'ms');p.classList.add('qm-spark-'+(i%4));particles.appendChild(p);}void particles.offsetWidth;particles.classList.add('qm-burst-run');};
    const check=()=>{if(busy)return;const raw=answer.value.trim();if(!raw){feedback.textContent='Answer podu bro';feedback.className='quick-maths-feedback is-empty';card.classList.remove('qm-empty');void card.offsetWidth;card.classList.add('qm-empty');return;}if(Number(raw)===current.value){busy=true;combo++;correct++;score+=10;state.totalXP=calculateXP()+10;saveAppState();updateDashboard();scoreNode.textContent=String(score);correctNode.textContent=String(correct);comboNode.textContent='Combo x'+combo;feedback.textContent='Correct bro! 🔥';feedback.className='quick-maths-feedback is-correct';card.classList.remove('qm-wrong','qm-empty','qm-correct');void card.offsetWidth;card.classList.add('qm-correct');burst();const xp=document.createElement('span');xp.className='quick-maths-xp-float';xp.textContent='+10 XP';card.appendChild(xp);window.setTimeout(()=>xp.remove(),850);window.setTimeout(next,780);}else{combo=0;comboNode.textContent='Combo x0';feedback.textContent='Wrong bro, try again';feedback.className='quick-maths-feedback is-wrong';card.classList.remove('qm-correct','qm-empty','qm-wrong');void card.offsetWidth;card.classList.add('qm-wrong');}};
    watchVisibleMotion(card,'qm-in-view');
    form.addEventListener('submit',event=>{event.preventDefault();check();});next();
  }
function initApp() {
    if (document.documentElement.dataset.v2Initialized === 'true') return;
    document.documentElement.dataset.v2Initialized = 'true';
    safeInit('install',initInstall);
    $$('.screen-overlay,.auth-overlay,.secret-overlay,#image-viewer').forEach(overlay=>setOverlay(overlay,false));
    safeInit('intro',initIntro);
    safeInit('poster',initPoster);
    safeInit('navigation',initNavigation);
    safeInit('leaderboard',initLeaderboard);
    safeInit('profile-photo',initProfilePhoto);
    safeInit('tasks',initTasks);
    safeInit('v79-task-tools',initV79TaskTools);
    safeInit('complete-day',initCompleteDay);
    safeInit('calendar',initCalendar);
    safeInit('auth',initAuth);
    safeInit('backup-restore',initBackupRestore);
    safeInit('logout',initLogout);
    safeInit('reset-account',initResetAccount);
    safeInit('images',initImages);
    safeInit('timer',initTimer);
     safeInit('quick-maths',initQuickMaths);
    safeInit('themes',initThemes);
safeInit('share-app',initShareApp);
    safeInit('music',initMusic);
    safeInit('study-tips',initStudyTips);
    safeInit('secret',initSecret);
    safeInit('personal-notes',initPersonalNotes);
    safeInit('main-pillars',initMainPillars);
    safeInit('indexed-media-adds',initIndexedMediaAdds);
    safeInit('boss',initBoss);
    safeInit('vault',initVault);
    if (state) { initWeeklyReview(); updateDashboard(); updateProfileIdentity(); showPage('home'); renderProgress(); }
    const initial = location.hash.replace('#','');
    if (state && initial) showPage(initial);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initApp,{once:true});
  else initApp();
})();