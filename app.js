(() => {
  'use strict';

  const DATA = window.COURSE_DATA;
  const STORAGE_KEY = 'route_lms_progress_v1';

  const EXTRA_NOTES_FILES = [
    { label: 'Week 4 Notes (HTTP/FS/Streams)', relPath: 'week4(http fs streams ) 6hr/week4.txt' },
    { label: 'Week 5 Notes (Express.js)', relPath: 'week5(Express Js ) 2hr/week5.txt' },
    { label: 'Week 6 Notes (Node Internals)', relPath: 'week6( node internaly )/week6.txt' },
    { label: 'Week 7 Notes (Database & ERD)', relPath: 'week7( database + ERD )/week7.txt' },
    { label: 'Week 8 Notes (Mapping & SQL)', relPath: 'week8( mapping + SQL )/week8.txt' },
    { label: 'Week 9 Notes (Sequelize ORM)', relPath: 'week9( mysql( promise )+sequelize ^ )/week9.txt' },
    { label: 'Week 10 Notes (NoSQL & MongoDB)', relPath: 'week10( nosql + mongo DB )/week10.txt' },
    { label: 'Week 11 Notes (Mongoose & Auth)', relPath: 'week11( mongoose + saraha app )/week11.txt' },
    { label: 'Week 12 Notes (Saraha & AWS)', relPath: 'week12( sarahah app )/week12.txt' },
    { label: 'Week 13 Notes (OAuth & Multer)', relPath: 'week13( social app )/week13.txt' },
    { label: 'Week 14 Notes (Social & Socket.io)', relPath: 'week14 ( social app )/week14.txt' },
    { label: 'Week 15 Notes (GraphQL & Docker)', relPath: 'week15 ( docker1-graphQL2 )^/week15.txt' },
    { label: 'Week 15 Dockerfile Cheat Sheet', relPath: 'week15 ( docker1-graphQL2 )^/Dockerfile.txt' },
    { label: 'Week 16 Notes (TypeScript & OOP)', relPath: 'week16 ( oop-TS  blog-App TS^ )/week16.txt' },
    { label: 'Week 17 Notes (NestJS Core)', relPath: 'week17( nest.js )/week17.txt' },
    { label: 'Week 18 E-Commerce DB Diagram', relPath: 'week18 ( e-commerce nest )^/digram - database.png' },
    { label: 'Week 18 Notes (E-Commerce Nest)', relPath: 'week18 ( e-commerce nest )^/week18.txt' },
    { label: 'Week 19 Notes (Stripe & GraphQL)', relPath: 'week19 ( e-commerce nest )^/week19.txt' },
    { label: 'Week 20 What Next Links', relPath: 'week20( jest , what next )/What Next _!!!!!/What Next _!!!!!/Links.txt' },
    { label: 'Week 20 Notes (Jest Testing)', relPath: 'week20( jest , what next )/week20.txt' },
  ];

  // Flatten video lookup
  const allVideos = [];
  const videoById = new Map();
  const dayByVideoId = new Map();
  for (const w of DATA.weeks) {
    for (const d of w.days) {
      for (const v of d.videos) {
        allVideos.push(v);
        videoById.set(v.id, v);
        dayByVideoId.set(v.id, { week: w.week, day: d });
      }
    }
  }

  let state = {
    checkedVideos: new Set(),
    checkedGates: new Set(),
    notes: {},
    dailySeconds: {},
    videoPositions: {},
  };

  let currentView = 'dashboard';
  let activeLessonId = null;
  let pendingResumeVideoId = null;
  let lastSavedPosMs = 0;
  let playbackSpeed = 1;
  let timerRunning = false;
  let timerInterval = null;
  let serverAvailable = false;

  const announcer = document.getElementById('live-announcer');
  let announceTimeout = null;
  function announce(msg) {
    clearTimeout(announceTimeout);
    announceTimeout = setTimeout(() => {
      announcer.textContent = msg;
    }, 120);
  }

  function todayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDuration(totalSec) {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = Math.floor(totalSec % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatTimestamp(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function appendRichText(parent, text) {
    const tokenRe = /(\[([^\]]+)\]\((file:\/\/\/d:\/Route\/(?:[^()]+|\([^)]*\))+)\)|`([^`]+)`|\*\*([^*]+)\*\*)/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.append(document.createTextNode(text.slice(last, match.index)));
      }
      if (match[2] && match[3]) {
        const rawRel = decodeURIComponent(match[3].replace(/^file:\/\/\/d:\/Route\//i, ''));
        const a = document.createElement('a');
        a.className = 'gate-link';
        a.href = `/media?path=${encodeURIComponent(rawRel)}`;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = match[2];
        parent.append(a);
      } else if (match[4]) {
        const c = document.createElement('code');
        c.dir = 'ltr';
        c.textContent = match[4];
        parent.append(c);
      } else if (match[5]) {
        const b = document.createElement('strong');
        b.textContent = match[5];
        parent.append(b);
      }
      last = tokenRe.lastIndex;
    }
    if (last < text.length) {
      parent.append(document.createTextNode(text.slice(last)));
    }
  }

  function getTaskLocation(v) {
    if (v.courseWeek === 4) return '01-filevault-api/http-v1';
    if (v.courseWeek === 5) return '01-filevault-api/express-v2';
    if (v.courseWeek === 6) return '01-filevault-api/internals-lab';
    if (v.courseWeek === 7) return '02-musicana-retail-blog/01-database-design';
    if (v.courseWeek === 8) return '02-musicana-retail-blog/02-mysql-retail-api';
    if (v.courseWeek === 9) return '02-musicana-retail-blog/03-sequelize-bloghub';
    return v.projectId;
  }

  const toastRegion = document.getElementById('toast-region');
  let activeToastTimer = null;

  function dismissToast(toast, returnFocusTo) {
    clearTimeout(activeToastTimer);
    if (!toast || !toast.isConnected) return;
    if (typeof toast.hidePopover === 'function') {
      try {
        toast.hidePopover();
      } catch {
        /* already closed */
      }
    }
    toast.classList.remove(':popover-open');
    toast.remove();
    if (returnFocusTo && returnFocusTo.isConnected && document.activeElement === document.body) {
      returnFocusTo.focus();
    }
  }

  function showToast(message, triggerEl) {
    if (lessonDialog.open || resetDialog.open) return;
    for (const prev of toastRegion.querySelectorAll('.toast-item')) {
      dismissToast(prev);
    }

    const toast = el('div', 'toast-item');
    toast.setAttribute('popover', 'manual');

    const msgSpan = el('span');
    appendRichText(msgSpan, message);

    const closeBtn = el('button', 'btn btn-xs btn-ghost', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'إغلاق الإشعار');
    closeBtn.addEventListener('click', () => {
      const wasFocused = toast.contains(document.activeElement);
      dismissToast(toast, wasFocused ? triggerEl : null);
    });

    toast.append(msgSpan, closeBtn);
    toastRegion.append(toast);

    if (typeof toast.showPopover === 'function') {
      toast.showPopover();
    } else {
      toast.classList.add(':popover-open');
    }

    if (typeof document.ariaNotify === 'function') {
      document.ariaNotify(message);
    } else {
      announce(message);
    }

    const scheduleAutoHide = () => {
      clearTimeout(activeToastTimer);
      activeToastTimer = setTimeout(() => {
        if (toast.contains(document.activeElement)) return;
        dismissToast(toast);
      }, 4000);
    };

    toast.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!toast.contains(document.activeElement)) {
          scheduleAutoHide();
        }
      }, 0);
    });

    scheduleAutoHide();
  }

  async function openInVsCode(targetPath, triggerEl) {
    const inlineStatus = document.getElementById('dialog-vscode-status');
    if (serverAvailable && window.location.protocol.startsWith('http')) {
      try {
        const res = await fetch('/api/open-vscode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetPath }),
        });
        if (res.ok) {
          const msg = `تم فتح \`${targetPath}\` في VS Code`;
          if (lessonDialog.open && inlineStatus) {
            inlineStatus.textContent = `✓ تم الفتح في VS Code`;
          } else {
            showToast(msg, triggerEl);
          }
          return;
        }
      } catch {
        /* fallback to vscode:// URI below */
      }
    }
    const cleanRel = targetPath.replace(/^\/+/, '');
    window.location.href = `vscode://file/d:/Route/${cleanRel}`;
    if (lessonDialog.open && inlineStatus) {
      inlineStatus.textContent = '✓ جاري الفتح عبر vscode://';
    } else {
      showToast(`جاري فتح \`${targetPath}\` في VS Code`, triggerEl);
    }
  }

  function serializeState() {
    return {
      checkedVideos: Array.from(state.checkedVideos),
      checkedGates: Array.from(state.checkedGates),
      notes: state.notes,
      dailySeconds: state.dailySeconds,
      videoPositions: state.videoPositions,
    };
  }

  function applyRawState(raw) {
    state.checkedVideos = new Set(Array.isArray(raw.checkedVideos) ? raw.checkedVideos : []);
    state.checkedGates = new Set(Array.isArray(raw.checkedGates) ? raw.checkedGates : []);
    state.notes = raw.notes && typeof raw.notes === 'object' ? raw.notes : {};
    state.dailySeconds = raw.dailySeconds && typeof raw.dailySeconds === 'object' ? raw.dailySeconds : {};
    state.videoPositions = raw.videoPositions && typeof raw.videoPositions === 'object' ? raw.videoPositions : {};
  }

  async function loadState() {
    try {
      const localRaw = localStorage.getItem(STORAGE_KEY);
      if (localRaw) {
        applyRawState(JSON.parse(localRaw));
      }
    } catch {
      /* ignore */
    }

    const isLocalHttp = window.location.protocol.startsWith('http') && !window.location.hostname.endsWith('.github.io');
    if (isLocalHttp) {
      try {
        const res = await fetch('/api/progress');
        if (res.ok) {
          serverAvailable = true;
          const serverData = await res.json();
          const hasServerData =
            (serverData.checkedVideos && serverData.checkedVideos.length > 0) ||
            (serverData.checkedGates && serverData.checkedGates.length > 0) ||
            (serverData.notes && Object.keys(serverData.notes).length > 0) ||
            (serverData.dailySeconds && Object.keys(serverData.dailySeconds).length > 0) ||
            (serverData.videoPositions && Object.keys(serverData.videoPositions).length > 0);
          if (hasServerData) {
            applyRawState(serverData);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()));
          } else if (
            state.checkedVideos.size > 0 ||
            Object.keys(state.videoPositions).length > 0
          ) {
            await persistState();
          }
        }
      } catch {
        serverAvailable = false;
      }
    }
  }

  async function persistState() {
    const payload = serializeState();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
    if (serverAvailable) {
      try {
        await fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        /* fallback kept in localStorage */
      }
    }
  }

  /* ================= THEME TOGGLE (dark-mode-toggle guidance) ================= */
  const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  const themeBtn = document.getElementById('theme-toggle-btn');

  function getSystemScheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function getRenderedScheme() {
    const stored = (() => {
      try {
        return localStorage.getItem('color-scheme');
      } catch {
        return null;
      }
    })();
    if (stored === 'light' || stored === 'dark') return stored;
    return getSystemScheme();
  }

  themeBtn.addEventListener('click', () => {
    const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
    const sys = getSystemScheme();
    try {
      if (target === sys) {
        localStorage.removeItem('color-scheme');
        metaColorScheme.content = 'light dark';
      } else {
        localStorage.setItem('color-scheme', target);
        metaColorScheme.content = target;
      }
    } catch {
      metaColorScheme.content = target;
    }
    announce(target === 'dark' ? 'تم تفعيل الوضع الداكن' : 'تم تفعيل الوضع الفاتح');
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      metaColorScheme.content = e.newValue ?? 'light dark';
    }
  });

  /* ================= STUDY TIMER ================= */
  const timerDisplay = document.getElementById('timer-display');
  const timerToggleBtn = document.getElementById('timer-toggle-btn');

  function renderTimer() {
    const sec = state.dailySeconds[todayKey()] || 0;
    timerDisplay.textContent = formatDuration(sec);
    const statToday = document.getElementById('stat-today-study');
    if (statToday) statToday.textContent = formatDuration(sec);
  }

  timerToggleBtn.addEventListener('click', () => {
    timerRunning = !timerRunning;
    if (timerRunning) {
      timerToggleBtn.textContent = 'إيقاف مؤقت';
      timerInterval = setInterval(() => {
        const key = todayKey();
        state.dailySeconds[key] = (state.dailySeconds[key] || 0) + 1;
        renderTimer();
        if (state.dailySeconds[key] % 15 === 0) {
          persistState();
        }
      }, 1000);
    } else {
      clearInterval(timerInterval);
      timerToggleBtn.textContent = 'استئناف الجلسة';
      persistState();
    }
  });

  /* ================= VIEW NAVIGATION ================= */
  const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
  const viewSections = Array.from(document.querySelectorAll('.view-section'));

  function switchView(viewName) {
    currentView = viewName;
    for (const btn of navButtons) {
      if (btn.dataset.view === viewName) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }
    for (const sec of viewSections) {
      sec.hidden = sec.id !== `view-${viewName}`;
    }
  }

  for (const btn of navButtons) {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  }

  document.getElementById('jump-to-schedule-btn').addEventListener('click', () => {
    switchView('schedule');
  });

  /* ================= DASHBOARD RENDERING ================= */
  function getNextIncompleteVideo() {
    return (
      allVideos.find((v) => !state.checkedVideos.has(v.id) && (state.videoPositions[v.id] || 0) >= 3) ||
      allVideos.find((v) => !state.checkedVideos.has(v.id)) ||
      allVideos[0]
    );
  }

  function renderDashboard() {
    const doneCount = state.checkedVideos.size;
    const totalCount = DATA.totalVideos;
    const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

    let doneSec = 0;
    for (const v of allVideos) {
      if (state.checkedVideos.has(v.id)) doneSec += v.seconds;
    }
    const leftSec = Math.max(0, DATA.totalSeconds - doneSec);

    let doneDays = 0;
    for (const w of DATA.weeks) {
      for (const d of w.days) {
        if (d.videos.every((v) => state.checkedVideos.has(v.id))) {
          doneDays++;
        }
      }
    }

    document.getElementById('stat-percent').textContent = `${pct}%`;
    const pBar = document.getElementById('stat-progress-bar');
    pBar.value = pct;
    pBar.textContent = `${pct}%`;
    document.getElementById('stat-videos-count').textContent = `${doneCount} / ${totalCount} فيديو مكتمل`;
    document.getElementById('stat-hours-done').textContent = formatDuration(doneSec);
    document.getElementById('stat-hours-left').textContent = `المتبقي: ${formatDuration(leftSec)}`;
    document.getElementById('stat-days-done').textContent = `${doneDays} / ${DATA.studyDays} يوم دراسة مكتمل (قبل الشهرين بـ 11 يوم)`;
    renderTimer();

    // Next lesson card
    const nextVid = getNextIncompleteVideo();
    const nextBox = document.getElementById('next-lesson-card');
    nextBox.replaceChildren();
    if (nextVid) {
      const ctx = dayByVideoId.get(nextVid.id);
      const topRow = el('div', 'tags-row');
      const savedSec = Number(state.videoPositions[nextVid.id] || 0);
      topRow.append(
        el('span', 'badge', `اليوم ${String(ctx.day.day).padStart(2, '0')} · ${ctx.day.date}`),
        el('span', 'badge badge-ltr', nextVid.tag),
        el('span', 'badge badge-ltr', nextVid.duration),
        el('span', 'badge badge-ltr', nextVid.projectId)
      );
      if (savedSec >= 3) {
        topRow.append(el('span', 'badge badge-ltr', `⏸ ${formatTimestamp(savedSec)}`));
      }
      const titleEl = el('strong', 'video-title-en', `${nextVid.id}. ${nextVid.title}`);
      titleEl.dir = 'ltr';
      const taskEl = el('p', 'video-task');
      taskEl.append(document.createTextNode('التاسك: '));
      appendRichText(taskEl, nextVid.task);
      const openLabel = savedSec >= 3 ? `استئناف من ${formatTimestamp(savedSec)} ▶` : 'فتح الفيديو والتاسك ▶';
      const openBtn = el('button', 'btn btn-primary btn-sm', openLabel);
      openBtn.type = 'button';
      openBtn.addEventListener('click', () => openLessonDialog(nextVid.id));
      const nextVsBtn = el('button', 'btn btn-outline btn-sm', 'فتح في VS Code ↗');
      nextVsBtn.type = 'button';
      nextVsBtn.addEventListener('click', () => openInVsCode(getTaskLocation(nextVid), nextVsBtn));
      const btnRow = el('div', 'action-row');
      btnRow.append(openBtn, nextVsBtn);
      nextBox.append(topRow, titleEl, taskEl, btnRow);
    }

    // Weeks mini list
    const weeksList = document.getElementById('weeks-progress-list');
    weeksList.replaceChildren();
    for (const w of DATA.weeks) {
      const wVideos = w.days.flatMap((d) => d.videos);
      const wDone = wVideos.filter((v) => state.checkedVideos.has(v.id)).length;
      const wPct = Math.round((wDone / wVideos.length) * 100);
      const row = el('div', 'week-mini-row');
      row.append(
        el('span', '', `الأسبوع ${w.week} (${w.dateRange})`),
        el('span', 'muted', `${wDone}/${wVideos.length} (${wPct}%)`)
      );
      const prog = document.createElement('progress');
      prog.max = 100;
      prog.value = wPct;
      prog.textContent = `${wPct}%`;
      row.append(prog);
      weeksList.append(row);
    }

    // Active day preview (first incomplete day)
    let activeDay = null;
    for (const w of DATA.weeks) {
      for (const d of w.days) {
        if (d.videos.some((v) => !state.checkedVideos.has(v.id))) {
          activeDay = d;
          break;
        }
      }
      if (activeDay) break;
    }
    if (!activeDay) activeDay = DATA.weeks[0].days[0];

    const preview = document.getElementById('active-day-preview');
    preview.replaceChildren();
    const hdr = el('p', 'muted');
    appendRichText(hdr, `اليوم ${String(activeDay.day).padStart(2, '0')} (${activeDay.weekday} ${activeDay.date}) · ${activeDay.videoCount} فيديوهات (${activeDay.duration}) — ${activeDay.focus}`);
    const list = buildVideoListElement(activeDay.videos);
    preview.append(hdr, list);
  }

  function buildVideoListElement(videos) {
    const ul = el('ul', 'video-list');
    for (const v of videos) {
      const isDone = state.checkedVideos.has(v.id);
      const li = el('li', isDone ? 'video-item is-done' : 'video-item');

      const checkWrap = el('label', 'video-check-label');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'video-check';
      chk.checked = isDone;
      chk.setAttribute('aria-label', `تحديد الدرس ${v.id} كمكتمل`);
      chk.addEventListener('change', () => {
        if (chk.checked) {
          state.checkedVideos.add(v.id);
          announce(`تم إكمال الدرس ${v.id}`);
        } else {
          state.checkedVideos.delete(v.id);
          announce(`تم إلغاء إكمال الدرس ${v.id}`);
        }
        persistState();
        refreshAllViews();
      });
      checkWrap.append(chk);

      const info = el('div', 'video-info');
      const titleRow = el('div', 'video-title-row');
      const idBadge = el('span', isDone ? 'badge badge-ltr badge-done' : 'badge badge-ltr', `#${String(v.id).padStart(3, '0')} · ${v.tag}`);
      const titleSpan = el('span', 'video-title-en', v.title);
      titleSpan.dir = 'ltr';
      titleSpan.lang = 'en';
      const durBadge = el('span', 'badge badge-ltr', v.duration);
      const projBadge = el('span', 'badge badge-ltr', v.projectId);
      titleRow.append(idBadge, titleSpan, durBadge, projBadge);
      const savedPos = Number(state.videoPositions[v.id] || 0);
      if (savedPos >= 3 && !isDone) {
        titleRow.append(el('span', 'badge badge-ltr', `⏸ ${formatTimestamp(savedPos)}`));
      }

      const taskP = el('p', 'video-task');
      appendRichText(taskP, v.task);
      info.append(titleRow, taskP);

      const actions = el('div', 'video-actions');
      const playBtn = el('button', 'btn btn-sm btn-outline', 'تشغيل / تفاصيل');
      playBtn.type = 'button';
      playBtn.addEventListener('click', () => openLessonDialog(v.id));
      const vsBtn = el('button', 'btn btn-sm btn-primary', 'فتح في VS Code ↗');
      vsBtn.type = 'button';
      vsBtn.setAttribute('aria-label', `فتح مكان تاسك الدرس ${v.id} في VS Code`);
      vsBtn.addEventListener('click', () => openInVsCode(getTaskLocation(v), vsBtn));
      actions.append(playBtn, vsBtn);

      if (state.notes[v.id]) {
        actions.append(el('span', 'badge', '📝 ملاحظة'));
      }

      li.append(checkWrap, info, actions);
      ul.append(li);
    }
    return ul;
  }

  /* ================= SCHEDULE & FILTERS ================= */
  const weekFilter = document.getElementById('week-filter');
  const projectFilter = document.getElementById('project-filter');
  const statusFilter = document.getElementById('status-filter');
  const searchInput = document.getElementById('search-input');
  const daysAccordion = document.getElementById('days-accordion');
  const toggleAllBtn = document.getElementById('toggle-all-days-btn');

  function populateFilterOptions() {
    for (const w of DATA.weeks) {
      const opt = document.createElement('option');
      opt.value = String(w.week);
      opt.textContent = `الأسبوع ${w.week} (${w.dateRange})`;
      weekFilter.append(opt);
    }
    for (const p of DATA.projects) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.num}. ${p.name} (${p.id})`;
      projectFilter.append(opt);
    }
  }

  function renderSchedule() {
    const q = searchInput.value.trim().toLowerCase();
    const wf = weekFilter.value;
    const pf = projectFilter.value;
    const sf = statusFilter.value;
    const hasFilter = q !== '' || wf !== 'all' || pf !== 'all' || sf !== 'all';

    daysAccordion.replaceChildren();
    let matchedCount = 0;

    for (const w of DATA.weeks) {
      if (wf !== 'all' && String(w.week) !== wf) continue;

      const weekGroup = el('section', 'week-group');
      const banner = el('div', 'week-banner');
      const h3 = el('h3');
      appendRichText(h3, `الأسبوع الفعلي ${w.week} (${w.dateRange}) — ${w.title}`);
      const meta = el('span', 'muted');
      appendRichText(meta, `إجمالي الفيديو: ${w.totalDuration} · ${w.activeProjects}`);
      banner.append(h3, meta);
      weekGroup.append(banner);

      let weekHasDays = false;

      for (const d of w.days) {
        const filteredVideos = d.videos.filter((v) => {
          if (pf !== 'all' && v.projectId !== pf) return false;
          const isDone = state.checkedVideos.has(v.id);
          if (sf === 'done' && !isDone) return false;
          if (sf === 'pending' && isDone) return false;
          if (q) {
            const hay = `${v.id} ${v.tag} ${v.title} ${v.task} ${v.projectId}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (filteredVideos.length === 0) continue;
        weekHasDays = true;
        matchedCount += filteredVideos.length;

        const details = document.createElement('details');
        details.className = 'day-card';
        const dayDoneCount = d.videos.filter((v) => state.checkedVideos.has(v.id)).length;
        const isDayComplete = dayDoneCount === d.videos.length;
        if (hasFilter || (!isDayComplete && d.day === 1)) {
          details.open = true;
        }

        const summary = document.createElement('summary');
        const mainSpan = el('span', 'summary-main');
        const mainText = el('span');
        appendRichText(mainText, `اليوم ${String(d.day).padStart(2, '0')} (${d.weekday} ${d.date}) — ${d.focus}`);
        mainSpan.append(mainText);
        const metaSpan = el('span', 'summary-meta');
        metaSpan.append(
          el('span', 'badge', `${filteredVideos.length} فيديو · ${d.duration}`),
          el('span', isDayComplete ? 'badge badge-done' : 'badge', `${dayDoneCount}/${d.videos.length} منجز`)
        );
        summary.append(mainSpan, metaSpan);

        const body = el('div', 'day-body');
        body.append(buildVideoListElement(filteredVideos));
        details.append(summary, body);
        weekGroup.append(details);
      }

      if (w.weekendGate && pf === 'all' && sf !== 'done' && !q) {
        const gate = el('div', 'gate-card');
        const gateH4 = el('h4');
        appendRichText(gateH4, w.weekendGate.title);
        gate.append(gateH4);
        const gateList = el('div', 'gate-list');
        w.weekendGate.items.forEach((txt, idx) => {
          const gateId = `w${w.week}_g${idx}`;
          const lbl = el('label', 'gate-item');
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = state.checkedGates.has(gateId);
          chk.addEventListener('change', () => {
            if (chk.checked) state.checkedGates.add(gateId);
            else state.checkedGates.delete(gateId);
            persistState();
          });
          const span = el('span');
          appendRichText(span, txt);
          lbl.append(chk, span);
          gateList.append(lbl);
        });
        gate.append(gateList);
        weekGroup.append(gate);
      }

      if (weekHasDays) {
        daysAccordion.append(weekGroup);
      }
    }

    document.getElementById('filter-summary').textContent = `يعرض حاليًا ${matchedCount} من أصل ${DATA.totalVideos} فيديو.`;
    syncToggleAllButton();
  }

  function syncToggleAllButton() {
    const allDetails = Array.from(daysAccordion.querySelectorAll('details.day-card'));
    const allOpen = allDetails.length > 0 && allDetails.every((d) => d.open);
    toggleAllBtn.setAttribute('aria-expanded', String(allOpen));
  }

  function handleToggleAll() {
    const expand = toggleAllBtn.getAttribute('aria-expanded') !== 'true';
    for (const det of daysAccordion.querySelectorAll('details.day-card')) {
      det.open = expand;
    }
    syncToggleAllButton();
  }

  document.addEventListener('command', (event) => {
    if (event.command === '--toggle-all') {
      handleToggleAll();
    }
  }, { capture: true });

  if (!Object.hasOwn(HTMLButtonElement.prototype, 'commandForElement')) {
    toggleAllBtn.addEventListener('click', handleToggleAll);
  }

  daysAccordion.addEventListener('toggle', (event) => {
    if (event.target.matches('details.day-card')) {
      syncToggleAllButton();
    }
  }, { capture: true });

  [searchInput, weekFilter, projectFilter, statusFilter].forEach((ctrl) => {
    ctrl.addEventListener('input', renderSchedule);
    ctrl.addEventListener('change', renderSchedule);
  });

  /* ================= PROJECTS VIEW ================= */
  function renderProjects() {
    const grid = document.getElementById('projects-grid');
    grid.replaceChildren();
    for (const p of DATA.projects) {
      const pVideos = allVideos.filter((v) => v.projectId === p.id);
      const pDone = pVideos.filter((v) => state.checkedVideos.has(v.id)).length;
      const pSec = pVideos.reduce((acc, v) => acc + v.seconds, 0);
      const pct = pVideos.length ? Math.round((pDone / pVideos.length) * 100) : 0;

      const card = el('article', 'project-card');
      const header = el('div', 'tags-row');
      header.append(
        el('span', 'badge', `مشروع #${p.num}`),
        el('span', 'badge', p.weeks),
        el('span', 'badge', formatDuration(pSec))
      );
      const title = el('h3', '', `${p.name} (${p.id})`);
      const sub = el('p', 'muted', p.subtitle);
      const pathCode = el('code', '', `d:\\Route\\${p.id}`);
      pathCode.dir = 'ltr';

      const prog = document.createElement('progress');
      prog.max = 100;
      prog.value = pct;
      prog.textContent = `${pct}%`;

      const stat = el('span', 'stat-meta', `${pDone} / ${pVideos.length} تاسك مكتمل (${pct}%)`);

      const stackRow = el('div', 'tags-row');
      for (const s of p.stack) {
        stackRow.append(el('span', 'badge', s));
      }

      const jumpBtn = el('button', 'btn btn-sm btn-outline', 'عرض دروس وتاسكات المشروع');
      jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => {
        projectFilter.value = p.id;
        weekFilter.value = 'all';
        statusFilter.value = 'all';
        searchInput.value = '';
        renderSchedule();
        switchView('schedule');
      });

      const projVsBtn = el('button', 'btn btn-sm btn-primary', 'فتح المشروع في VS Code ↗');
      projVsBtn.type = 'button';
      projVsBtn.addEventListener('click', () => openInVsCode(p.id, projVsBtn));

      const projBtnRow = el('div', 'action-row');
      projBtnRow.append(projVsBtn, jumpBtn);

      card.append(header, title, sub, pathCode, prog, stat, stackRow, projBtnRow);
      grid.append(card);
    }
  }

  /* ================= RESOURCES & ASSIGNMENTS VIEW ================= */
  function renderResources() {
    const aGrid = document.getElementById('assignments-grid');
    aGrid.replaceChildren();
    for (const a of DATA.assignments) {
      const card = el('article', 'resource-card');
      const tags = el('div', 'tags-row');
      tags.append(el('span', 'badge', a.cw), el('span', 'badge', a.projectId));
      const h4 = el('h4', '', a.title);
      h4.dir = 'ltr';

      const link = document.createElement('a');
      link.className = 'btn btn-sm btn-primary';
      link.href = `/media?path=${encodeURIComponent(a.relPath)}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'فتح ملف الـ PDF ↗';

      card.append(tags, h4);
      if (a.bonus) {
        card.append(el('p', 'muted', `LeetCode Bonus: ${a.bonus}`));
      }
      card.append(link);
      aGrid.append(card);
    }

    const nGrid = document.getElementById('notes-grid');
    nGrid.replaceChildren();
    for (const item of EXTRA_NOTES_FILES) {
      const a = document.createElement('a');
      a.className = 'btn btn-outline';
      a.href = `/media?path=${encodeURIComponent(item.relPath)}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = item.label;
      nGrid.append(a);
    }
  }

  /* ================= LESSON PLAYER DIALOG (dialog + light-dismiss + tabs) ================= */
  const lessonDialog = document.getElementById('lesson-dialog');
  const videoEl = document.getElementById('lesson-video');
  const fallbackBanner = document.getElementById('video-fallback-banner');
  const noteInput = document.getElementById('lesson-note-input');
  const toggleDoneBtn = document.getElementById('toggle-lesson-done-btn');
  const resumeBar = document.getElementById('resume-status-bar');
  const resumeText = document.getElementById('resume-status-text');
  const restartVideoBtn = document.getElementById('restart-video-btn');

  function saveCurrentVideoPosition(forceImmediate = false, useBeacon = false) {
    if (!activeLessonId || videoEl.hidden || !videoEl.getAttribute('src') || pendingResumeVideoId === activeLessonId) return;
    const nowMs = Date.now();
    if (!forceImmediate && nowMs - lastSavedPosMs < 3000) return;

    const cur = Math.floor(Number(videoEl.currentTime) || 0);
    const dur = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;

    if (dur > 10 && cur >= dur - 5) {
      delete state.videoPositions[activeLessonId];
      resumeBar.hidden = true;
    } else if (cur >= 3) {
      state.videoPositions[activeLessonId] = cur;
      resumeText.textContent = `نقطة التوقف المحفوظة: ${formatTimestamp(cur)}`;
      resumeBar.hidden = false;
    } else if (forceImmediate) {
      delete state.videoPositions[activeLessonId];
      resumeBar.hidden = true;
    } else {
      return;
    }

    lastSavedPosMs = nowMs;
    if (useBeacon && serverAvailable && typeof navigator.sendBeacon === 'function') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()));
        navigator.sendBeacon('/api/progress', new Blob([JSON.stringify(serializeState())], { type: 'application/json' }));
        return;
      } catch {
        /* fallback */
      }
    }
    persistState();
  }

  function applyClosedByFallback(dialog) {
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) dialog.close();
      });
    }
  }

  applyClosedByFallback(lessonDialog);

  function openLessonDialog(videoId) {
    const v = videoById.get(videoId);
    if (!v) return;
    if (activeLessonId && activeLessonId !== videoId && lessonDialog.open) {
      saveCurrentVideoPosition(true);
    }
    activeLessonId = videoId;
    pendingResumeVideoId = videoId;
    const ctx = dayByVideoId.get(videoId);

    document.getElementById('dialog-lesson-meta').textContent = `الأسبوع ${ctx.week} · اليوم ${String(ctx.day.day).padStart(2, '0')} (${ctx.day.date}) · ${v.tag} · ${v.duration}`;
    document.getElementById('dialog-lesson-title').textContent = `${String(v.id).padStart(3, '0')}. ${v.title}`;
    const taskTarget = document.getElementById('dialog-task-text');
    taskTarget.replaceChildren();
    appendRichText(taskTarget, v.task);
    const taskLoc = getTaskLocation(v);
    document.getElementById('dialog-project-dir').textContent = `d:\\Route\\${taskLoc.replaceAll('/', '\\')}`;
    document.getElementById('dialog-vscode-status').textContent = '';
    document.getElementById('dialog-rel-path').textContent = v.relPath;
    document.getElementById('video-disk-path').textContent = `d:\\Route\\${v.relPath.replaceAll('/', '\\')}`;

    const isDone = state.checkedVideos.has(v.id);
    toggleDoneBtn.textContent = isDone ? 'مكتمل ✓ (إلغاء)' : 'تحديد كمكتمل ✓';

    noteInput.value = state.notes[v.id] || '';

    const savedSec = Number(state.videoPositions[v.id] || 0);
    if (savedSec >= 3) {
      resumeText.textContent = `متابعة من ${formatTimestamp(savedSec)}`;
      resumeBar.hidden = false;
    } else {
      resumeBar.hidden = true;
    }

    if (serverAvailable) {
      fallbackBanner.hidden = true;
      videoEl.hidden = false;
      videoEl.src = `/media?path=${encodeURIComponent(v.relPath)}`;
      videoEl.playbackRate = playbackSpeed;
    } else {
      videoEl.hidden = true;
      fallbackBanner.hidden = false;
    }

    document.getElementById('prev-lesson-btn').disabled = v.id <= 1;
    document.getElementById('next-lesson-btn').disabled = v.id >= allVideos.length;

    if (!lessonDialog.open) {
      lessonDialog.showModal();
    }
  }

  videoEl.addEventListener('loadedmetadata', () => {
    if (!activeLessonId || pendingResumeVideoId !== activeLessonId) return;
    pendingResumeVideoId = null;
    const savedSec = Number(state.videoPositions[activeLessonId] || 0);
    if (savedSec >= 3 && (!Number.isFinite(videoEl.duration) || savedSec < videoEl.duration - 5)) {
      videoEl.currentTime = savedSec;
      resumeText.textContent = `تم الاستئناف من ${formatTimestamp(savedSec)}`;
      resumeBar.hidden = false;
    }
  });

  videoEl.addEventListener('timeupdate', () => {
    saveCurrentVideoPosition(false);
  });

  videoEl.addEventListener('pause', () => {
    saveCurrentVideoPosition(true);
    refreshAllViews();
  });

  videoEl.addEventListener('seeked', () => {
    saveCurrentVideoPosition(true);
  });

  videoEl.addEventListener('ended', () => {
    if (!activeLessonId) return;
    delete state.videoPositions[activeLessonId];
    resumeBar.hidden = true;
    persistState();
    refreshAllViews();
  });

  restartVideoBtn.addEventListener('click', () => {
    if (!activeLessonId) return;
    videoEl.currentTime = 0;
    delete state.videoPositions[activeLessonId];
    resumeBar.hidden = true;
    persistState();
    refreshAllViews();
  });

  videoEl.addEventListener('error', () => {
    videoEl.hidden = true;
    fallbackBanner.hidden = false;
  });

  document.getElementById('close-lesson-dialog-btn').addEventListener('click', () => {
    lessonDialog.close();
  });

  document.getElementById('dialog-open-vscode-btn').addEventListener('click', (e) => {
    if (!activeLessonId) return;
    const v = videoById.get(activeLessonId);
    if (v) openInVsCode(getTaskLocation(v), e.currentTarget);
  });

  lessonDialog.addEventListener('close', () => {
    saveCurrentVideoPosition(true);
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    pendingResumeVideoId = null;
    lessonDialog.returnValue = '';
    refreshAllViews();
  });

  window.addEventListener('pagehide', () => {
    if (lessonDialog.open) {
      saveCurrentVideoPosition(true, true);
    }
  });

  for (const sBtn of document.querySelectorAll('.speed-btn')) {
    const spd = Number(sBtn.dataset.speed);
    sBtn.setAttribute('aria-pressed', String(spd === playbackSpeed));
    sBtn.addEventListener('click', () => {
      playbackSpeed = spd;
      videoEl.playbackRate = spd;
      for (const b of document.querySelectorAll('.speed-btn')) {
        b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === spd));
      }
    });
  }

  toggleDoneBtn.addEventListener('click', () => {
    if (!activeLessonId) return;
    if (state.checkedVideos.has(activeLessonId)) {
      state.checkedVideos.delete(activeLessonId);
      toggleDoneBtn.textContent = 'تحديد كمكتمل ✓';
    } else {
      state.checkedVideos.add(activeLessonId);
      toggleDoneBtn.textContent = 'مكتمل ✓ (إلغاء)';
    }
    persistState();
    refreshAllViews();
  });

  document.getElementById('prev-lesson-btn').addEventListener('click', () => {
    saveCurrentVideoPosition(true);
    if (activeLessonId > 1) openLessonDialog(activeLessonId - 1);
  });

  document.getElementById('next-lesson-btn').addEventListener('click', () => {
    saveCurrentVideoPosition(true);
    if (activeLessonId < allVideos.length) openLessonDialog(activeLessonId + 1);
  });

  noteInput.addEventListener('input', () => {
    if (!activeLessonId) return;
    const val = noteInput.value.trim();
    if (val) state.notes[activeLessonId] = noteInput.value;
    else delete state.notes[activeLessonId];
    persistState();
  });

  document.getElementById('resume-next-btn').addEventListener('click', () => {
    const nextVid = getNextIncompleteVideo();
    if (nextVid) openLessonDialog(nextVid.id);
  });

  /* Dialog Tabs (tabs + search-hidden-content guidance) */
  const tabBtns = Array.from(document.querySelectorAll('#dialog-tablist [role="tab"]'));
  const tabPanels = [document.getElementById('panel-task'), document.getElementById('panel-notes')];

  function selectDialogTab(selectedBtn) {
    tabBtns.forEach((btn, i) => {
      const active = btn === selectedBtn;
      btn.setAttribute('aria-selected', String(active));
      btn.toggleAttribute('focusgroupstart', active);
      const panel = tabPanels[i];
      if (active) {
        panel.hidden = false;
        panel.setAttribute('tabindex', '0');
      } else {
        panel.hidden = 'until-found';
        panel.removeAttribute('tabindex');
      }
    });
  }

  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => selectDialogTab(btn));
    btn.addEventListener('focus', () => selectDialogTab(btn));
    if (!Object.hasOwn(HTMLElement.prototype, 'focusGroup')) {
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const nextIdx = (idx + 1) % tabBtns.length;
          tabBtns[nextIdx].focus();
        }
      });
    }
  });

  document.querySelector('.dialog-tabs').addEventListener('beforematch', (e) => {
    const targetPanel = e.target.closest('[role="tabpanel"]');
    if (!targetPanel) return;
    const idx = tabPanels.indexOf(targetPanel);
    if (idx !== -1) selectDialogTab(tabBtns[idx]);
  });

  /* Reset Dialog */
  const resetDialog = document.getElementById('confirm-reset-dialog');
  applyClosedByFallback(resetDialog);

  document.getElementById('open-reset-btn').addEventListener('click', () => {
    resetDialog.showModal();
  });

  resetDialog.addEventListener('close', () => {
    if (resetDialog.returnValue === 'confirm') {
      state = { checkedVideos: new Set(), checkedGates: new Set(), notes: {}, dailySeconds: {}, videoPositions: {} };
      persistState();
      refreshAllViews();
      announce('تمت إعادة ضبط التقدم بالكامل');
    }
    resetDialog.returnValue = '';
  });

  function refreshAllViews() {
    renderDashboard();
    renderSchedule();
    renderProjects();
  }

  async function init() {
    await loadState();
    populateFilterOptions();
    renderResources();
    refreshAllViews();
  }

  init();
})();
