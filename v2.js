(() => {
  'use strict';
  const debugMode = new URLSearchParams(window.location.search).get('debug') === '1';
  window.onerror = function(message,source,line,column,error){
    console.error('[MY LIFE SYSTEM] JavaScript error:',message,{source,line,column,error});
    if(debugMode){
      try {
        let panel=document.getElementById('v2-diagnostic');
        if(!panel){panel=document.createElement('div');panel.id='v2-diagnostic';panel.setAttribute('role','alert');panel.style.cssText='position:fixed;left:6px;right:6px;bottom:76px;z-index:99999;padding:6px 8px;background:rgba(80,12,20,.92);color:#fff;font:11px/1.35 monospace;overflow-wrap:anywhere;pointer-events:none;';document.body.appendChild(panel);}
        panel.textContent='JS ERROR: '+String(error&&error.name||'Error')+' — '+String(message)+' ('+line+':'+column+')';
      } catch(_) {}
    }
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
    if (installStatus && !installed) {
      installStatus.textContent = deferredInstallPrompt
        ? 'Ready to install on this device.'
        : 'Install prompt not ready. Use Chrome ⋮ → Install app.';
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
  const makeDay = () => ({tasks:Array(12).fill(false),earnedTasks:Array(12).fill(false),water:0,earnedWater:0});
  const freshState = (name,password) => ({account:{name,password},remember:true,createdAt:todayKey(),totalXP:0,streak:0,lastPerfectDay:'',days:{[todayKey()]:makeDay()}});
  function legacyArray(value,limit=12){
    if(Array.isArray(value))return value.slice(0,limit);
    if(typeof value==='number'&&Number.isFinite(value))return Array.from({length:Math.max(0,Math.min(limit,Math.floor(value)))},(_,index)=>index);
    if(value&&typeof value==='object')return Object.values(value).slice(0,limit);
    return [];
  }
  function legacyTaskArray(value){
    if(typeof value==='number'&&Number.isFinite(value)){
      const completed=Math.max(0,Math.min(12,Math.floor(value)));
      return Array.from({length:12},(_,index)=>index<completed);
    }
    const values=legacyArray(value,12);
    return Array.from({length:12},(_,index)=>Boolean(values[index]));
  }
  function legacyWaterCount(value){
    if(value&&typeof value==='object'){
      if(!Array.isArray(value)&&Number.isFinite(Number(value.count)))value=value.count;
      else value=Object.values(value).filter(Boolean).length;
    }
    return Math.max(0,Math.min(8,Number(value)||0));
  }
  function migrateSavedState(saved){
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return null;
    const account=saved.account&&typeof saved.account==='object'&&!Array.isArray(saved.account)?saved.account:{};
    const possibleName=account.name??saved.name??saved.accountName??saved.userName??saved.profileName;
    const cleanName=typeof possibleName==='string'?possibleName.trim().replace(/\s+/g,' '):'';
    if(!cleanName)return null;
    account.name=cleanName;
    if(account.password!==undefined&&account.password!==null)account.password=String(account.password);
    saved.account=account;
    const nameInitial=Array.from(cleanName)[0]?.toLocaleUpperCase()||'M';
    document.querySelectorAll('.brand-mark,.avatar-mark').forEach(mark=>mark.textContent=nameInitial);
    const profileName=$('#profile-account-name')||$('.profile-card h2');
    if(profileName)profileName.textContent=cleanName;
    if(!saved.days||typeof saved.days!=='object'||Array.isArray(saved.days))saved.days={};
    Object.keys(saved.days).forEach(date=>{
      const day=saved.days[date];
      if(!day||typeof day!=='object'||Array.isArray(day)){saved.days[date]=makeDay();return;}
      day.tasks=legacyTaskArray(day.tasks);
      day.earnedTasks=legacyTaskArray(day.earnedTasks);
      day.water=legacyWaterCount(day.water);
      day.earnedWater=legacyWaterCount(day.earnedWater);
      if(Object.prototype.hasOwnProperty.call(day,'glasses'))day.glasses=legacyArray(day.glasses,8);
      if(Object.prototype.hasOwnProperty.call(day,'tabs'))day.tabs=legacyArray(day.tabs,32);
      if(day.theme!==undefined&&!['green','blue','purple','yellow'].includes(day.theme))day.theme='';
      if(day.instagram!==undefined)day.instagram=normalizeInstagramId(day.instagram);
    });
    if(Object.prototype.hasOwnProperty.call(saved,'tabs'))saved.tabs=legacyArray(saved.tabs,32);
    if(Object.prototype.hasOwnProperty.call(saved,'tasks'))saved.tasks=legacyTaskArray(saved.tasks);
    if(Object.prototype.hasOwnProperty.call(saved,'water'))saved.water=legacyWaterCount(saved.water);
    if(Object.prototype.hasOwnProperty.call(saved,'glasses'))saved.glasses=legacyArray(saved.glasses,8);
    if(saved.theme!==undefined&&!['green','blue','purple','yellow'].includes(saved.theme))saved.theme='';
    if(saved.instagram!==undefined)saved.instagram=normalizeInstagramId(saved.instagram);
    saved.totalXP=Math.max(0,Number(saved.totalXP)||0);
    saved.streak=Math.max(0,Number(saved.streak)||0);
    if(typeof saved.createdAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(saved.createdAt))saved.createdAt=todayKey();
    return saved;
  }
  function loadAppState() {
    try {
      const raw=localStorage.getItem(STORAGE_KEY)||'null';
      const parsed=JSON.parse(raw);
      const saved=migrateSavedState(parsed);
      if(saved&&JSON.stringify(saved)!==raw)localStorage.setItem(STORAGE_KEY,JSON.stringify(saved));
      return saved;
    } catch(error) { console.error('[MY LIFE SYSTEM] Saved data migration failed:',error);return null; }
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
    if(day.tasks[4]&&!day.waterTaskActive){
      day.manualWater=Math.max(0,Math.min(8,Number(day.water)||0));
      day.waterTaskActive=true;day.water=8;
    }else if(!day.tasks[4]&&day.waterTaskActive){
      day.water=Math.max(0,Math.min(8,Number(day.manualWater)||0));
      day.waterTaskActive=false;
    }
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
    if (pageName === 'tasks') { updateTaskFocus(); checkDayClose(); renderCompleteDayControl(); maybeShowPerformanceIntro(); }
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
    const accountName=String(state.account?.name||state.name||state.accountName||state.userName||'').trim()||'My Journey';
    const initial=Array.from(accountName)[0]?.toLocaleUpperCase()||'M';
    const profileName=$('.profile-card h2');if(profileName)profileName.textContent=accountName;
    document.querySelectorAll('.avatar-mark,.brand-mark').forEach(mark=>mark.textContent=initial);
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
    if (isDayClosed()) { showToast('Today is already closed.'); return; }
    const day = getDay(), wasDone = Boolean(day.tasks[index]);
    day.tasks[index] = !wasDone;
    if(index===4){
      if(!wasDone){day.manualWater=day.water;day.waterTaskActive=true;day.water=8;}
      else{day.water=Math.max(0,Math.min(8,Number(day.manualWater)||0));day.waterTaskActive=false;}
    }
    const justCompleted = !wasDone && day.tasks.every(Boolean);
    if (!wasDone) {
      if (!day.earnedTasks[index]) { day.earnedTasks[index] = true; state.totalXP = calculateXP()+10; }
      speakCompletion();
    }
    updatePerfectDay();
    const celebrateNow = justCompleted && state.lastCelebratedDay !== todayKey();
    if (celebrateNow) state.lastCelebratedDay = todayKey();
    updateDashboard(); saveAppState();
    if (celebrateNow) showDayComplete();
  }
  function addWaterGlass(glass) {
    if (typeof isDayClosed === 'function' && isDayClosed()) { showToast('Today is already closed.'); return; }
    const glasses = $$('.water-glasses span'), index = glasses.indexOf(glass);
    if (index < 0) return;
    const day = getDay();
    if(day.waterTaskActive){showToast('Untick Water 8 Glass to edit the manual tracker.');return;}
    if (index < day.water) { day.water = index; }
    else if (index === day.water && day.water < 8) {
      day.water += 1;
      if (day.earnedWater < day.water) { day.earnedWater += 1; state.totalXP = calculateXP()+1; }
      speakCompletion();
      if(day.water===8&&!day.tasks[4]){
        day.manualWater=8;day.waterTaskActive=true;day.tasks[4]=true;
        if(!day.earnedTasks[4]){day.earnedTasks[4]=true;state.totalXP=calculateXP()+10;}
      }
    } else return;
    const justCompleted=day.tasks.every(Boolean)&&state.lastCelebratedDay!==todayKey();
    if(day.tasks.every(Boolean))updatePerfectDay();
    if(justCompleted)state.lastCelebratedDay=todayKey();
    updateDashboard(); saveAppState();
    if(justCompleted)showDayComplete();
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
    const normaliseAccountName = value => String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
    const submit = () => {
      const name = String($('#account-name')?.value||'').trim().replace(/\s+/g,' ');
      const password = String($('#account-pin')?.value||'').trim();
      const remember = Boolean($('#remember-me')?.checked);
      if (!name || !/^\d{6}$/.test(password)) { showToast('Enter your name and a 6-digit password.'); return; }
      const existing = loadAppState();
      if (mode === 'create') {
        if (existing) { showToast('An account already exists on this device.'); return; }
        state = freshState(name,password);
        try{if((localStorage.getItem(INSTAGRAM_ID_KEY)||'').trim().toLowerCase()==='@itz_vicky_empire')localStorage.removeItem(INSTAGRAM_ID_KEY);}catch(_){}
        const instagramInput=$('#instagram-id-input');if(instagramInput&&!localStorage.getItem(INSTAGRAM_ID_KEY))instagramInput.value='';
      } else {
        const loginName = overlay?.classList.contains('is-locked') ? existing?.account?.name : name;
        if (!existing || normaliseAccountName(existing.account.name) !== normaliseAccountName(loginName) || String(existing.account.password??'').trim() !== password) { showToast('Name or 6-digit password is incorrect. Check your details.'); return; }
        state = existing;
      }
      mode='login';tabs.forEach((tab,index)=>tab.classList.toggle('is-active',index===0));
      const submitButton=$('.auth-submit');if(submitButton)submitButton.textContent='Continue';
      state.remember = remember; try{localStorage.removeItem('my-life-session-lock-v1');}catch(_){} saveAppState(); initWeeklyReview(); checkDayClose();
      if (overlay) { overlay.classList.remove('is-locked'); setOverlay(overlay,false); }
      updateDashboard(); showPage('home'); showToast('Welcome, '+state.account.name+'.');
    };
    if (form) form.addEventListener('submit',event => { event.preventDefault(); submit(); });
    const button = $('.auth-submit');
    if (button) button.addEventListener('click',submit);
    document.addEventListener('app:logout',()=>{
      if(state){state.remember=false;saveAppState();}
      try{localStorage.removeItem('my-life-session-lock-v1');}catch(_){}
      state=null;mode='login';
      tabs.forEach((tab,index)=>tab.classList.toggle('is-active',index===0));
      const button=$('.auth-submit');if(button)button.textContent='Continue';
      const name=$('#account-name'),password=$('#account-pin'),rememberBox=$('#remember-me');
      if(name)name.value='';if(password)password.value='';if(rememberBox)rememberBox.checked=false;
      overlay?.classList.remove('is-locked');
      setOverlay(overlay,true);showToast('Logged out. Your data will stay safe.');
    });
    const saved = loadAppState();
    if(saved?.account?.name){
      const savedName=String(saved.account.name).trim();
      const savedInitial=Array.from(savedName)[0]?.toLocaleUpperCase()||'M';
      document.querySelectorAll('.brand-mark,.avatar-mark').forEach(mark=>mark.textContent=savedInitial);
      const profileName=$('#profile-account-name')||$('.profile-card h2');
      if(profileName)profileName.textContent=savedName;
    }
    let lockedToday=false,lockedOnPreviousDay=false;try{const lockDate=localStorage.getItem('my-life-session-lock-v1')||'';lockedToday=lockDate===todayKey();lockedOnPreviousDay=Boolean(lockDate)&&lockDate!==todayKey();}catch(_){}
    if (saved && saved.remember && !lockedToday && !lockedOnPreviousDay) {
      state = saved; if (overlay) setOverlay(overlay,false);
      initWeeklyReview(); updateDashboard(); showPage('home');
    } else if (overlay) {
      if (saved && (lockedToday || lockedOnPreviousDay)) {
        overlay.classList.add('is-locked');
        const name=$('#account-name'),password=$('#account-pin'),rememberBox=$('#remember-me');
        if(name)name.value=saved.account.name||'';
        if(password)password.value='';
        if(rememberBox)rememberBox.checked=true;
        mode='login';tabs.forEach((tab,index)=>tab.classList.toggle('is-active',index===0));
      }
      setOverlay(overlay,true);
    }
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
    const source=$('source',video);
    video.preload='none';
    setOverlay(overlay,true);overlay.style.zIndex='3000';
    const auth=$('#auth-screen');if(auth)auth.style.zIndex='2000';
    video.removeAttribute('autoplay');video.removeAttribute('muted');video.muted=true;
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
    const failed=()=>{started=false;hidePlay();};
    video.addEventListener('error',failed);
    video.addEventListener('playing',()=>{started=true;markSeen();hidePlay();});
    video.addEventListener('pause',()=>{if(!video.ended){started=false;showPlay();}});
    video.addEventListener('ended',close,{once:true});
    playButton.addEventListener('click',async()=>{
      if(started)return;
      started=true;hidePlay();
      try{
        if(source&&!source.getAttribute('src')){
          const deferred=source.dataset.src;
          if(deferred)source.setAttribute('src',deferred);
        }
        video.preload='none';video.load();
        video.muted=false;video.volume=1;
        const result=video.play();if(result&&typeof result.then==='function')await result;markSeen();
      }catch(_){failed();}
    });
  }
  function initTimer(){const display=$('.timer-display'),toggle=$('#timer-toggle'),reset=$('#timer-reset');if(!display||!toggle||!reset)return;let remaining=1500,running=false,interval=null;const render=()=>{display.textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');toggle.textContent=running?'Pause':'Start focus';};const stop=()=>{running=false;if(interval!==null)clearInterval(interval);interval=null;render();};toggle.addEventListener('click',()=>{if(running){stop();return;}if(remaining<=0)remaining=1500;running=true;render();interval=setInterval(()=>{remaining=Math.max(0,remaining-1);render();if(remaining===0){stop();showToast('Focus session complete.');}},1000);});reset.addEventListener('click',()=>{stop();remaining=1500;render();});$$('.timer-presets [data-minutes]').forEach(btn=>btn.addEventListener('click',()=>{stop();remaining=Number(btn.dataset.minutes)*60;$$('.timer-presets button').forEach(b=>b.classList.toggle('selected',b===btn));render();}));render();}
  function initThemes(){const key='my-life-system-theme',valid=['green','blue','purple','yellow'],colors={green:'#65d6a0',blue:'#8292ff',purple:'#bd91ff',yellow:'#e7c45f'};let selected='blue';try{const saved=localStorage.getItem(key);if(valid.includes(saved))selected=saved;}catch(_){}const apply=name=>{selected=name;document.body.dataset.theme=name;const meta=$('meta[name="theme-color"]');if(meta)meta.setAttribute('content',colors[name]);$$('.theme-swatch').forEach(btn=>btn.classList.toggle('is-selected',btn.classList.contains('theme-'+name)));try{localStorage.setItem(key,name);}catch(_){}};$$('.theme-swatch').forEach(btn=>btn.addEventListener('click',()=>{const name=valid.find(n=>btn.classList.contains('theme-'+n));if(name)apply(name);}));apply(selected);}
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
  function showDayComplete(){ queueCelebration({type:'day',number:dayNumberNow()}); }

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
    const open=()=>{
      if(opened)return;opened=true;clicks=0;firstTap=0;clearTimeout(resetTimer);
      const hasPin=Boolean(localStorage.getItem(key));mode=hasPin?'verify':'create';
      panel.hidden=false;gallery.hidden=true;input.value='';feedback.textContent='';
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
    close?.addEventListener('click',()=>{opened=false;setOverlay(overlay,false);});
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
    try{saved=localStorage.getItem(INSTAGRAM_ID_KEY)||'';}catch(_){}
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
        if(instagram)instagram.value=localStorage.getItem('my-life-instagram-id-v1')||'';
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
          if (installStatus) installStatus.textContent = 'Not ready yet. Open Chrome ⋮ → Install app.';
          return;
        }
        deferredInstallPrompt = null;
        try {
          promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice && choice.outcome === 'accepted') {
            installButton.hidden = true;
            installButton.style.display = 'none';
          } else {
            refreshInstallButton();
          }
        } catch (_) {
          refreshInstallButton();
          if (installStatus) installStatus.textContent = 'Install unavailable. Try Chrome ⋮ → Install app.';
        }
      });
    }
    refreshInstallButton();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => showToast('Offline install setup could not start.'));
    }
  }

  function initVault(){
    const screen=$('#transformation-vault'),viewer=$('#vault-viewer'),gallery=$('#vault-gallery');
    const input=$('#vault-photo-input'),add=$('#vault-add-photo'),back=$('#vault-back');
    const viewerBack=$('#vault-viewer-back'),viewerHold=$('#vault-viewer-hold');
    const viewerImage=$('#vault-viewer-image'),viewerMeta=$('#vault-viewer-meta');
    const deleteButton=$('#vault-delete-photo'),compare=$('#vault-compare');
    const compareGrid=$('#vault-compare-grid'),compareLabel=$('#vault-compare-label');
    const dayPill=$('.day-chip'),bottomNav=$('.bottom-nav');
    if(!screen||!viewer||!gallery||!input||!add||!dayPill)return;
    const DB_NAME='my-life-transformation-vault-v1',STORE='photos';
    let dbPromise=null,records=[],urls=[],activeRecord=null,returnPage='home';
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
      card.dataset.vaultDate=record.date;card.tabIndex=0;card.setAttribute('role','button');
      const image=document.createElement('img');image.src=makeUrl(record.blob);image.alt='Blurred workout photo from Day '+record.day;image.draggable=false;
      const label=document.createElement('div');label.className='vault-photo-label';
      const strong=document.createElement('strong');strong.textContent='Day '+String(record.day).padStart(2,'0');
      const small=document.createElement('small');small.textContent=dateLabel(record.date);
      label.append(strong,small);
      const actions=document.createElement('div');actions.className='vault-photo-actions';
      const eye=document.createElement('button');eye.type='button';eye.dataset.vaultAction='view';eye.setAttribute('aria-label','View blurred photo');eye.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
      const remove=document.createElement('button');remove.type='button';remove.dataset.vaultAction='delete';remove.setAttribute('aria-label','Delete photo');remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      actions.append(eye,remove);card.append(image,label,actions);return card;
    };
    const render=()=>{
      revokeUrls();gallery.replaceChildren();
      if(!records.length){const empty=document.createElement('p');empty.className='vault-empty';empty.textContent='No photos yet. Add your first workout photo.';gallery.append(empty);}
      else records.slice().reverse().forEach(record=>gallery.append(makeCard(record)));
      if(add)add.textContent=records.some(record=>record.date===today())?'▣  Replace Today Photo':'▣  Add Today Photo';
      if(compare&&compareGrid){
        const show=records.length>=2;compare.hidden=!show;compareGrid.replaceChildren();
        if(show){const first=records[0],latest=records[records.length-1];compareGrid.append(makeCard(first,'vault-compare-photo'),makeCard(latest,'vault-compare-photo'));if(compareLabel)compareLabel.textContent='DAY '+String(first.day||1).padStart(2,'0')+' vs TODAY · DAY '+String(dayNumber()).padStart(2,'0');}
      }
    };
    const setReveal=(node,on)=>{if(node)node.classList.toggle('is-revealed',!!on);};
    const openViewer=record=>{
      activeRecord=record;viewerImage.src=makeUrl(record.blob);viewerMeta.textContent='DAY '+String(record.day).padStart(2,'0')+' · '+dateLabel(record.date);
      viewer.hidden=false;setReveal(viewerHold,false);deleteButton.disabled=false;
    };
    const closeViewer=()=>{viewer.hidden=true;activeRecord=null;setReveal(viewerHold,false);if(viewerImage) viewerImage.removeAttribute('src');};
    const openVault=async()=>{
      if(!state){showToast('Please sign in to open your Vault.');return;}
      returnPage=activePage||'home';
      try{
        await openDB();records=await readAll();
        $('#vault-current-day').textContent=String(dayNumber()).padStart(2,'0');
        render();screen.hidden=false;screen.classList.add('is-open');
        if(bottomNav)bottomNav.style.display='none';
        document.body.classList.add('vault-open');
      }catch(error){showToast(error&&error.message?error.message:'Could not open private photo storage.');}
    };
    const closeVault=()=>{
      closeViewer();screen.hidden=true;screen.classList.remove('is-open');
      document.body.classList.remove('vault-open');
      if(bottomNav)bottomNav.style.display='';
      revokeUrls();records=[];showPage(returnPage);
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
        records=await readAll();render();showToast('Today photo saved privately on this device.');
      }catch(error){showToast(error&&error.message?error.message:'Could not save this photo.');}
      finally{input.value='';}
    });
    const onCardClick=async event=>{
      const card=event.target.closest('[data-vault-date]');if(!card)return;
      if(card.dataset.holdTriggered==='1'){card.dataset.holdTriggered='0';return;}
      const record=records.find(item=>item.date===card.dataset.vaultDate);if(!record)return;
      const action=event.target.closest('[data-vault-action]')?.dataset.vaultAction;
      if(action==='delete'){
        if(!window.confirm('Delete this workout photo permanently?'))return;
        try{await transact('readwrite',store=>store.delete(record.date));if(activeRecord&&activeRecord.date===record.date)closeViewer();records=await readAll();render();showToast('Photo deleted.');}
        catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}return;
      }
      openViewer(record);
    };
    const bindCardHolds=root=>{
      root.querySelectorAll('[data-vault-date]').forEach(card=>{
        if(card.dataset.vaultHoldBound==='1')return;card.dataset.vaultHoldBound='1';
        let timer=null,held=false;
        card.addEventListener('pointerdown',event=>{
          if(event.button!==undefined&&event.button!==0)return;held=false;
          timer=setTimeout(()=>{held=true;card.dataset.holdTriggered='1';setReveal(card,true);},420);
        });
        const end=()=>{if(timer)clearTimeout(timer);timer=null;if(held)setReveal(card,false);};
        card.addEventListener('pointerup',end);card.addEventListener('pointercancel',end);card.addEventListener('pointerleave',end);
        card.addEventListener('contextmenu',event=>event.preventDefault());
      });
    };
    gallery.addEventListener('click',onCardClick);
    if(compareGrid)compareGrid.addEventListener('click',onCardClick);
    const observer=new MutationObserver(()=>{bindCardHolds(gallery);if(compareGrid)bindCardHolds(compareGrid);});
    observer.observe(gallery,{childList:true});if(compareGrid)observer.observe(compareGrid,{childList:true});
    revealBind(viewerHold,viewerImage);
    viewerBack.addEventListener('click',closeViewer);
    deleteButton.addEventListener('click',async()=>{
      if(!activeRecord)return;
      if(!window.confirm('Delete this workout photo permanently?'))return;
      const date=activeRecord.date;
      try{await transact('readwrite',store=>store.delete(date));closeViewer();records=await readAll();render();showToast('Photo deleted.');}
      catch(error){showToast(error&&error.message?error.message:'Could not delete this photo.');}
    });
    back.addEventListener('click',closeVault);
    const privacyBlur=()=>{if(viewer&&!viewer.hidden)closeViewer();screen.querySelectorAll('.is-revealed').forEach(node=>node.classList.remove('is-revealed'));if(viewerHold)viewerHold.classList.remove('is-revealed');};
    document.addEventListener('visibilitychange',()=>{if(document.hidden)privacyBlur();});
    window.addEventListener('pagehide',privacyBlur);window.addEventListener('blur',privacyBlur);window.addEventListener('pageshow',privacyBlur);
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(!viewer.hidden)closeViewer();else if(!screen.hidden)closeVault();}});
  }
  function initLogout(){
    const button=$('#logout-button');
    if(!button)return;
    button.addEventListener('click',()=>{
      if(!window.confirm('Logout? Your data will stay safe.'))return;
      document.dispatchEvent(new Event('app:logout'));
    });
  }

  const DAY_LOG_KEY='my-life-day-log-v1';
  const PERFORMANCE_SEEN_KEY='my-life-performance-intro-seen-v1';
  const CELEBRATION_SEEN_KEY='my-life-celebration-seen-v1';
  const CELEBRATION_LAST_IMAGE_KEY='my-life-celebration-last-image-v1';
  const CELEBRATION_IMAGES=[
    'Meta_AI_938251265_2236246670642146_6333551964366019821_n_20261226_093641.webp',
    'Meta_AI_938528462_2219846851961102_3279730072103328817_n_20261226_093622.webp',
    'Meta_AI_981361579_2753530125049314_7751959303858526004_n_20261226_093637.webp'
  ];
  const PERFORMANCE_IMAGES={
    animal:'Meta_AI_982537806_2250170022560823_1871392257584314695_n_20261226_102732.webp',
    why:'Meta_AI_981525563_1487678080192519_7442884904802546514_n_20261226_102728.webp'
  };
  const DIALOGUE_VIDEO='subaoffl_20261226_094820856.mp4';
  let celebrationQueue=[],celebrationBusy=false,celebrationNode=null,celebrationTimer=null;
  let dayCloseInterval=null,performanceOverlay=null,performanceShown=false;
  const dayNumberNow=()=>Math.max(1,Math.min(365,Number($('.day-chip strong')?.textContent)||1));
  const dateShift=(date,delta)=>{const d=new Date(date+'T00:00:00');d.setDate(d.getDate()+delta);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const readDayLog=()=>{try{return JSON.parse(localStorage.getItem(DAY_LOG_KEY)||'{}')||{};}catch(_){return {};}};
  const writeDayLog=log=>{try{localStorage.setItem(DAY_LOG_KEY,JSON.stringify(log));}catch(_){}};
  const isDayClosed=(date=todayKey())=>Boolean(readDayLog()[date]?.closed);
  const dayPercent=date=>{const tasks=Array.isArray(state?.days?.[date]?.tasks)?state.days[date].tasks:[];return Math.round(tasks.slice(0,12).filter(Boolean).length/12*100);};
  function closeDayRecord(date,automatic=false){
    if(!state)return null;
    const log=readDayLog();if(log[date]?.closed)return log[date];
    const percentage=dayPercent(date);
    log[date]={closed:true,percentage,closedAt:new Date().toISOString(),automatic:Boolean(automatic)};
    writeDayLog(log);
    if(date===todayKey()){$('#daily-task-list')?.classList.add('day-is-closed');updateTaskRows();renderCompleteDayControl();}
    return log[date];
  }
  function checkDayClose(){
    if(!state)return;
    const today=todayKey(),log=readDayLog();
    Object.keys(state.days||{}).filter(date=>date<today&&!log[date]?.closed).sort().forEach(date=>closeDayRecord(date,true));
    if(isDayClosed())$('#daily-task-list')?.classList.add('day-is-closed');
  }
  function renderCompleteDayControl(){
    const button=$('#complete-day-button');if(!button)return;
    const visible=activePage==='tasks';
    button.hidden=!visible;button.style.display=visible?'inline-flex':'none';
    button.disabled=isDayClosed();
    button.setAttribute('aria-disabled',String(isDayClosed()));
    if(isDayClosed())$('#daily-task-list')?.classList.add('day-is-closed');
  }
  function closeCurrentDay(){
    if(!state)return;
    if(isDayClosed()){showToast('Today is already closed.');return;}
    if(new Date().getHours()<18){showToast('Complete Day opens after 6 PM. Finish your tasks first.');return;}
    const day=getDay(),done=day.tasks.slice(0,12).filter(Boolean).length,percent=Math.round(done/12*100);
    showDayCloseConfirm(done,percent);
  }
  function showDayCloseConfirm(done,percent){
    if($('.day-close-confirm-overlay'))return;
    const overlay=document.createElement('div');overlay.className='day-close-confirm-overlay';overlay.setAttribute('role','presentation');
    const panel=document.createElement('div');panel.className='day-close-confirm-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','day-close-confirm-title');
    const title=document.createElement('h2');title.id='day-close-confirm-title';title.textContent='You completed '+done+'/12 tasks ('+percent+'%). Complete today?';
    const actions=document.createElement('div');actions.className='day-close-confirm-actions';
    const cancel=document.createElement('button');cancel.type='button';cancel.className='day-close-cancel';cancel.textContent='Cancel';
    const complete=document.createElement('button');complete.type='button';complete.className='day-close-accept';complete.textContent='Complete';
    const close=()=>overlay.remove();
    cancel.addEventListener('click',close);
    complete.addEventListener('click',()=>{
      close();if(!state||isDayClosed())return;
      closeDayRecord(todayKey(),false);renderCompleteDayControl();
      if(percent===100)showDayComplete();
      showToast('Day closed. '+percent+'% saved.');
    });
    overlay.addEventListener('click',event=>{if(event.target===overlay)close();});
    panel.append(title,actions);actions.append(cancel,complete);overlay.append(panel);document.body.append(overlay);complete.focus();
  }
  function initDayControls(){
    $('#complete-day-button')?.addEventListener('click',closeCurrentDay);
    renderCompleteDayControl();
    if(dayCloseInterval)clearInterval(dayCloseInterval);
    let observedDate=todayKey();
    dayCloseInterval=setInterval(()=>{
      if(!state)return;
      const currentDate=todayKey();
      if(currentDate!==observedDate){
        if(state.days?.[observedDate])closeDayRecord(observedDate,true);
        observedDate=currentDate;
        checkDayClose();
      }
      renderCompleteDayControl();
    },30000);
  }
  function queueCelebration(item){
    if(!item)return;
    const id=item.id||item.type+':'+todayKey()+':'+String(item.number||item.badge||'');
    let seen=[];try{seen=JSON.parse(localStorage.getItem(CELEBRATION_SEEN_KEY)||'[]')||[];}catch(_){}
    if(seen.includes(id)||celebrationQueue.some(entry=>entry.id===id))return;
    seen.push(id);if(seen.length>300)seen=seen.slice(-300);
    try{localStorage.setItem(CELEBRATION_SEEN_KEY,JSON.stringify(seen));}catch(_){}
    celebrationQueue.push({...item,id});if(!celebrationBusy)runNextCelebration();
  }
  function ensureCelebrationNode(){
    if(celebrationNode)return celebrationNode;
    const node=document.createElement('section');node.id='mls-celebration-screen';node.className='mls-celebration-screen';node.hidden=true;node.setAttribute('aria-label','Celebration');
    node.innerHTML='<img class="mls-celebration-image" alt=""><div class="mls-celebration-stage-two"><div class="mls-celebration-tick">✓</div><strong class="mls-celebration-number"></strong><span class="mls-celebration-label"></span><small class="mls-celebration-stats"></small><div class="mls-celebration-confetti"></div></div>';
    document.body.appendChild(node);celebrationNode=node;
    node.addEventListener('click',()=>finishCelebration());
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&celebrationBusy)finishCelebration();});
    return node;
  }
  function finishCelebration(){
    if(celebrationTimer){clearTimeout(celebrationTimer);celebrationTimer=null;}
    if(celebrationNode){celebrationNode.hidden=true;celebrationNode.classList.remove('stage-one','stage-two');const img=$('.mls-celebration-image',celebrationNode);if(img)img.removeAttribute('src');}
    celebrationBusy=false;if(celebrationQueue.length)window.setTimeout(runNextCelebration,0);
  }
  function runNextCelebration(){
    if(celebrationBusy||!celebrationQueue.length)return;
    const item=celebrationQueue.shift(),node=ensureCelebrationNode(),img=$('.mls-celebration-image',node);
    let lastImage='';try{lastImage=localStorage.getItem(CELEBRATION_LAST_IMAGE_KEY)||'';}catch(_){}
    const available=CELEBRATION_IMAGES.filter(src=>src!==lastImage);
    const chosenImage=available[Math.floor(Math.random()*available.length)]||CELEBRATION_IMAGES[0];
    try{localStorage.setItem(CELEBRATION_LAST_IMAGE_KEY,chosenImage);}catch(_){}
    img.src=chosenImage;img.loading='eager';
    $('.mls-celebration-tick',node).style.color='var(--accent)';
    const number=$('.mls-celebration-number',node),label=$('.mls-celebration-label',node);
    if(item.type==='day'){number.textContent=String(item.number||dayNumberNow());label.textContent='DAYS COMPLETED';}
    else if(item.type==='level'){number.textContent=String(item.number);label.textContent='LEVEL UP';}
    else if(item.type==='streak'){number.textContent=String(item.number);label.textContent='DAY STREAK';}
    else{number.textContent=(item.icon?String(item.icon)+' ':'')+String(item.badge||item.number||'★');label.textContent='BADGE UNLOCKED';}
    $('.mls-celebration-stats',node).textContent='XP '+calculateXP()+'  •  SCORE '+calculateScore()+'  •  STREAK '+calculateStreak();
    const confetti=$('.mls-celebration-confetti',node);confetti.replaceChildren();
    for(let i=0;i<24;i++){const piece=document.createElement('i');piece.style.left=(Math.random()*100)+'%';piece.style.animationDelay=(Math.random()*.25)+'s';confetti.append(piece);}
    node.hidden=false;node.classList.remove('stage-one','stage-two');void node.offsetWidth;node.classList.add('stage-one');celebrationBusy=true;
    celebrationTimer=setTimeout(()=>{if(!celebrationBusy)return;node.classList.remove('stage-one');node.classList.add('stage-two');celebrationTimer=setTimeout(finishCelebration,1000);},1000);
  }
  function initCelebrationSystem(){
    let previousLevel=state?calculateLevel().level:1,previousStreak=state?calculateStreak():0;
    let previousCompletedDays=state?completedDays().length:0;
    const badgeMilestones=[{days:1,id:'1',name:'First Step',icon:'✦'},{days:7,id:'7',name:'7-Day Focus',icon:'◇'},{days:30,id:'30',name:'30-Day Rhythm',icon:'✧'},{days:100,id:'100',name:'100-Day Mark',icon:'⬡'}];
    const original=updateDashboard;
    updateDashboard=function(){
      original();if(!state)return;
      const level=calculateLevel().level,streak=calculateStreak(),completed=completedDays().length;
      if(level>previousLevel)queueCelebration({type:'level',number:level,id:'level:'+level});
      if([7,30,100,365].includes(streak)&&streak>previousStreak)queueCelebration({type:'streak',number:streak,id:'streak:'+streak});
      badgeMilestones.forEach(badge=>{
        if(completed>=badge.days&&previousCompletedDays<badge.days){
          document.dispatchEvent(new CustomEvent('mls:badge-earned',{detail:{id:badge.id,name:badge.name,icon:badge.icon}}));
        }
      });
      previousLevel=level;previousStreak=streak;previousCompletedDays=completed;
    };
    document.addEventListener('mls:badge-earned',event=>queueCelebration({type:'badge',badge:event.detail?.name||'BADGE',icon:event.detail?.icon||'',id:'badge:'+String(event.detail?.id||event.detail?.name||todayKey())}));
  }
  function maybeShowPerformanceIntro(){
    if(!state||activePage!=='tasks'||performanceShown)return;
    const yesterday=dateShift(todayKey(),-1);
    if(state.createdAt>=todayKey())return;
    const log=readDayLog();let record=log[yesterday];
    if(!record?.closed){if(!state.days?.[yesterday])return;record=closeDayRecord(yesterday,true);}
    const percent=Number(record?.percentage)||0;if(percent>=100)return;
    let seen={};try{seen=JSON.parse(localStorage.getItem(PERFORMANCE_SEEN_KEY)||'{}')||{};}catch(_){}
    if(seen[todayKey()])return;
    seen[todayKey()]=true;try{localStorage.setItem(PERFORMANCE_SEEN_KEY,JSON.stringify(seen));}catch(_){}
    performanceShown=true;showPerformanceIntro(percent);
  }
  function showPerformanceIntro(percent){
    if(performanceOverlay)performanceOverlay.remove();
    const overlay=document.createElement('section');overlay.className='performance-intro-overlay';overlay.setAttribute('aria-label','Yesterday performance');
    const caption=document.createElement('div');caption.className='performance-intro-caption';caption.textContent='Nethu: '+percent+'%';
    const finish=()=>{if(performanceOverlay){const video=$('video',performanceOverlay);if(video){video.pause();video.removeAttribute('src');video.load();}performanceOverlay.remove();performanceOverlay=null;}};
    if(percent<50){
      overlay.classList.add('performance-video-intro');
      const play=document.createElement('button');play.className='performance-play';play.type='button';play.textContent='▶';
      const skip=document.createElement('button');skip.className='performance-skip';skip.type='button';skip.textContent='Skip';skip.addEventListener('click',finish);
      const video=document.createElement('video');video.playsInline=true;video.setAttribute('playsinline','');video.preload='none';video.controls=false;
      play.addEventListener('click',async()=>{play.hidden=true;video.src=DIALOGUE_VIDEO;video.load();try{await video.play();}catch(_){play.hidden=false;}});
      video.addEventListener('ended',finish);overlay.append(caption,video,play,skip);
    }else{
      const img=document.createElement('img');img.className='performance-intro-image';img.loading='eager';img.alt=percent<75?'Animal quotes':'Why not me';
      img.src=percent<75?PERFORMANCE_IMAGES.animal:PERFORMANCE_IMAGES.why;
      const button=document.createElement('button');button.className='performance-continue';button.type='button';button.textContent='Continue';button.addEventListener('click',finish);
      overlay.append(img,caption,button);
    }
    document.body.appendChild(overlay);performanceOverlay=overlay;
  }
  function initSessionLock(){
    $('#lock-button')?.addEventListener('click',()=>{
      if(!state)return;
      const accountName=state.account?.name||'';
      saveAppState();try{localStorage.setItem('my-life-session-lock-v1',todayKey());}catch(_){}
      state=null;const overlay=$('#auth-screen');overlay?.classList.add('is-locked');setOverlay(overlay,true);if(overlay)overlay.style.zIndex='2000';
      const tabs=$$('.auth-tabs button');tabs.forEach((tab,index)=>tab.classList.toggle('is-active',index===0));
      const form=$('.auth-form');if(form)form.reset();
      const name=$('#account-name'),password=$('#account-pin'),remember=$('#remember-me');
      if(name)name.value=accountName;if(password)password.value='';if(remember)remember.checked=true;
      password?.focus();
      showToast('Locked. Enter your 6-digit password to continue.');
    });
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
    safeInit('calendar',initCalendar);
    safeInit('auth',initAuth);
    safeInit('backup-restore',initBackupRestore);
    safeInit('logout',initLogout);
    safeInit('session-lock',initSessionLock);
    safeInit('celebration-system',initCelebrationSystem);
    safeInit('day-controls',initDayControls);
    safeInit('images',initImages);
    safeInit('timer',initTimer);
    safeInit('themes',initThemes);
    safeInit('maths',initMaths);
    safeInit('share-app',initShareApp);
    safeInit('music',initMusic);
    safeInit('secret',initSecret);
    safeInit('boss',initBoss);
    safeInit('vault',initVault);
    safeInit('day-close-check',checkDayClose);
    if (state) { initWeeklyReview(); checkDayClose(); updateDashboard(); showPage('home'); renderProgress(); }
    const initial = location.hash.replace('#','');
    if (state && initial) showPage(initial);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initApp,{once:true});
  else initApp();
})();