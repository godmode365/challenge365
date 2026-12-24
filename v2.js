(() => {
  'use strict';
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
      if (overlay) overlay.style.display = 'none';
      updateDashboard(); showPage('home'); showToast('Welcome, '+name+'.');
    };
    if (form) form.addEventListener('submit',event => { event.preventDefault(); submit(); });
    const button = $('.auth-submit');
    if (button) button.addEventListener('click',submit);
    const saved = loadAppState();
    if (saved && saved.remember) {
      state = saved; if (overlay) overlay.style.display = 'none';
      updateDashboard(); showPage('home');
    } else if (overlay) overlay.style.display = 'flex';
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
  function initApp() {
    if (document.documentElement.dataset.v2Initialized === 'true') return;
    document.documentElement.dataset.v2Initialized = 'true';
    initNavigation(); initTasks(); initCalendar(); initAuth();
    if (state) { updateDashboard(); showPage('home'); }
    const initial = location.hash.replace('#','');
    if (state && initial) showPage(initial);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initApp,{once:true});
  else initApp();
})();