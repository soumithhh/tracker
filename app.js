/* ==========================================================================
   Soumith’s Reading Log — Personal Reading Tracker & Historical Reading Log
   Static Vanilla JS Application (GitHub Pages + Google Apps Script Backend)
   ========================================================================== */

const CONFIG = {
  // Paste your deployed Google Apps Script Web App URL here once ready.
  // Leave blank ('') to run in built-in Demo Mode (stored in localStorage).
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbyByipZQVyiZGj65m0AecCCQu6zlwbBkSkbeRa9A2PuCheUu2m8GcOwU4VNWeR22X33/exec',
};

const STORAGE_KEYS = {
  SCRIPT_URL: 'soumith_reading_script_url_v1',
  PIN: 'soumith_reading_pin_v1',
  DEMO_DATA: 'soumith_reading_demo_data_v1',
};

/* ---------- App State ---------- */
const state = {
  mode: 'demo', // 'demo' | 'live'
  scriptUrl: '',
  pin: '',
  view: 'today',
  books: [],
  logs: [],
  settings: {
    Yearly_Book_Goal: '24',
    Daily_Minutes_Goal: '40',
  },
  libraryStatus: 'All',
  libraryFormat: 'All',
  librarySearch: '',
  timelineSearch: '',
  logModal: {
    bookId: '',
    logMode: 'Session', // 'Session' | 'Position'
    unit: 'Primary',    // 'Primary' (Pages/Minutes) | 'Percentage'
    completionRating: 0,
  },
  detailBookId: '',
  olResults: [],
  addBookEbookUnit: 'percent', // 'percent' | 'pages'
};

/* ---------- Date & Format Helpers ---------- */
function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function offsetDateISO(daysDelta, fromISO) {
  const base = fromISO ? new Date(fromISO + 'T00:00:00') : new Date();
  base.setDate(base.getDate() + daysDelta);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatFullDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMinutesHM(totalMins) {
  const mins = Math.max(0, Math.round(Number(totalMins) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatUnits(units, format) {
  const n = Math.max(0, Math.round(Number(units) || 0));
  return format === 'Audiobook' ? formatMinutesHM(n) : `p. ${n}`;
}

function formatProgressLine(book) {
  if (book.Format === 'Audiobook') {
    return `${formatMinutesHM(book.Current_Units)} / ${formatMinutesHM(book.Total_Units)}`;
  }
  return `p. ${Math.round(Number(book.Current_Units) || 0)} / ${Math.round(Number(book.Total_Units) || 0)}`;
}

function formatDelta(delta, format) {
  const n = Math.round(Number(delta) || 0);
  const sign = n >= 0 ? '+' : '';
  if (format === 'Audiobook') {
    return `${sign}${n < 0 ? '-' : ''}${formatMinutesHM(Math.abs(n))}`;
  }
  return `${sign}${n} ${Math.abs(n) === 1 ? 'page' : 'pages'}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/* ---------- UI Feedback ---------- */
let busyCount = 0;
function setBusy(isBusy) {
  busyCount += isBusy ? 1 : -1;
  if (busyCount < 0) busyCount = 0;
  document.getElementById('global-loading').hidden = busyCount === 0;
}

function toast(message, isError = false) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3200);
}

function setButtonLoading(btn, loading, loadingLabel = 'Saving…') {
  if (!btn) return;
  if (loading) {
    btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${escapeHtml(loadingLabel)}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
  }
}

/* ---------- Demo Data Seeder ---------- */
function createDemoData() {
  const t0 = todayISO();
  const books = [
    {
      Book_ID: 'bk_orbital',
      Title: 'Orbital',
      Author: 'Samantha Harvey',
      Format: 'Physical',
      Total_Units: 208,
      Current_Units: 142,
      Progress_Percent: 68,
      Status: 'Currently Reading',
      Rating: '',
      Start_Date: offsetDateISO(-8),
      Finish_Date: '',
      Cover_URL: 'assets/covers/orbital.png',
      Review_Notes: 'Quiet, meditative prose about six astronauts watching sixteen sunrises in a single day.',
      Created_At: new Date().toISOString(),
    },
    {
      Book_ID: 'bk_piranesi',
      Title: 'Piranesi',
      Author: 'Susanna Clarke',
      Format: 'Ebook',
      Total_Units: 245,
      Current_Units: 94,
      Progress_Percent: 38,
      Status: 'Currently Reading',
      Rating: '',
      Start_Date: offsetDateISO(-6),
      Finish_Date: '',
      Cover_URL: 'assets/covers/piranesi.png',
      Review_Notes: 'The House feels infinite and eerily calm. Loving the journal structure.',
      Created_At: new Date().toISOString(),
    },
    {
      Book_ID: 'bk_creative',
      Title: 'The Creative Act',
      Author: 'Rick Rubin',
      Format: 'Audiobook',
      Total_Units: 540, // 9h 00m
      Current_Units: 195, // 3h 15m
      Progress_Percent: 36,
      Status: 'Currently Reading',
      Rating: '',
      Start_Date: offsetDateISO(-10),
      Finish_Date: '',
      Cover_URL: 'assets/covers/creative-act.png',
      Review_Notes: 'Great morning walk listen — short aphorisms on attention and craft.',
      Created_At: new Date().toISOString(),
    },
    {
      Book_ID: 'bk_atomic',
      Title: 'Atomic Habits',
      Author: 'James Clear',
      Format: 'Physical',
      Total_Units: 320,
      Current_Units: 320,
      Progress_Percent: 100,
      Status: 'Completed',
      Rating: 5,
      Start_Date: offsetDateISO(-32),
      Finish_Date: offsetDateISO(-12),
      Cover_URL: '',
      Review_Notes: 'Tiny compounding habits beat dramatic overhauls every time.',
      Created_At: new Date().toISOString(),
    },
    {
      Book_ID: 'bk_klara',
      Title: 'Klara and the Sun',
      Author: 'Kazuo Ishiguro',
      Format: 'Ebook',
      Total_Units: 303,
      Current_Units: 0,
      Progress_Percent: 0,
      Status: 'TBR',
      Rating: '',
      Start_Date: '',
      Finish_Date: '',
      Cover_URL: '',
      Review_Notes: 'Up next after finishing Orbital.',
      Created_At: new Date().toISOString(),
    },
  ];

  const logs = [
    {
      Log_ID: 'lg_1',
      Date: t0,
      Book_ID: 'bk_orbital',
      Book_Title: 'Orbital',
      Format: 'Physical',
      Input_Type: 'Pages',
      Log_Mode: 'Session',
      Input_Value: 24,
      Delta_Units: 24,
      Percent_After: 68,
      Session_Note: 'The passage crossing over the Sahara at dusk stopped me cold.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_2',
      Date: offsetDateISO(-1),
      Book_ID: 'bk_creative',
      Book_Title: 'The Creative Act',
      Format: 'Audiobook',
      Input_Type: 'Minutes',
      Log_Mode: 'Session',
      Input_Value: 45,
      Delta_Units: 45,
      Percent_After: 36,
      Session_Note: 'Morning walk — chapter on "The Seed" was genuinely grounding.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_3',
      Date: offsetDateISO(-2),
      Book_ID: 'bk_piranesi',
      Book_Title: 'Piranesi',
      Format: 'Ebook',
      Input_Type: 'Pages',
      Log_Mode: 'Session',
      Input_Value: 30,
      Delta_Units: 30,
      Percent_After: 38,
      Session_Note: 'Meeting the Other in the lower halls — something feels slightly off.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_4',
      Date: offsetDateISO(-3),
      Book_ID: 'bk_orbital',
      Book_Title: 'Orbital',
      Format: 'Physical',
      Input_Type: 'Pages',
      Log_Mode: 'Session',
      Input_Value: 28,
      Delta_Units: 28,
      Percent_After: 57,
      Session_Note: 'Read slowly with morning coffee.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_5',
      Date: offsetDateISO(-4),
      Book_ID: 'bk_creative',
      Book_Title: 'The Creative Act',
      Format: 'Audiobook',
      Input_Type: 'Minutes',
      Log_Mode: 'Session',
      Input_Value: 35,
      Delta_Units: 35,
      Percent_After: 28,
      Session_Note: '',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_6',
      Date: offsetDateISO(-5),
      Book_ID: 'bk_orbital',
      Book_Title: 'Orbital',
      Format: 'Physical',
      Input_Type: 'Pages',
      Log_Mode: 'Session',
      Input_Value: 32,
      Delta_Units: 32,
      Percent_After: 43,
      Session_Note: 'Loved the typhoon seen from orbit.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_7',
      Date: offsetDateISO(-6),
      Book_ID: 'bk_piranesi',
      Book_Title: 'Piranesi',
      Format: 'Ebook',
      Input_Type: 'Pages',
      Log_Mode: 'Position',
      Input_Value: 64,
      Delta_Units: 64,
      Percent_After: 26,
      Session_Note: 'Started Piranesi — completely hooked by the tides.',
      Timestamp: new Date().toISOString(),
    },
    {
      Log_ID: 'lg_8',
      Date: offsetDateISO(-12),
      Book_ID: 'bk_atomic',
      Book_Title: 'Atomic Habits',
      Format: 'Physical',
      Input_Type: 'Pages',
      Log_Mode: 'Position',
      Input_Value: 320,
      Delta_Units: 48,
      Percent_After: 100,
      Session_Note: 'Finished! Great refresher on habit stacking.',
      Timestamp: new Date().toISOString(),
    },
  ];

  return {
    books,
    logs,
    settings: {
      Yearly_Book_Goal: '24',
      Daily_Minutes_Goal: '40',
    },
  };
}

function saveDemoData() {
  localStorage.setItem(STORAGE_KEYS.DEMO_DATA, JSON.stringify({
    books: state.books,
    logs: state.logs,
    settings: state.settings,
  }));
}

function loadDemoData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_DATA);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.books) && Array.isArray(parsed.logs)) {
        state.books = parsed.books;
        state.logs = parsed.logs;
        state.settings = Object.assign({ Yearly_Book_Goal: '24', Daily_Minutes_Goal: '40' }, parsed.settings || {});
        return;
      }
    }
  } catch (e) {
    console.warn('Could not parse demo data, reseeding.', e);
  }
  const seeded = createDemoData();
  state.books = seeded.books;
  state.logs = seeded.logs;
  state.settings = seeded.settings;
  saveDemoData();
}

/* ---------- Zero-CORS Google Apps Script API Client ---------- */
async function apiCall(action, data = {}, overrideUrl = null, overridePin = null) {
  const url = (overrideUrl !== null ? overrideUrl : state.scriptUrl).trim();
  const pin = (overridePin !== null ? overridePin : state.pin).trim();

  if (!url) {
    throw new Error('No Apps Script URL configured.');
  }

  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      pin,
      action,
      data,
    }),
  });

  if (!res.ok) {
    throw new Error(`Server returned HTTP ${res.status}`);
  }

  const json = await res.json();
  if (!json || json.ok === false) {
    throw new Error(json && json.error ? json.error : 'Request failed.');
  }
  return json;
}

/* ---------- Unified Data Actions (Live or Demo) ---------- */
async function syncFromServer() {
  if (state.mode !== 'live') {
    loadDemoData();
    renderAll();
    return;
  }
  setBusy(true);
  try {
    const res = await apiCall('getAll');
    state.books = (res.books || []).map(normalizeBook);
    state.logs = (res.logs || []).map(normalizeLog);
    state.settings = Object.assign({ Yearly_Book_Goal: '24', Daily_Minutes_Goal: '40' }, res.settings || {});
    renderAll();
  } catch (err) {
    toast('Sync failed: ' + err.message, true);
    throw err;
  } finally {
    setBusy(false);
  }
}

function normalizeBook(b) {
  const total = Math.max(0, Number(b.Total_Units) || 0);
  const current = Math.max(0, Math.min(total || Infinity, Number(b.Current_Units) || 0));
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : Math.min(100, Number(b.Progress_Percent) || 0);
  return Object.assign({}, b, {
    Total_Units: total,
    Current_Units: current,
    Progress_Percent: pct,
    Rating: b.Rating === '' || b.Rating == null ? '' : Number(b.Rating),
    Date: undefined,
  });
}

function normalizeLog(l) {
  return Object.assign({}, l, {
    Date: String(l.Date || '').slice(0, 10),
    Input_Value: Number(l.Input_Value) || 0,
    Delta_Units: Number(l.Delta_Units) || 0,
    Percent_After: Number(l.Percent_After) || 0,
  });
}

async function createBook(bookData) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      const res = await apiCall('addBook', bookData);
      const saved = normalizeBook(res.book);
      state.books.unshift(saved);
      renderAll();
      return saved;
    } finally {
      setBusy(false);
    }
  } else {
    const total = Math.max(0, Number(bookData.Total_Units) || 0);
    const current = Math.max(0, Math.min(total || Infinity, Number(bookData.Current_Units) || 0));
    const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const book = {
      Book_ID: genId('bk'),
      Title: bookData.Title.trim(),
      Author: bookData.Author.trim(),
      Format: bookData.Format || 'Physical',
      Total_Units: total,
      Current_Units: current,
      Progress_Percent: pct,
      Status: pct >= 100 && total > 0 ? 'Completed' : (bookData.Status || 'Currently Reading'),
      Rating: bookData.Rating || '',
      Start_Date: bookData.Start_Date || (bookData.Status === 'Currently Reading' ? todayISO() : ''),
      Finish_Date: pct >= 100 && total > 0 ? todayISO() : '',
      Cover_URL: (bookData.Cover_URL || '').trim(),
      Review_Notes: (bookData.Review_Notes || '').trim(),
      Created_At: new Date().toISOString(),
    };
    state.books.unshift(book);
    saveDemoData();
    renderAll();
    return book;
  }
}

async function updateBook(bookData) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      const res = await apiCall('updateBook', bookData);
      const saved = normalizeBook(res.book);
      const idx = state.books.findIndex((b) => b.Book_ID === saved.Book_ID);
      if (idx >= 0) state.books[idx] = saved;
      renderAll();
      return saved;
    } finally {
      setBusy(false);
    }
  } else {
    const idx = state.books.findIndex((b) => b.Book_ID === bookData.Book_ID);
    if (idx === -1) throw new Error('Book not found.');
    const merged = normalizeBook(Object.assign({}, state.books[idx], bookData));
    state.books[idx] = merged;
    saveDemoData();
    renderAll();
    return merged;
  }
}

async function deleteBook(bookId) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      await apiCall('deleteBook', { Book_ID: bookId });
      state.books = state.books.filter((b) => b.Book_ID !== bookId);
      state.logs = state.logs.filter((l) => l.Book_ID !== bookId);
      renderAll();
    } finally {
      setBusy(false);
    }
  } else {
    state.books = state.books.filter((b) => b.Book_ID !== bookId);
    state.logs = state.logs.filter((l) => l.Book_ID !== bookId);
    saveDemoData();
    renderAll();
  }
}

async function recordProgress(payload) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      const res = await apiCall('logProgress', payload);
      const updatedBook = normalizeBook(res.book);
      const idx = state.books.findIndex((b) => b.Book_ID === updatedBook.Book_ID);
      if (idx >= 0) state.books[idx] = updatedBook;
      state.logs.unshift(normalizeLog(res.log));
      renderAll();
      return res;
    } finally {
      setBusy(false);
    }
  } else {
    const idx = state.books.findIndex((b) => b.Book_ID === payload.Book_ID);
    if (idx === -1) throw new Error('Book not found.');
    const book = state.books[idx];
    const total = Math.max(0, Number(book.Total_Units) || 0);
    const nextUnits = Math.max(0, Math.min(total || Infinity, Math.round(payload.New_Current_Units)));
    const pct = total > 0 ? Math.min(100, Math.round((nextUnits / total) * 100)) : 0;

    const updatedBook = Object.assign({}, book, {
      Current_Units: nextUnits,
      Progress_Percent: pct,
      Start_Date: book.Start_Date || payload.Date,
    });
    if (pct >= 100 && total > 0) {
      updatedBook.Status = 'Completed';
      if (!updatedBook.Finish_Date) updatedBook.Finish_Date = payload.Date;
    } else if (updatedBook.Status === 'TBR') {
      updatedBook.Status = 'Currently Reading';
    }
    if (payload.Rating !== undefined && payload.Rating !== '') {
      updatedBook.Rating = Number(payload.Rating);
    }
    if (payload.Review_Notes && payload.Review_Notes.trim()) {
      updatedBook.Review_Notes = payload.Review_Notes.trim();
    }

    const logEntry = {
      Log_ID: genId('lg'),
      Date: payload.Date,
      Book_ID: book.Book_ID,
      Book_Title: book.Title,
      Format: book.Format,
      Input_Type: payload.Input_Type,
      Log_Mode: payload.Log_Mode,
      Input_Value: payload.Input_Value,
      Delta_Units: Math.round(payload.Delta_Units),
      Percent_After: pct,
      Session_Note: (payload.Session_Note || '').trim(),
      Timestamp: new Date().toISOString(),
    };

    state.books[idx] = updatedBook;
    state.logs.unshift(logEntry);
    saveDemoData();
    renderAll();
    return { ok: true, book: updatedBook, log: logEntry };
  }
}

async function deleteLogEntry(logId) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      await apiCall('deleteLog', { Log_ID: logId });
      state.logs = state.logs.filter((l) => l.Log_ID !== logId);
      renderAll();
    } finally {
      setBusy(false);
    }
  } else {
    state.logs = state.logs.filter((l) => l.Log_ID !== logId);
    saveDemoData();
    renderAll();
  }
}

async function saveSettingsValues(patch) {
  if (state.mode === 'live') {
    setBusy(true);
    try {
      const res = await apiCall('updateSettings', patch);
      state.settings = Object.assign({}, state.settings, res.settings || patch);
      renderAll();
    } finally {
      setBusy(false);
    }
  } else {
    state.settings = Object.assign({}, state.settings, patch);
    saveDemoData();
    renderAll();
  }
}

const MINUTES_PER_PAGE = 2; // Simple pace estimate for Physical/Ebook (1 page ≈ 2 mins)

function estimateLogMinutes(log) {
  const delta = Math.max(0, Number(log.Delta_Units) || 0);
  if (log.Format === 'Audiobook') return Math.round(delta);
  return Math.round(delta * MINUTES_PER_PAGE);
}

/* ---------- Analytics & Metrics ---------- */
function computeMetrics() {
  const year = String(new Date().getFullYear());
  const yearlyGoal = Math.max(1, Number(state.settings.Yearly_Book_Goal) || 24);
  const dailyMinutesGoal = Math.max(1, Number(state.settings.Daily_Minutes_Goal) || 40);

  const completedBooks = state.books.filter((b) => b.Status === 'Completed');
  const completedThisYear = completedBooks.filter((b) => {
    const fd = String(b.Finish_Date || '');
    return !fd || fd.startsWith(year);
  });

  const currentlyReading = state.books.filter((b) => b.Status === 'Currently Reading');
  const tbrCount = state.books.filter((b) => b.Status === 'TBR').length;

  // Total pages & audio mins from current units
  let totalPages = 0;
  let totalAudioMins = 0;
  state.books.forEach((b) => {
    if (b.Format === 'Audiobook') totalAudioMins += Number(b.Current_Units) || 0;
    else totalPages += Number(b.Current_Units) || 0;
  });

  // Active reading dates & minutes per day
  const dayCounts = {};
  const dayMinutes = {};
  state.logs.forEach((l) => {
    const d = String(l.Date || '').slice(0, 10);
    if (!d) return;
    dayCounts[d] = (dayCounts[d] || 0) + 1;
    dayMinutes[d] = (dayMinutes[d] || 0) + estimateLogMinutes(l);
  });

  const todayMinutes = dayMinutes[todayISO()] || 0;

  // Current daily streak
  let streak = 0;
  let cursor = todayISO();
  if (!dayCounts[cursor]) {
    cursor = offsetDateISO(-1);
  }
  while (dayCounts[cursor]) {
    streak += 1;
    cursor = offsetDateISO(-1, cursor);
  }

  return {
    yearlyGoal,
    dailyMinutesGoal,
    todayMinutes,
    dayMinutes,
    completedCount: completedThisYear.length,
    totalCompleted: completedBooks.length,
    currentlyReading,
    tbrCount,
    totalPages: Math.round(totalPages),
    totalAudioHours: (totalAudioMins / 60).toFixed(1),
    dayCounts,
    streak,
    activeDays: Object.keys(dayCounts).length,
  };
}

/* ---------- Cover Image Helper ---------- */
function coverHtml(book, sizeClass = 'book-cover-card') {
  if (book.Cover_URL) {
    return `<img src="${escapeHtml(book.Cover_URL)}" alt="${escapeHtml(book.Title)} cover" class="book-cover ${sizeClass}" loading="lazy">`;
  }
  return `<div class="book-cover book-cover-placeholder ${sizeClass}"><span>${escapeHtml(book.Title)}</span></div>`;
}

function renderStars(rating) {
  const r = Number(rating) || 0;
  if (!r) return '';
  return `<span class="stars-inline" aria-label="${r} out of 5 stars">${'★'.repeat(r)}${'☆'.repeat(5 - r)}</span>`;
}

/* ---------- View Navigation ---------- */
function switchView(viewName) {
  state.view = viewName;
  document.querySelectorAll('.view').forEach((sec) => {
    sec.hidden = sec.id !== `view-${viewName}`;
  });
  document.querySelectorAll('[data-view]').forEach((btn) => {
    if (btn.classList.contains('nav-item') || btn.classList.contains('mobile-nav-btn')) {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    }
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderAll();
}

/* ---------- Rendering Functions ---------- */
function renderAll() {
  renderConnectionBadge();
  renderDashboard();
  renderLibrary();
  renderTimeline();
  renderSettingsInputs();
}

function renderConnectionBadge() {
  const badge = document.getElementById('conn-badge-desktop');
  const text = document.getElementById('conn-badge-text');
  const isLive = state.mode === 'live';
  badge.classList.toggle('is-live', isLive);
  text.textContent = isLive ? 'Sheets Live' : 'Demo Mode';
  document.getElementById('sidebar-summary').textContent = `${state.books.length} books · ${new Date().getFullYear()}`;
}

function renderDashboard() {
  const m = computeMetrics();
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: '2-digit' }).toUpperCase();
  document.getElementById('today-date-label').textContent = `${todayLabel} · CHAPTER 01`;

  // Streak pills
  document.getElementById('desktop-streak-text').textContent = m.streak > 0 ? `${m.streak}d Streak Active` : '0d Streak';
  document.getElementById('mobile-streak-val').textContent = `${m.streak}d`;
  document.getElementById('stat-streak-big').textContent = `${m.streak}d`;
  document.getElementById('stat-streak-sub').textContent = m.dayCounts[todayISO()] ? 'Logged today ✓' : 'Log today to extend';

  // 7-day streak dots
  const streakStrip = document.getElementById('streak-strip');
  streakStrip.innerHTML = '';
  for (let i = 6; i >= 0; i--) {
    const iso = offsetDateISO(-i);
    const letter = new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'narrow' });
    const done = !!m.dayCounts[iso];
    const dot = document.createElement('span');
    dot.className = 'streak-dot' + (i === 0 ? ' today' : done ? ' done' : '');
    dot.title = `${iso}: ${done ? m.dayCounts[iso] + ' log(s)' : 'No log'}`;
    dot.textContent = letter;
    streakStrip.appendChild(dot);
  }

  // Daily Minutes Goal
  const dailyPct = Math.min(100, Math.round((m.todayMinutes / m.dailyMinutesGoal) * 100));
  const minsLeft = Math.max(0, m.dailyMinutesGoal - m.todayMinutes);
  document.getElementById('daily-goal-target-label').textContent = `${m.dailyMinutesGoal}m target`;
  document.getElementById('stat-daily-mins-big').textContent = `${m.todayMinutes}m`;
  document.getElementById('stat-daily-mins-sub').textContent = minsLeft > 0
    ? `${minsLeft} min left today`
    : 'Daily goal hit ✓';
  document.getElementById('daily-goal-progress-bar').style.width = `${dailyPct}%`;

  // Yearly Goal
  const goalPct = Math.min(100, Math.round((m.completedCount / m.yearlyGoal) * 100));
  document.getElementById('goal-target-label').textContent = `${m.yearlyGoal} target`;
  document.getElementById('stat-goal-big').textContent = String(m.completedCount);
  document.getElementById('stat-goal-sub').textContent = `${m.completedCount} of ${m.yearlyGoal} books finished`;
  document.getElementById('goal-progress-bar').style.width = `${goalPct}%`;

  // Weekly Rhythm chart
  const rhythm = document.getElementById('weekly-rhythm-chart');
  rhythm.innerHTML = '';
  let weekSessions = 0;
  const maxWeek = Math.max(1, ...Array.from({ length: 7 }, (_, idx) => m.dayCounts[offsetDateISO(-(6 - idx))] || 0));
  for (let i = 6; i >= 0; i--) {
    const iso = offsetDateISO(-i);
    const count = m.dayCounts[iso] || 0;
    weekSessions += count;
    const hPct = count === 0 ? 10 : Math.max(22, Math.round((count / maxWeek) * 100));
    const letter = new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'narrow' });
    const cls = i === 0 ? 'today' : count >= 2 ? 'high' : count === 1 ? 'mid' : '';
    const col = document.createElement('div');
    col.className = 'rhythm-bar-col';
    col.innerHTML = `<div class="rhythm-bar ${cls}" style="height:${hPct}%;" title="${iso}: ${count} entry(s)"></div><span class="type-label" style="${i === 0 ? 'color:var(--primary);' : ''}">${letter}</span>`;
    rhythm.appendChild(col);
  }
  document.getElementById('weekly-sessions-label').textContent = `${weekSessions} session${weekSessions === 1 ? '' : 's'}`;

  // 12-week heatmap (84 days)
  const heatmap = document.getElementById('activity-heatmap');
  heatmap.innerHTML = '';
  const totalDays = 84;
  for (let w = 11; w >= 0; w--) {
    const col = document.createElement('div');
    col.className = 'heatmap-col';
    for (let d = 6; d >= 0; d--) {
      const daysAgo = w * 7 + d;
      if (daysAgo >= totalDays) continue;
      const iso = offsetDateISO(-daysAgo);
      const count = m.dayCounts[iso] || 0;
      const lvl = count === 0 ? '' : count === 1 ? 'l2' : count === 2 ? 'l3' : 'l4';
      const cell = document.createElement('div');
      cell.className = `heat-cell ${lvl}`;
      cell.title = `${iso}: ${count} log(s)`;
      col.appendChild(cell);
    }
    heatmap.appendChild(col);
  }
  document.getElementById('heatmap-days-label').textContent = `${m.activeDays} active day${m.activeDays === 1 ? '' : 's'}`;

  // Quick stats
  document.getElementById('qs-completed').textContent = String(m.completedCount);
  document.getElementById('qs-goal-pct').textContent = `${goalPct}% of yearly goal`;
  document.getElementById('qs-pages').textContent = m.totalPages.toLocaleString();
  document.getElementById('qs-audio').textContent = `${m.totalAudioHours}h`;
  document.getElementById('qs-active').textContent = String(m.currentlyReading.length);
  document.getElementById('qs-tbr').textContent = `${m.tbrCount} in TBR queue`;

  // Featured active edition
  const featCol = document.getElementById('featured-book-col');
  const featured = m.currentlyReading[0];
  if (!featured) {
    featCol.innerHTML = `
      <div class="fold-head">
        <span class="type-label">01 · Active Edition</span>
        <span class="type-label">No active read</span>
      </div>
      <div class="empty-state" style="flex:1;justify-content:center;border:none;background:var(--surface-tint);">
        <h3 class="type-headline-md" style="color:var(--primary);">Pick your next book</h3>
        <p class="type-body type-muted">Add a title via Open Library or manual entry to start tracking daily progress.</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-add">+ Add Book</button>
      </div>
    `;
  } else {
    featCol.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="fold-head">
          <span class="type-label">01 · Active Edition</span>
          <span class="chip-format">${escapeHtml(featured.Format)}</span>
        </div>
        <div class="featured-cover-stage book-card-clickable" data-detail-id="${escapeHtml(featured.Book_ID)}">
          ${coverHtml(featured, 'book-cover-featured')}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
            <h2 class="type-headline-md book-card-clickable" data-detail-id="${escapeHtml(featured.Book_ID)}" style="color:var(--on-surface);">${escapeHtml(featured.Title)}</h2>
            <span class="type-label type-label-primary tabular-nums">${featured.Progress_Percent}%</span>
          </div>
          <p class="type-body type-muted tabular-nums">${escapeHtml(featured.Author)} · ${escapeHtml(formatProgressLine(featured))}</p>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${featured.Progress_Percent}%;"></div>
        </div>
      </div>
      <div class="featured-actions">
        <button type="button" class="btn btn-primary" data-log-id="${escapeHtml(featured.Book_ID)}">
          <span class="material-symbols-outlined">edit_note</span>
          + Log Today
        </button>
        <button type="button" class="btn btn-secondary" data-detail-id="${escapeHtml(featured.Book_ID)}">
          Details
        </button>
      </div>
    `;
  }

  // Currently Reading Shelf
  document.getElementById('cr-count-label').textContent = `${m.currentlyReading.length} active book${m.currentlyReading.length === 1 ? '' : 's'}`;
  const grid = document.getElementById('currently-reading-grid');
  if (m.currentlyReading.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><p class="type-body type-muted">No books currently in progress. Start one from your Library or click Add Book.</p></div>`;
  } else {
    grid.innerHTML = m.currentlyReading.map((b) => renderBookCardHtml(b, true)).join('');
  }
}

function renderBookCardHtml(book, showQuickLog = false) {
  const statusChip = book.Status !== 'Currently Reading'
    ? `<span class="chip-format">${escapeHtml(book.Status)}</span>`
    : `<span class="chip-format">${escapeHtml(book.Format)}</span>`;
  return `
    <article class="book-card">
      <div class="book-card-clickable" data-detail-id="${escapeHtml(book.Book_ID)}">
        ${coverHtml(book, 'book-cover-card')}
      </div>
      <div class="book-card-body">
        <div class="book-card-top">
          ${statusChip}
          <span class="type-label type-label-primary tabular-nums">${book.Progress_Percent}%</span>
        </div>
        <h3 class="type-title-lg book-card-title book-card-clickable" data-detail-id="${escapeHtml(book.Book_ID)}">${escapeHtml(book.Title)}</h3>
        <p class="type-body type-muted tabular-nums" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${escapeHtml(book.Author)} · ${escapeHtml(formatProgressLine(book))}
        </p>
        <div class="progress-track slim">
          <div class="progress-fill" style="width:${book.Progress_Percent}%;"></div>
        </div>
        <div class="book-card-actions">
          <span>${book.Rating ? renderStars(book.Rating) : `<span class="type-label">${escapeHtml(book.Format)}</span>`}</span>
          ${showQuickLog || book.Status === 'Currently Reading' || book.Status === 'TBR'
            ? `<button type="button" class="btn btn-secondary btn-sm" data-log-id="${escapeHtml(book.Book_ID)}">+ Log Today</button>`
            : `<button type="button" class="btn btn-ghost btn-sm" data-detail-id="${escapeHtml(book.Book_ID)}">History</button>`
          }
        </div>
      </div>
    </article>
  `;
}

function renderLibrary() {
  const q = state.librarySearch.trim().toLowerCase();
  const filtered = state.books.filter((b) => {
    if (state.libraryStatus !== 'All' && b.Status !== state.libraryStatus) return false;
    if (state.libraryFormat !== 'All' && b.Format !== state.libraryFormat) return false;
    if (q && !b.Title.toLowerCase().includes(q) && !b.Author.toLowerCase().includes(q)) return false;
    return true;
  });

  document.getElementById('library-count-label').textContent = `${filtered.length} book${filtered.length === 1 ? '' : 's'} shown`;
  const grid = document.getElementById('library-grid');
  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1;">
        <h3 class="type-headline-md" style="color:var(--primary);">No books match this filter</h3>
        <p class="type-body type-muted">Try clearing your filters or add a new book to your shelf.</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-add">+ Add Book</button>
      </div>
    `;
  } else {
    grid.innerHTML = filtered.map((b) => renderBookCardHtml(b, false)).join('');
  }
}

function renderTimeline() {
  const q = state.timelineSearch.trim().toLowerCase();
  const sorted = [...state.logs]
    .filter((l) => {
      if (!q) return true;
      return (l.Book_Title || '').toLowerCase().includes(q)
        || (l.Session_Note || '').toLowerCase().includes(q)
        || (l.Date || '').includes(q);
    })
    .sort((a, b) => (b.Date || '').localeCompare(a.Date || '') || (b.Timestamp || '').localeCompare(a.Timestamp || ''));

  document.getElementById('timeline-count-label').textContent = `${sorted.length} entr${sorted.length === 1 ? 'y' : 'ies'} logged`;
  const container = document.getElementById('timeline-container');
  if (sorted.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3 class="type-headline-md" style="color:var(--primary);">Your diary is quiet</h3>
        <p class="type-body type-muted">Log a reading session to start building your historical reading timeline.</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-log">+ Log Progress</button>
      </div>
    `;
    return;
  }

  // Group by Date
  const groups = new Map();
  sorted.forEach((l) => {
    const key = l.Date || 'Unknown';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(l);
  });

  const booksById = new Map(state.books.map((b) => [b.Book_ID, b]));
  let html = '';
  groups.forEach((entries, dateIso) => {
    const totalDayMins = entries.reduce((sum, l) => sum + estimateLogMinutes(l), 0);
    html += `
      <div class="timeline-day">
        <div class="timeline-date-head">
          <span class="type-label type-label-primary">${escapeHtml(formatFullDate(dateIso))}</span>
          <span class="type-label tabular-nums">${entries.length} session${entries.length === 1 ? '' : 's'} · ${totalDayMins}m read</span>
        </div>
        ${entries.map((l) => {
          const book = booksById.get(l.Book_ID);
          const cover = book ? coverHtml(book, 'book-cover-thumb') : `<div class="book-cover book-cover-placeholder book-cover-thumb" style="font-size:10px;">${escapeHtml((l.Book_Title || 'B').slice(0, 1))}</div>`;
          return `
            <div class="timeline-entry">
              <div class="${book ? 'book-card-clickable' : ''}" ${book ? `data-detail-id="${escapeHtml(book.Book_ID)}"` : ''}>
                ${cover}
              </div>
              <div class="timeline-entry-body">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <strong class="${book ? 'book-card-clickable' : ''}" ${book ? `data-detail-id="${escapeHtml(book.Book_ID)}"` : ''}>${escapeHtml(l.Book_Title)}</strong>
                    <span class="chip-format">${escapeHtml(l.Format)}</span>
                    <span class="chip-format" style="background:var(--accent);color:var(--on-accent);border-color:transparent;">${escapeHtml(formatDelta(l.Delta_Units, l.Format))}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="type-label tabular-nums">${l.Percent_After}% after</span>
                    <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px;" data-delete-log="${escapeHtml(l.Log_ID)}" title="Delete log entry" aria-label="Delete log entry">
                      <span class="material-symbols-outlined" style="font-size:16px;">delete</span>
                    </button>
                  </div>
                </div>
                <span class="type-label">${escapeHtml(l.Log_Mode)} · Logged via ${escapeHtml(l.Input_Type)}</span>
                ${l.Session_Note ? `<p class="timeline-entry-note">"${escapeHtml(l.Session_Note)}"</p>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  });
  container.innerHTML = html;
}

function renderSettingsInputs() {
  document.getElementById('set-script-url').value = state.scriptUrl;
  document.getElementById('set-pin').value = state.pin;
  document.getElementById('set-yearly-goal').value = state.settings.Yearly_Book_Goal || '24';
  document.getElementById('set-daily-goal').value = state.settings.Daily_Minutes_Goal || '40';
}

/* ---------- Modal 1: Log Progress ---------- */
function openLogModal(preferredBookId = '') {
  if (state.books.length === 0) {
    toast('Add a book first before logging progress.');
    openAddBookModal();
    return;
  }

  const cr = state.books.filter((b) => b.Status === 'Currently Reading');
  const fallback = cr[0] || state.books[0];
  state.logModal.bookId = preferredBookId && state.books.some((b) => b.Book_ID === preferredBookId)
    ? preferredBookId
    : fallback.Book_ID;
  state.logModal.logMode = 'Session';
  state.logModal.unit = 'Primary';
  state.logModal.completionRating = 0;

  document.getElementById('log-date').value = todayISO();
  document.getElementById('log-note').value = '';
  document.getElementById('log-review-input').value = '';

  populateLogBookSelectors();
  syncLogModalControls();
  document.getElementById('log-dialog').showModal();
}

function populateLogBookSelectors() {
  const select = document.getElementById('log-book-select');
  select.innerHTML = state.books.map((b) =>
    `<option value="${escapeHtml(b.Book_ID)}" ${b.Book_ID === state.logModal.bookId ? 'selected' : ''}>${escapeHtml(b.Title)} (${escapeHtml(b.Format)})</option>`
  ).join('');

  const strip = document.getElementById('log-picker-strip');
  const topBooks = [...state.books]
    .sort((a, b) => (a.Status === 'Currently Reading' ? -1 : 1) - (b.Status === 'Currently Reading' ? -1 : 1))
    .slice(0, 3);
  strip.innerHTML = topBooks.map((b) => `
    <button type="button" class="picker-card ${b.Book_ID === state.logModal.bookId ? 'active' : ''}" data-pick-book="${escapeHtml(b.Book_ID)}">
      ${coverHtml(b, 'book-cover-thumb')}
      <div class="picker-card-text">
        <span class="picker-card-title">${escapeHtml(b.Title)}</span>
        <span class="type-label tabular-nums">${b.Progress_Percent}%</span>
      </div>
    </button>
  `).join('');
}

function getSelectedLogBook() {
  return state.books.find((b) => b.Book_ID === state.logModal.bookId) || state.books[0];
}

function syncLogModalControls() {
  const book = getSelectedLogBook();
  if (!book) return;
  const isAudio = book.Format === 'Audiobook';
  const isPercent = state.logModal.unit === 'Percentage';
  const isSession = state.logModal.logMode === 'Session';

  document.getElementById('log-mode-session').classList.toggle('active', isSession);
  document.getElementById('log-mode-position').classList.toggle('active', !isSession);

  const primaryBtn = document.getElementById('log-unit-primary');
  primaryBtn.textContent = isAudio ? 'Hr & Min' : 'Pages';
  primaryBtn.classList.toggle('active', !isPercent);
  document.getElementById('log-unit-percent').classList.toggle('active', isPercent);

  const showAudio = isAudio && !isPercent;
  document.getElementById('log-audio-input-wrap').hidden = !showAudio;
  document.getElementById('log-single-input-wrap').hidden = showAudio;

  if (showAudio) {
    if (isSession) {
      document.getElementById('log-audio-hours').value = 0;
      document.getElementById('log-audio-mins').value = 30;
    } else {
      document.getElementById('log-audio-hours').value = Math.floor(book.Current_Units / 60);
      document.getElementById('log-audio-mins').value = Math.round(book.Current_Units % 60);
    }
  } else {
    const label = document.getElementById('log-single-label');
    const input = document.getElementById('log-single-input');
    if (isPercent) {
      label.textContent = isSession ? 'Percentage added today (%)' : 'Current percentage (%)';
      input.max = '100';
      input.value = isSession ? 10 : book.Progress_Percent;
    } else {
      label.textContent = isSession ? 'Read today (pages)' : 'Current page (bookmark)';
      input.max = String(book.Total_Units || 5000);
      input.value = isSession ? 25 : book.Current_Units;
    }
  }

  // Quick increment chips (+ Finish Book button always available in both modes)
  const chips = document.getElementById('log-quick-chips');
  if (isSession) {
    const vals = isPercent ? [5, 10, 15, 25] : isAudio ? [15, 30, 45, 60] : [10, 20, 30, 50];
    chips.innerHTML = vals.map((v) =>
      `<button type="button" class="chip" data-quick-add="${v}">+${v}${isPercent ? '%' : isAudio ? 'm' : 'p'}</button>`
    ).join('') + `<button type="button" class="chip chip-accent" data-quick-finish="1">Mark 100% Finished</button>`;
  } else {
    chips.innerHTML = `<button type="button" class="chip chip-accent" data-quick-finish="1">Mark 100% Finished</button>`;
  }

  updateLogPreview();
}

function computeLogCalculation() {
  const book = getSelectedLogBook();
  const total = Math.max(0, Number(book.Total_Units) || 0);
  const prev = Math.max(0, Number(book.Current_Units) || 0);
  const isAudio = book.Format === 'Audiobook';
  const isPercent = state.logModal.unit === 'Percentage';
  const isSession = state.logModal.logMode === 'Session';

  let inputValue = 0;
  let units = 0;
  let inputType = 'Pages';

  if (isPercent) {
    inputType = 'Percentage';
    inputValue = Math.max(0, Number(document.getElementById('log-single-input').value) || 0);
    units = total > 0 ? Math.round((inputValue / 100) * total) : 0;
  } else if (isAudio) {
    inputType = 'Minutes';
    const h = Math.max(0, Number(document.getElementById('log-audio-hours').value) || 0);
    const m = Math.max(0, Number(document.getElementById('log-audio-mins').value) || 0);
    inputValue = h * 60 + m;
    units = inputValue;
  } else {
    inputType = 'Pages';
    inputValue = Math.max(0, Number(document.getElementById('log-single-input').value) || 0);
    units = inputValue;
  }

  let nextUnits = prev;
  let delta = 0;
  if (isSession) {
    delta = Math.round(units);
    nextUnits = Math.min(total || Infinity, prev + delta);
  } else {
    nextUnits = Math.min(total || Infinity, Math.round(units));
    delta = nextUnits - prev;
  }

  const pctAfter = total > 0 ? Math.min(100, Math.round((nextUnits / total) * 100)) : 0;
  return { book, inputType, inputValue, prev, nextUnits, delta, pctAfter };
}

function updateLogPreview() {
  const calc = computeLogCalculation();
  const { book, prev, nextUnits, delta, pctAfter } = calc;
  const deltaLabel = delta < 0
    ? `moved back ${formatUnits(Math.abs(delta), book.Format).replace(/^p\.\s*/, '')}${book.Format === 'Audiobook' ? '' : ' pages'}`
    : formatDelta(delta, book.Format);
  document.getElementById('log-preview-text').textContent =
    `${book.Title}: ${formatUnits(prev, book.Format)} → ${formatUnits(nextUnits, book.Format)} (${deltaLabel}, ${pctAfter}%)`;

  const compBox = document.getElementById('log-completion-box');
  compBox.hidden = pctAfter < 100;
  if (!compBox.hidden) {
    renderStarPicker('log-rating-picker', state.logModal.completionRating, (val) => {
      state.logModal.completionRating = val;
    });
  }
}

function renderStarPicker(containerId, currentRating, onChange) {
  const el = document.getElementById(containerId);
  el.innerHTML = [1, 2, 3, 4, 5].map((n) =>
    `<button type="button" class="star-btn ${n <= currentRating ? 'active' : ''}" data-star="${n}" aria-label="${n} star${n === 1 ? '' : 's'}">★</button>`
  ).join('');
  el.querySelectorAll('.star-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.star);
      onChange(val);
      renderStarPicker(containerId, val, onChange);
    });
  });
}

/* ---------- Modal 2: Add / Edit Book + Open Library Search ---------- */
function openAddBookModal(editBook = null) {
  const isEdit = !!editBook;
  document.getElementById('add-dialog-title').textContent = isEdit ? 'Edit Book' : 'Add a Book';
  document.getElementById('book-edit-id').value = isEdit ? editBook.Book_ID : '';
  document.getElementById('ol-search-section').hidden = isEdit;
  document.getElementById('ol-results').hidden = true;
  document.getElementById('ol-status').hidden = true;
  document.getElementById('ol-search-input').value = '';

  document.getElementById('book-title').value = isEdit ? editBook.Title : '';
  document.getElementById('book-author').value = isEdit ? editBook.Author : '';
  document.getElementById('book-format').value = isEdit ? editBook.Format : 'Physical';
  document.getElementById('book-status').value = isEdit ? editBook.Status : 'Currently Reading';
  document.getElementById('book-start-date').value = isEdit ? (editBook.Start_Date || '') : todayISO();
  document.getElementById('book-cover-url').value = isEdit ? (editBook.Cover_URL || '') : '';
  document.getElementById('book-notes').value = isEdit ? (editBook.Review_Notes || '') : '';

  if (isEdit && editBook.Format === 'Audiobook') {
    document.getElementById('book-total-hours').value = Math.floor(editBook.Total_Units / 60);
    document.getElementById('book-total-mins').value = Math.round(editBook.Total_Units % 60);
    document.getElementById('book-start-hours').value = Math.floor(editBook.Current_Units / 60);
    document.getElementById('book-start-mins').value = Math.round(editBook.Current_Units % 60);
    document.getElementById('book-current-units').value = 0;
  } else if (isEdit && editBook.Format === 'Ebook') {
    state.addBookEbookUnit = 'percent';
    document.getElementById('book-total-pages').value = editBook.Total_Units;
    document.getElementById('book-current-units').value = editBook.Progress_Percent || 0;
  } else {
    state.addBookEbookUnit = 'percent';
    document.getElementById('book-total-pages').value = isEdit ? editBook.Total_Units : 300;
    document.getElementById('book-current-units').value = isEdit ? editBook.Current_Units : 0;
    document.getElementById('book-start-hours').value = 0;
    document.getElementById('book-start-mins').value = 0;
  }

  syncAddBookFormatFields();
  document.getElementById('add-dialog').showModal();
}

function syncAddBookFormatFields() {
  const format = document.getElementById('book-format').value;
  const isAudio = format === 'Audiobook';
  const isEbook = format === 'Ebook';

  document.getElementById('book-total-pages-wrap').hidden = isAudio;
  document.getElementById('book-total-audio-wrap').hidden = !isAudio;
  document.getElementById('book-current-single-wrap').hidden = isAudio;
  document.getElementById('book-current-audio-wrap').hidden = !isAudio;
  document.getElementById('book-ebook-start-toggle').hidden = !isEbook;

  const curInput = document.getElementById('book-current-units');
  const curLabel = document.getElementById('book-current-label');

  if (isEbook) {
    const usePct = state.addBookEbookUnit === 'percent';
    document.getElementById('book-ebook-unit-percent').classList.toggle('active', usePct);
    document.getElementById('book-ebook-unit-pages').classList.toggle('active', !usePct);
    curLabel.textContent = usePct ? 'Starting %' : 'Starting Page';
    if (usePct) {
      curInput.max = '100';
      if (Number(curInput.value) > 100) curInput.value = 0;
    } else {
      curInput.removeAttribute('max');
    }
  } else if (!isAudio) {
    curLabel.textContent = 'Starting Page';
    curInput.removeAttribute('max');
  }
}

async function searchOpenLibrary() {
  const query = document.getElementById('ol-search-input').value.trim();
  const statusEl = document.getElementById('ol-status');
  const resultsEl = document.getElementById('ol-results');
  const btn = document.getElementById('ol-search-btn');

  if (!query) {
    toast('Enter a title, author, or ISBN to search.');
    return;
  }

  setButtonLoading(btn, true, 'Searching…');
  statusEl.hidden = false;
  statusEl.textContent = 'Searching Open Library…';
  resultsEl.hidden = true;

  try {
    const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=8&fields=key,title,author_name,cover_i,number_of_pages_median,edition_key`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const docs = data.docs || [];
    state.olResults = docs;

    if (docs.length === 0) {
      statusEl.textContent = 'No matches found. You can enter the book manually below.';
      return;
    }

    statusEl.textContent = `${docs.length} results — click one to auto-fill (all fields stay editable).`;
    resultsEl.hidden = false;
    resultsEl.innerHTML = docs.map((d, idx) => {
      const title = d.title || 'Untitled';
      const author = Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ') : 'Unknown Author';
      const pages = d.number_of_pages_median ? `${d.number_of_pages_median}p` : '';
      const cover = d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '';
      return `
        <button type="button" class="ol-item" data-ol-idx="${idx}">
          ${cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy">` : `<div style="width:36px;height:52px;background:var(--surface-container);border-radius:2px;flex-shrink:0;"></div>`}
          <div class="ol-meta">
            <span class="ol-title">${escapeHtml(title)}</span>
            <span class="type-label" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(author)} ${pages ? '· ' + pages : ''}</span>
          </div>
        </button>
      `;
    }).join('');
  } catch (err) {
    statusEl.textContent = 'Open Library search unavailable (' + err.message + '). Enter details manually below.';
  } finally {
    setButtonLoading(btn, false);
  }
}

/* ---------- Modal 3: Book Detail & History ---------- */
function openDetailModal(bookId) {
  const book = state.books.find((b) => b.Book_ID === bookId);
  if (!book) return;
  state.detailBookId = bookId;

  document.getElementById('detail-format-label').textContent = `${book.Format} · ${book.Status}`;
  document.getElementById('detail-dialog-title').textContent = book.Title;

  const bookLogs = state.logs
    .filter((l) => l.Book_ID === bookId)
    .sort((a, b) => (b.Date || '').localeCompare(a.Date || '') || (b.Timestamp || '').localeCompare(a.Timestamp || ''));

  const body = document.getElementById('detail-body');
  body.innerHTML = `
    <div class="detail-top">
      ${coverHtml(book, 'book-cover-featured')}
      <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;width:100%;">
        <div>
          <p class="type-title-lg">${escapeHtml(book.Title)}</p>
          <p class="type-body type-muted">${escapeHtml(book.Author)}</p>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${book.Progress_Percent}%;"></div>
        </div>
        <p class="type-label type-label-primary tabular-nums">${escapeHtml(formatProgressLine(book))} · ${book.Progress_Percent}%</p>
        <div class="field-row">
          <div class="field">
            <label for="detail-status-select" class="type-label">Status</label>
            <select id="detail-status-select" class="select">
              <option value="Currently Reading" ${book.Status === 'Currently Reading' ? 'selected' : ''}>Currently Reading</option>
              <option value="Completed" ${book.Status === 'Completed' ? 'selected' : ''}>Completed</option>
              <option value="TBR" ${book.Status === 'TBR' ? 'selected' : ''}>TBR</option>
              <option value="DNF" ${book.Status === 'DNF' ? 'selected' : ''}>DNF</option>
            </select>
          </div>
          <div class="field">
            <span class="type-label">Rating</span>
            <div id="detail-rating-picker" class="star-picker"></div>
          </div>
        </div>
        <div class="field-row">
          <span class="type-label tabular-nums">Started: ${escapeHtml(book.Start_Date || '—')}</span>
          <span class="type-label tabular-nums">Finished: ${escapeHtml(book.Finish_Date || '—')}</span>
        </div>
        ${book.Status === 'Completed' ? `<button type="button" class="btn btn-secondary btn-sm" id="detail-reread-btn" style="align-self:flex-start;">↻ Re-read from 0%</button>` : ''}
      </div>
    </div>

    <div class="field">
      <label for="detail-notes" class="type-label">Review &amp; Notes</label>
      <textarea id="detail-notes" class="textarea" placeholder="Your reflections on this book…">${escapeHtml(book.Review_Notes || '')}</textarea>
      <button type="button" class="btn btn-secondary btn-sm" id="detail-save-meta-btn" style="align-self:flex-start;margin-top:4px;">Save Notes &amp; Status</button>
    </div>

    <div style="display:flex;flex-direction:column;gap:8px;">
      <span class="type-label">Reading History (${bookLogs.length} entr${bookLogs.length === 1 ? 'y' : 'ies'})</span>
      <div class="detail-history">
        ${bookLogs.length === 0
          ? `<p class="type-body type-muted">No progress logs recorded for this book yet.</p>`
          : bookLogs.map((l) => `
            <div class="detail-log-row">
              <div style="display:flex;flex-direction:column;gap:2px;">
                <span class="tabular-nums"><strong>${escapeHtml(formatShortDate(l.Date))}</strong> · ${escapeHtml(formatDelta(l.Delta_Units, l.Format))} → ${l.Percent_After}%</span>
                ${l.Session_Note ? `<span class="type-muted" style="font-style:italic;">"${escapeHtml(l.Session_Note)}"</span>` : ''}
              </div>
              <span class="type-label">${escapeHtml(l.Log_Mode)}</span>
            </div>
          `).join('')}
      </div>
    </div>
  `;

  let pendingRating = Number(book.Rating) || 0;
  renderStarPicker('detail-rating-picker', pendingRating, (val) => {
    pendingRating = val;
  });

  document.getElementById('detail-save-meta-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const newStatus = document.getElementById('detail-status-select').value;
    const newNotes = document.getElementById('detail-notes').value;
    const patch = {
      Book_ID: book.Book_ID,
      Status: newStatus,
      Rating: pendingRating || '',
      Review_Notes: newNotes,
    };
    if (newStatus === 'Completed' && !book.Finish_Date) patch.Finish_Date = todayISO();
    setButtonLoading(btn, true, 'Saving…');
    try {
      await updateBook(patch);
      toast('Book updated.');
      openDetailModal(book.Book_ID);
    } catch (err) {
      toast(err.message, true);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  const rereadBtn = document.getElementById('detail-reread-btn');
  if (rereadBtn) {
    rereadBtn.addEventListener('click', async () => {
      setButtonLoading(rereadBtn, true, 'Resetting…');
      try {
        await updateBook({
          Book_ID: book.Book_ID,
          Status: 'Currently Reading',
          Current_Units: 0,
          Progress_Percent: 0,
          Start_Date: todayISO(),
          Finish_Date: '',
        });
        toast(`Started re-reading "${book.Title}".`);
        openDetailModal(book.Book_ID);
      } catch (err) {
        toast(err.message, true);
      } finally {
        setButtonLoading(rereadBtn, false);
      }
    });
  }

  document.getElementById('detail-dialog').showModal();
}

/* ---------- Event Listeners ---------- */
function bindEvents() {
  // Navigation
  document.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-view]');
    if (navBtn) {
      switchView(navBtn.dataset.view);
      return;
    }

    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      if (actionBtn.dataset.action === 'open-log') openLogModal();
      if (actionBtn.dataset.action === 'open-add') openAddBookModal();
      return;
    }

    const closeBtn = e.target.closest('[data-close]');
    if (closeBtn) {
      document.getElementById(closeBtn.dataset.close).close();
      return;
    }

    const logBtn = e.target.closest('[data-log-id]');
    if (logBtn) {
      openLogModal(logBtn.dataset.logId);
      return;
    }

    const detailBtn = e.target.closest('[data-detail-id]');
    if (detailBtn) {
      openDetailModal(detailBtn.dataset.detailId);
      return;
    }

    const pickBookBtn = e.target.closest('[data-pick-book]');
    if (pickBookBtn) {
      state.logModal.bookId = pickBookBtn.dataset.pickBook;
      populateLogBookSelectors();
      syncLogModalControls();
      return;
    }

    const quickAdd = e.target.closest('[data-quick-add]');
    if (quickAdd) {
      const val = Number(quickAdd.dataset.quickAdd);
      const book = getSelectedLogBook();
      if (book.Format === 'Audiobook' && state.logModal.unit !== 'Percentage') {
        const curH = Number(document.getElementById('log-audio-hours').value) || 0;
        const curM = Number(document.getElementById('log-audio-mins').value) || 0;
        const totalM = curH * 60 + curM + val;
        document.getElementById('log-audio-hours').value = Math.floor(totalM / 60);
        document.getElementById('log-audio-mins').value = totalM % 60;
      } else {
        const input = document.getElementById('log-single-input');
        input.value = (Number(input.value) || 0) + val;
      }
      updateLogPreview();
      return;
    }

    const quickFinish = e.target.closest('[data-quick-finish]');
    if (quickFinish) {
      const book = getSelectedLogBook();
      const total = Math.max(0, Number(book.Total_Units) || 0);
      const prev = Math.max(0, Number(book.Current_Units) || 0);
      const isSession = state.logModal.logMode === 'Session';

      if (state.logModal.unit === 'Percentage') {
        document.getElementById('log-single-input').value = isSession
          ? Math.max(0, 100 - (Number(book.Progress_Percent) || 0))
          : 100;
      } else if (book.Format === 'Audiobook') {
        const target = isSession ? Math.max(0, total - prev) : total;
        document.getElementById('log-audio-hours').value = Math.floor(target / 60);
        document.getElementById('log-audio-mins').value = Math.round(target % 60);
      } else {
        document.getElementById('log-single-input').value = isSession
          ? Math.max(0, total - prev)
          : total;
      }
      updateLogPreview();
      return;
    }

    const olBtn = e.target.closest('[data-ol-idx]');
    if (olBtn) {
      const d = state.olResults[Number(olBtn.dataset.olIdx)];
      if (d) {
        const statusEl = document.getElementById('ol-status');
        document.getElementById('book-title').value = d.title || '';
        document.getElementById('book-author').value = Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ') : '';
        document.getElementById('book-cover-url').value = d.cover_i
          ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`
          : '';
        document.getElementById('ol-results').hidden = true;

        let pageCount = d.number_of_pages_median || null;
        if (!pageCount && Array.isArray(d.edition_key) && d.edition_key.length > 0) {
          statusEl.textContent = 'Auto-filled! Fetching page count from Open Library…';
          const keysToTry = d.edition_key.slice(0, 3);
          for (const edKey of keysToTry) {
            try {
              const edRes = await fetch(`https://openlibrary.org/books/${encodeURIComponent(edKey)}.json`);
              if (edRes.ok) {
                const edData = await edRes.json();
                if (edData && Number(edData.number_of_pages) > 0) {
                  pageCount = Number(edData.number_of_pages);
                  break;
                }
              }
            } catch (_) {
              // ignore individual edition lookup failures
            }
          }
        }

        if (pageCount) {
          document.getElementById('book-total-pages').value = pageCount;
          statusEl.textContent = `Auto-filled (${pageCount} pages)! Adjust any field below before saving.`;
        } else {
          document.getElementById('book-total-pages').value = '';
          statusEl.textContent = 'Auto-filled! Page count not found on Open Library — please enter it below.';
        }
      }
      return;
    }

    const delLogBtn = e.target.closest('[data-delete-log]');
    if (delLogBtn) {
      if (confirm('Delete this reading log entry?')) {
        deleteLogEntry(delLogBtn.dataset.deleteLog)
          .then(() => toast('Log entry deleted.'))
          .catch((err) => toast(err.message, true));
      }
    }
  });

  // Backdrop click close for <dialog>
  document.querySelectorAll('dialog.app-dialog').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  // Library filters
  document.getElementById('status-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-status]');
    if (!btn) return;
    state.libraryStatus = btn.dataset.status;
    document.querySelectorAll('#status-filters .chip').forEach((c) => c.classList.toggle('active', c === btn));
    renderLibrary();
  });

  document.getElementById('format-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-format]');
    if (!btn) return;
    state.libraryFormat = btn.dataset.format;
    document.querySelectorAll('#format-filters .chip').forEach((c) => c.classList.toggle('active', c === btn));
    renderLibrary();
  });

  document.getElementById('library-search').addEventListener('input', (e) => {
    state.librarySearch = e.target.value;
    renderLibrary();
  });

  document.getElementById('timeline-search').addEventListener('input', (e) => {
    state.timelineSearch = e.target.value;
    renderTimeline();
  });

  // Log Modal controls
  document.getElementById('log-book-select').addEventListener('change', (e) => {
    state.logModal.bookId = e.target.value;
    populateLogBookSelectors();
    syncLogModalControls();
  });

  document.getElementById('log-date-prev').addEventListener('click', () => {
    const el = document.getElementById('log-date');
    el.value = offsetDateISO(-1, el.value || todayISO());
  });
  document.getElementById('log-date-next').addEventListener('click', () => {
    const el = document.getElementById('log-date');
    el.value = offsetDateISO(1, el.value || todayISO());
  });

  document.getElementById('log-mode-session').addEventListener('click', () => {
    state.logModal.logMode = 'Session';
    syncLogModalControls();
  });
  document.getElementById('log-mode-position').addEventListener('click', () => {
    state.logModal.logMode = 'Position';
    syncLogModalControls();
  });
  document.getElementById('log-unit-primary').addEventListener('click', () => {
    state.logModal.unit = 'Primary';
    syncLogModalControls();
  });
  document.getElementById('log-unit-percent').addEventListener('click', () => {
    state.logModal.unit = 'Percentage';
    syncLogModalControls();
  });

  ['log-single-input', 'log-audio-hours', 'log-audio-mins'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateLogPreview);
  });

  document.getElementById('log-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('log-save-btn');
    const calc = computeLogCalculation();
    const dateVal = document.getElementById('log-date').value || todayISO();

    setButtonLoading(btn, true, 'Saving…');
    try {
      await recordProgress({
        Book_ID: calc.book.Book_ID,
        Date: dateVal,
        Input_Type: calc.inputType,
        Log_Mode: state.logModal.logMode,
        Input_Value: calc.inputValue,
        New_Current_Units: calc.nextUnits,
        Delta_Units: calc.delta,
        Session_Note: document.getElementById('log-note').value,
        Rating: calc.pctAfter >= 100 && state.logModal.completionRating ? state.logModal.completionRating : '',
        Review_Notes: calc.pctAfter >= 100 ? document.getElementById('log-review-input').value : '',
      });
      document.getElementById('log-dialog').close();
      toast(calc.pctAfter >= 100 ? `Finished "${calc.book.Title}"!` : `Logged ${formatDelta(calc.delta, calc.book.Format)} for ${calc.book.Title}.`);
    } catch (err) {
      toast('Could not save log: ' + err.message, true);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Add / Edit Book Modal
  document.getElementById('book-format').addEventListener('change', syncAddBookFormatFields);
  document.getElementById('book-ebook-unit-percent').addEventListener('click', () => {
    state.addBookEbookUnit = 'percent';
    syncAddBookFormatFields();
  });
  document.getElementById('book-ebook-unit-pages').addEventListener('click', () => {
    state.addBookEbookUnit = 'pages';
    syncAddBookFormatFields();
  });
  document.getElementById('ol-search-btn').addEventListener('click', searchOpenLibrary);
  document.getElementById('ol-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchOpenLibrary();
    }
  });

  document.getElementById('add-book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('add-book-save-btn');
    const editId = document.getElementById('book-edit-id').value;
    const format = document.getElementById('book-format').value;
    const totalUnits = Math.max(1, format === 'Audiobook'
      ? (Number(document.getElementById('book-total-hours').value) || 0) * 60 + (Number(document.getElementById('book-total-mins').value) || 0)
      : (Number(document.getElementById('book-total-pages').value) || 0));

    let currentUnits = 0;
    if (format === 'Audiobook') {
      currentUnits = (Number(document.getElementById('book-start-hours').value) || 0) * 60
        + (Number(document.getElementById('book-start-mins').value) || 0);
    } else if (format === 'Ebook' && state.addBookEbookUnit === 'percent') {
      const pct = Math.max(0, Math.min(100, Number(document.getElementById('book-current-units').value) || 0));
      currentUnits = Math.round((pct / 100) * totalUnits);
    } else {
      currentUnits = Number(document.getElementById('book-current-units').value) || 0;
    }

    const payload = {
      Title: document.getElementById('book-title').value,
      Author: document.getElementById('book-author').value,
      Format: format,
      Status: document.getElementById('book-status').value,
      Total_Units: totalUnits,
      Current_Units: Math.max(0, Math.min(totalUnits, currentUnits)),
      Start_Date: document.getElementById('book-start-date').value,
      Cover_URL: document.getElementById('book-cover-url').value,
      Review_Notes: document.getElementById('book-notes').value,
    };

    setButtonLoading(btn, true, 'Saving…');
    try {
      if (editId) {
        payload.Book_ID = editId;
        await updateBook(payload);
        toast(`Updated "${payload.Title}".`);
      } else {
        await createBook(payload);
        toast(`Added "${payload.Title}" to your library.`);
      }
      document.getElementById('add-dialog').close();
    } catch (err) {
      toast('Could not save book: ' + err.message, true);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Detail Modal Footer Actions
  document.getElementById('detail-delete-btn').addEventListener('click', async () => {
    const book = state.books.find((b) => b.Book_ID === state.detailBookId);
    if (!book) return;
    if (!confirm(`Delete "${book.Title}" and its reading logs?`)) return;
    try {
      await deleteBook(book.Book_ID);
      document.getElementById('detail-dialog').close();
      toast(`Deleted "${book.Title}".`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById('detail-edit-btn').addEventListener('click', () => {
    const book = state.books.find((b) => b.Book_ID === state.detailBookId);
    if (!book) return;
    document.getElementById('detail-dialog').close();
    openAddBookModal(book);
  });

  document.getElementById('detail-log-btn').addEventListener('click', () => {
    const id = state.detailBookId;
    document.getElementById('detail-dialog').close();
    openLogModal(id);
  });

  // PIN Unlock Form
  document.getElementById('pin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = document.getElementById('pin-input').value.trim();
    const errEl = document.getElementById('pin-error');
    const btn = document.getElementById('pin-submit-btn');
    errEl.hidden = true;
    setButtonLoading(btn, true, 'Verifying…');
    try {
      await apiCall('verifyPin', {}, state.scriptUrl, pin);
      state.pin = pin;
      state.mode = 'live';
      localStorage.setItem(STORAGE_KEYS.PIN, pin);
      document.getElementById('pin-overlay').hidden = true;
      await syncFromServer();
      toast('Unlocked & synced with Google Sheets.');
    } catch (err) {
      errEl.hidden = false;
      errEl.textContent = err.message || 'Invalid PIN.';
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('pin-demo-btn').addEventListener('click', () => {
    state.mode = 'demo';
    document.getElementById('pin-overlay').hidden = true;
    loadDemoData();
    renderAll();
    toast('Using local Demo Mode.');
  });

  // Settings Forms
  document.getElementById('settings-connection-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('set-script-url').value.trim();
    const pin = document.getElementById('set-pin').value.trim();
    const btn = document.getElementById('save-conn-btn');

    localStorage.setItem(STORAGE_KEYS.SCRIPT_URL, url);
    state.scriptUrl = url;

    if (!url) {
      state.mode = 'demo';
      loadDemoData();
      renderAll();
      toast('Switched to Demo Mode (localStorage).');
      return;
    }

    if (!pin) {
      toast('Please enter your SECRET_PIN from Code.gs.', true);
      return;
    }

    setButtonLoading(btn, true, 'Connecting…');
    try {
      await apiCall('verifyPin', {}, url, pin);
      state.pin = pin;
      state.mode = 'live';
      localStorage.setItem(STORAGE_KEYS.PIN, pin);
      await syncFromServer();
      toast('Connected & synced with Google Sheets!');
    } catch (err) {
      toast('Connection failed: ' + err.message, true);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('refresh-sync-btn').addEventListener('click', () => {
    if (state.mode !== 'live') {
      toast('Configure an Apps Script URL to sync with Google Sheets.');
      return;
    }
    syncFromServer().then(() => toast('Synced from Google Sheets.')).catch(() => {});
  });

  document.getElementById('clear-pin-btn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.PIN);
    state.pin = '';
    if (state.scriptUrl) {
      document.getElementById('pin-overlay').hidden = false;
    } else {
      toast('Saved PIN cleared.');
    }
  });

  document.getElementById('settings-goals-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-goals-btn');
    setButtonLoading(btn, true, 'Saving…');
    try {
      await saveSettingsValues({
        Yearly_Book_Goal: String(Math.max(1, Number(document.getElementById('set-yearly-goal').value) || 24)),
        Daily_Minutes_Goal: String(Math.max(5, Number(document.getElementById('set-daily-goal').value) || 40)),
      });
      toast('Reading goals updated.');
    } catch (err) {
      toast(err.message, true);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ books: state.books, logs: state.logs, settings: state.settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `soumith-reading-log-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    if (!confirm('Reset Demo Mode data back to the starter books and logs?')) return;
    localStorage.removeItem(STORAGE_KEYS.DEMO_DATA);
    if (state.mode === 'demo') {
      loadDemoData();
      renderAll();
      toast('Demo data reset.');
    } else {
      toast('Demo cache cleared.');
    }
  });
}

/* ---------- Boot ---------- */
async function init() {
  bindEvents();

  const savedUrl = localStorage.getItem(STORAGE_KEYS.SCRIPT_URL);
  state.scriptUrl = (savedUrl !== null ? savedUrl : CONFIG.APPS_SCRIPT_URL).trim();
  state.pin = (localStorage.getItem(STORAGE_KEYS.PIN) || '').trim();

  if (!state.scriptUrl) {
    state.mode = 'demo';
    loadDemoData();
    renderAll();
    return;
  }

  if (!state.pin) {
    loadDemoData();
    renderAll();
    document.getElementById('pin-overlay').hidden = false;
    return;
  }

  state.mode = 'live';
  renderAll();
  try {
    await syncFromServer();
  } catch (err) {
    // If PIN was changed or invalid, prompt again
    if (String(err.message).toLowerCase().includes('pin')) {
      localStorage.removeItem(STORAGE_KEYS.PIN);
      state.pin = '';
      document.getElementById('pin-overlay').hidden = false;
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
