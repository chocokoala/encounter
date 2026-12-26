const VERSION = 10;
/* Encounter: screens and navigation. */
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (d) => { const p = d.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; };
const fmtMY = (d) => { const p = d.split('-'); return MON[+p[1] - 1] + ' ' + p[0]; };
const rel = (d) => { const n = daysAgo(d); return n < 1 ? 'today' : n < 2 ? 'yesterday' : n < 60 ? 'last ' + fmt(d).replace(/, \d+$/, '') : 'last ' + fmtMY(d); };
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const COLORS = ['#A2463E', '#2E4A62', '#6B7A3A', '#8C5A3C', '#3F3A5A', '#2E5E4E', '#7A4A63'];
const color = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return COLORS[h % COLORS.length]; };
const shortTitle = (t) => t.split(':')[0].split(' (')[0].trim();

function coverUrl(b) { return b.cover_url || (b.isbn13 ? 'https://covers.openlibrary.org/b/isbn/' + b.isbn13 + '-M.jpg?default=false' : ''); }
/* A colored block with the initial; the real cover sits on top and is removed if it fails to load. */
function cover(b, w, h, fs) {
  const u = coverUrl(b);
  return '<div class="cover" style="width:' + w + 'px;height:' + h + 'px;background:' + color(b.title) + ';font-size:' + fs + 'px"><span>' + esc(b.title.charAt(0)) + '</span>' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</div>';
}

const S = { stack: ['home'], tab: 'want', all: false, bookId: null, bookFrom: 'home', sheet: null, ol: [], olState: '', toast: null, importMsg: null };
const KIND = { home: 'home', search: 'search', book: 'book', profile: 'book', detail: 'book' };
const cur = () => S.stack[S.stack.length - 1];

function layers() {
  ['home', 'search', 'book', 'profile', 'detail'].forEach((n) => {
    const i = S.stack.indexOf(n);
    let st = 'off';
    if (i >= 0) st = i === S.stack.length - 1 ? 'on' : (KIND[S.stack[i + 1]] === 'book' ? 'under' : 'behind');
    $('#' + n).className = 'layer l-' + KIND[n] + ' ' + st;
  });
}
function push(n) { if (cur() !== n) { S.stack.push(n); layers(); } }
function back() { if (S.stack.length > 1) { S.stack.pop(); layers(); } }
function resetScroll(id) { setTimeout(() => { const el = $('#' + id); if (el) el.scrollTop = 0; }, 0); }
function openBook(id, from) { S.bookId = id; S.bookFrom = from; renderBook(); push('book'); resetScroll('book'); }

/* ---------- home ---------- */
function renderHome() {
  const idx = Store.index(), all = Store.books();
  const rows = all.filter((b) => b.status === S.tab).map((b) => ({ b, encs: idx[b.id] || [] })).sort((x, y) => {
    if (S.tab === 'read') return (y.b.finished_on || '0').localeCompare(x.b.finished_on || '0');
    const d = Store.pull(y.encs) - Store.pull(x.encs);
    return d || ((y.encs[y.encs.length - 1] || { date: '' }).date.localeCompare((x.encs[x.encs.length - 1] || { date: '' }).date));
  });
  const shown = S.all ? rows : rows.slice(0, 25);
  const nWant = all.filter((b) => b.status === 'want').length, nRead = all.filter((b) => b.status === 'read').length;
  let list;
  if (!all.length) {
    list = '<div class="empty"><div class="serif" style="font-size:20px;color:var(--ink)">Nothing here yet</div><div>Search for a book to bookmark it, or bring in your Goodreads list.</div><button class="outline" style="padding:0 18px" data-a="profile">Go to Profile</button></div>';
  } else if (!rows.length) {
    list = '<div class="empty">Nothing here yet.</div>';
  } else {
    list = '<div class="list">' + shown.map(({ b, encs }) => {
      const noted = encs.filter((e) => e.note), last = encs.length ? encs[encs.length - 1].date : b.added_on;
      const when = b.status === 'read' ? (b.finished_on ? 'finished ' + fmtMY(b.finished_on) : 'no finish date') : rel(last);
      return '<button class="row" data-a="openBook" data-id="' + esc(b.id) + '">' + cover(b, 48, 70, 20) +
        '<div class="rt"><b>' + esc(shortTitle(b.title)) + '</b><div class="sub">' + esc(b.author) + ' · ' + esc(when) + '</div>' +
        '<div class="snip' + (noted.length ? '' : ' none') + '">' + (noted.length ? '“' + esc(noted[noted.length - 1].note) + '”' : 'No note yet') + '</div></div>' +
        '<span class="count' + (encs.length > 1 ? ' multi' : '') + '">' + encs.length + '×</span></button>';
    }).join('') + '</div>' + (!S.all && rows.length > 25 ? '<button class="outline" data-a="showAll">Show all ' + rows.length + '</button>' : '');
  }
  $('#home').innerHTML = '<div class="hrow"><h1>Encounter</h1><button class="icon" data-a="profile" aria-label="Profile and sync"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c1-4 4-6 8-6s7 2 8 6"></path></svg></button></div>' +
    '<button class="searchbtn" data-a="search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg><span>Search a title or author</span></button>' +
    '<div class="tabs"><button data-a="tab" data-t="want" class="' + (S.tab === 'want' ? 'on' : '') + '">Want to read · ' + nWant + '</button><button data-a="tab" data-t="read" class="' + (S.tab === 'read' ? 'on' : '') + '">Read · ' + nRead + '</button></div>' +
    (rows.length ? '<div class="sub">' + (S.tab === 'read' ? 'Most recently finished first' : 'Most encountered and most recent first') + '</div>' : '') + list;
}

/* ---------- search ---------- */
let seq = 0, timer = 0;
const norm = (t) => shortTitle(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function onQuery() {
  const q = $('#q').value.trim();
  clearTimeout(timer); seq++;
  if (q.length < 2) { S.ol = []; S.olState = ''; renderResults(); return; }
  S.olState = 'loading'; renderResults();
  timer = setTimeout(() => searchOL(q, seq), 350);
}
async function searchOL(q, my) {
  const F = '&fields=key,title,author_name,first_publish_year,cover_i,isbn,number_of_pages_median,readinglog_count';
  const map = (d, i) => ({ title: d.title, author: (d.author_name || [])[0] || '', year: d.first_publish_year || '', work_id: (d.key || '').replace('/works/', ''), cover_url: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : '', isbn13: (d.isbn || []).find((x) => x.length === 13) || '', pages: d.number_of_pages_median || '', pop: d.readinglog_count || 0, rank: i });
  const get = (u) => fetch(u).then((r) => r.json()).then((j) => (j.docs || []).map(map)).catch(() => null);
  try {
    const digits = q.replace(/[\s-]/g, '');
    const isbn = /^\d{10}(\d{3})?$/.test(digits);
    // General search plus a title-only search: Open Library often puts the exact title first in the second one.
    const [a, t] = await Promise.all([
      get('https://openlibrary.org/search.json?limit=40' + F + '&q=' + encodeURIComponent(isbn ? 'isbn:' + digits : q)),
      isbn ? Promise.resolve([]) : get('https://openlibrary.org/search.json?limit=20' + F + '&title=' + encodeURIComponent(q)),
    ]);
    if (my !== seq) return;
    if (a === null && t === null) throw 0;
    const seen = {}, all = [];
    [...(t || []), ...(a || [])].forEach((o) => { const k = o.work_id || o.title; if (seen[k]) { seen[k].rank = Math.min(seen[k].rank, o.rank); } else { seen[k] = o; all.push(o); } });
    // Blend word-match order with how many readers logged the book (popularity stand-in); exact title and cover get a boost.
    const qn = norm(q);
    S.ol = all.map((o) => ({ o, sc: Math.log(1 + o.pop) - o.rank * 0.12 + (norm(o.title) === qn ? 3 : 0) + (o.cover_url ? 0.5 : 0) })).sort((x, y) => y.sc - x.sc).map((x) => x.o).slice(0, 30);
    S.olState = 'ok';
  } catch (e) { if (my !== seq) return; S.ol = []; S.olState = 'error'; }
  renderResults();
}
function renderResults() {
  const q = $('#q').value.trim().toLowerCase();
  if (!q) { $('#results').innerHTML = '<div class="hint">Search every book, or a book already on your list.</div>'; return; }
  const idx = Store.index();
  const mine = Store.books().filter((b) => (b.title + ' ' + b.author).toLowerCase().includes(q)).slice(0, 6);
  const have = new Set(Store.books().map((b) => norm(b.title))), haveW = new Set(Store.books().map((b) => b.work_id).filter(Boolean));
  const theirs = S.ol.map((o, i) => ({ o, i })).filter(({ o }) => !have.has(norm(o.title)) && !haveW.has(o.work_id));
  const html = mine.map((b) => '<div class="res"><button class="row" data-a="openBook" data-id="' + esc(b.id) + '" data-from="search">' + cover(b, 48, 70, 20) + '<div class="rt"><b>' + esc(shortTitle(b.title)) + '</b><div class="sub">' + esc(b.author) + '</div><span class="badge">On your list · encountered ' + (idx[b.id] || []).length + '×</span></div></button><button class="act" data-a="again" data-id="' + esc(b.id) + '">+ Encounter</button></div>').join('') +
    theirs.map(({ o, i }) => '<div class="res"><button class="row" data-a="detail" data-i="' + i + '">' + cover(o, 48, 70, 20) + '<div class="rt"><b>' + esc(o.title) + '</b><div class="sub">' + esc(o.author) + (o.year ? ' · ' + o.year : '') + '</div></div></button><button class="act" data-a="bookmark" data-i="' + i + '">Bookmark</button></div>').join('');
  const status = S.olState === 'loading' ? '<div class="hint">Searching Open Library…</div>' : S.olState === 'error' ? '<div class="hint">Couldn’t reach Open Library. Showing your list only.</div>' : (!html ? '<div class="hint">No matches.</div>' : '');
  $('#results').innerHTML = html + status + (S.olState === 'loading' ? '' : '<button class="link" style="align-self:flex-start;margin-top:8px" data-a="manual">Can’t find it? Add it yourself</button>');
}

/* ---------- book details (Open Library, fetched when opened) ---------- */
const infoCache = {};
const OL = 'https://openlibrary.org';
const getJ = async (u) => { const r = await fetch(u); if (!r.ok) throw 0; return r.json(); };
function cleanDesc(d) {
  let t = typeof d === 'string' ? d : (d && d.value) || '';
  t = t.split(/\r?\n-{3,}/)[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_]{1,2}/g, '').trim();
  return t;
}
async function loadInfo(b) {
  const k = b.work_id || b.isbn13 || (b.title + b.author);
  if (infoCache[k]) return infoCache[k];
  const info = { year: b.year || '', pages: b.pages || '', desc: '' };
  try {
    let work = b.work_id;
    if (!work && b.isbn13) {
      try { const e = await getJ(OL + '/isbn/' + b.isbn13 + '.json'); info.pages = info.pages || e.number_of_pages || ''; info.year = info.year || (String(e.publish_date || '').match(/\d{4}/) || [''])[0]; work = ((e.works || [])[0] || {}).key; work = work && work.replace('/works/', ''); } catch (e) {}
    }
    if (!work) {
      const j = await getJ(OL + '/search.json?limit=1&fields=key,first_publish_year,number_of_pages_median&title=' + encodeURIComponent(b.title) + (b.author ? '&author=' + encodeURIComponent(b.author) : ''));
      const d = (j.docs || [])[0]; if (d) { work = d.key.replace('/works/', ''); info.year = info.year || d.first_publish_year || ''; info.pages = info.pages || d.number_of_pages_median || ''; }
    }
    if (work) { const w = await getJ(OL + '/works/' + work + '.json'); info.desc = cleanDesc(w.description); if (!info.year) info.year = (String(w.first_publish_date || '').match(/\d{4}/) || [''])[0]; }
  } catch (e) {}
  infoCache[k] = info; return info;
}
function infoHtml(i, loading) {
  const facts = [i.year ? 'First published ' + esc(i.year) : '', i.pages ? esc(i.pages) + ' pages' : ''].filter(Boolean).join(' · ');
  return (facts ? '<div class="sub" style="font-size:13px">' + facts + '</div>' : '') +
    (i.desc ? '<p class="desc" id="desc">' + esc(i.desc) + '</p>' + (i.desc.length > 280 ? '<button class="link" style="align-self:flex-start" data-a="moreDesc">More</button>' : '') : (loading ? '<div class="sub">Loading details…</div>' : '<div class="sub">No description available.</div>'));
}
function fillInfo(box, b) {
  const cached = infoCache[b.work_id || b.isbn13 || (b.title + b.author)];
  box.innerHTML = infoHtml(cached || { year: b.year || '', pages: b.pages || '' }, !cached);
  if (!cached) loadInfo(b).then((i) => { if (box.isConnected) box.innerHTML = infoHtml(i, false); });
}
function renderDetail() {
  const o = S.detail, mine = Store.books().find((b) => (o.work_id && b.work_id === o.work_id) || norm(b.title) === norm(o.title));
  $('#detail').innerHTML = '<button class="link" data-a="back" style="align-self:flex-start">← Search</button>' +
    '<div class="bhead">' + cover(o, 84, 124, 30) + '<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><h2 class="book-title">' + esc(o.title) + '</h2><div class="sub" style="font-size:13px">' + esc(o.author) + '</div></div></div>' +
    '<div id="dinfo" style="display:flex;flex-direction:column;gap:8px"></div>' +
    (mine ? '<button class="primary" data-a="openBook" data-id="' + esc(mine.id) + '" data-from="search">On your list · open</button>' : '<button class="primary" data-a="bookmark" data-i="' + S.detailI + '">Bookmark</button>');
  fillInfo($('#dinfo'), o);
}

/* ---------- book page ---------- */
function renderBook() {
  const b = Store.book(S.bookId);
  if (!b) { $('#book').innerHTML = '<button class="link" data-a="back" style="align-self:flex-start">← Back</button>'; return; }
  const encs = Store.index()[b.id] || [], first = encs.length ? encs[0].date : b.added_on;
  const total = Math.max(daysAgo(first), 1);
  let span;
  if (encs.length < 2) span = 'encounter, ' + fmt(first);
  else { const m = Math.round(daysAgo(first) / 30.4), y = Math.floor(m / 12), r = m % 12; span = 'encounters, over ' + (y ? y + (y > 1 ? ' years ' : ' year ') : '') + (r ? r + (r > 1 ? ' months' : ' month') : (y ? '' : 'less than a month')); }
  const dots = encs.map((e) => { const p = 100 - daysAgo(e.date) / total * 100; return '<i style="left:calc(' + p.toFixed(1) + '% - ' + (p * 0.12).toFixed(1) + 'px)"></i>'; }).join('');
  $('#book').innerHTML = '<button class="link" data-a="back" style="align-self:flex-start">' + (S.bookFrom === 'search' ? '← Search' : '← All books') + '</button>' +
    '<div class="bhead">' + cover(b, 84, 124, 30) + '<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><h2 class="book-title">' + esc(shortTitle(b.title)) + '</h2><div class="sub" style="font-size:13px">' + esc(b.author) + '</div>' +
    (b.status === 'read'
      ? '<span class="chip" style="display:flex;align-items:center;cursor:default">✓ Read</span><label class="fin">Finished <input type="date" id="fin" value="' + esc(b.finished_on) + '"></label>'
      : '<span class="chip" style="display:flex;align-items:center;cursor:default">Want to read</span><button class="chip" style="align-self:flex-start;height:38px;padding:0 16px;border-color:#2E5E4E;color:#2E5E4E;font-size:13px" data-a="markRead">✓ Mark as read</button>') + '</div></div>' +
    '<div class="card"><div style="display:flex;align-items:baseline;gap:8px"><span class="big">' + encs.length + '×</span><span style="font-size:13px;color:#4A453E">' + span + '</span></div>' +
    (encs.length > 1 ? '<div class="strip"><div class="ln"></div>' + dots + '<small style="left:0">' + fmtMY(first) + '</small><small style="right:0">Today</small></div>' : '') + '</div>' +
    '<button class="primary" data-a="again" data-id="' + esc(b.id) + '">+ I came across it again</button>' +
    '<div style="display:flex;flex-direction:column;gap:10px"><h3>Encounters</h3>' + encs.slice().reverse().map((e, k) => {
      const n = encs.length - k;
      return '<div class="enc"><div class="top"><span><strong>' + ord(n) + '</strong> · ' + fmt(e.date) + (e.source === 'goodreads' ? ' · from Goodreads' : '') + '</span><button data-a="editEnc" data-id="' + esc(e.id) + '">' + (e.note ? 'Edit' : 'Add a note') + '</button></div>' +
        (e.note ? '<p>' + esc(e.note) + '</p>' : '<p class="none">No note yet.</p>') + '</div>';
    }).join('') + '</div>' +
    (b.status === 'read' ? '<button class="link" style="align-self:center" data-a="markUnread">Mark as unread</button>' : '') +
    '<div id="binfo" style="display:flex;flex-direction:column;gap:6px"></div>' +
    '<button class="danger" data-a="remove">Remove from list</button>';
  fillInfo($('#binfo'), b);
}

/* ---------- sheet (bookmark, encounter, note) ---------- */
function openSheet(cfg) {
  S.sheet = cfg;
  let book, title, author, kicker, cta, note = '', date = today(), extra = '';
  if (cfg.mode === 'new') { title = cfg.ol.title; author = cfg.ol.author; kicker = cfg.ol.manual ? 'Add a book' : 'Bookmark'; cta = 'Save'; extra = '<div class="seg" id="newstatus"><button data-a="newStatus" data-s="want" class="on">Want to read</button><button data-a="newStatus" data-s="read">Read</button></div><label class="drow" id="finrow" style="display:none">Finished on <input type="date" id="sfin" value="' + today() + '"></label>'; cfg.status = 'want'; }
  else if (cfg.mode === 'again') {
    book = Store.book(cfg.bookId); const encs = Store.index()[book.id] || [], lastN = encs.filter((e) => e.note).pop();
    title = shortTitle(book.title); author = book.author; kicker = 'Encountered again · ' + ord(encs.length + 1) + ' time'; cta = 'Save encounter';
    if (lastN) extra = '<div class="last">Last time (' + fmt(lastN.date) + '): <em>' + esc(lastN.note) + '</em></div>';
  } else {
    const e = Store.encounter(cfg.encId); book = Store.book(e.book_id);
    title = shortTitle(book.title); author = book.author; kicker = e.note ? 'Edit note' : 'Add a note'; cta = 'Save note'; note = e.note; date = e.date;
  }
  $('#sheet').innerHTML = '<div style="align-self:center;width:40px;height:4px;border-radius:99px;background:#D9D2C5"></div>' +
    '<div><div class="kick">' + esc(kicker) + '</div>' + (cfg.ol && cfg.ol.manual ? '<input class="field" id="mtitle" placeholder="Title" value="' + esc(title) + '" style="margin:6px 0"><input class="field" id="mauthor" placeholder="Author" value="' + esc(author) + '">' : '<div class="stitle">' + esc(title) + '</div><div class="sub" style="font-size:13px">' + esc(author) + '</div>') + '</div>' + extra +
    '<label class="drow">Encountered on <input type="date" id="sdate" value="' + esc(date) + '"></label>' +
    '<label class="lab">Where did you encounter this book, or who introduced it to you? Why are you interested?<textarea id="snote" rows="4"></textarea></label>' +
    '<button class="primary" data-a="saveSheet">' + esc(cta) + '</button>';
  $('#snote').value = note;
  $('#sheet').classList.add('on'); document.querySelector('.scrim').classList.add('on');
  setTimeout(() => { try { $('#snote').focus(); } catch (e) {} }, 330);
}
function closeSheet() { $('#app').scrollTop = 0; $('#sheet').classList.remove('on'); document.querySelector('.scrim').classList.remove('on'); try { document.activeElement.blur(); } catch (e) {} }
function saveSheet() {
  const c = S.sheet, date = $('#sdate').value || today(), note = $('#snote').value.trim();
  if (c.mode !== 'new') closeSheet();
  if (c.mode === 'new') {
    const o = c.ol; if (o.manual) { o.title = ($('#mtitle').value || '').trim(); o.author = ($('#mauthor').value || '').trim(); if (!o.title) { toast('Add a title first'); return; } }
    closeSheet();
    const b = Store.addBook({ title: o.title, author: o.author, isbn13: o.isbn13, work_id: o.work_id, cover_url: o.cover_url, status: c.status, finished_on: c.status === 'read' ? ($('#sfin').value || today()) : '' }, date, note);
    S.stack = ['home']; layers(); S.bookId = b.id; S.bookFrom = 'home'; renderAll(); push('book'); resetScroll('book'); toast('Bookmarked');
  } else if (c.mode === 'again') {
    Store.addEncounter(c.bookId, date, note);
    S.bookId = c.bookId; if (cur() === 'search') S.bookFrom = 'search';
    renderAll(); push('book'); resetScroll('book'); toast('Encounter saved');
  } else { Store.updateEncounter(c.encId, { date, note }); renderAll(); toast('Note saved'); }
}

/* ---------- profile ---------- */
function renderProfile() {
  const s = Store.data.settings, st = Store.syncState, n = Store.pendingCount();
  const when = s.lastSync ? new Date(s.lastSync).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const status = !Store.connected() ? 'Not connected. Your books are saved on this device only.' :
    st === 'syncing' ? 'Syncing…' : st === 'error' ? 'Couldn’t reach your sheet (' + Store.syncError + '). Changes are kept here and will send next time.' :
    st === 'synced' ? 'Saved to your sheet' + (when ? ' · ' + when : '') + (n ? ' · ' + n + ' waiting' : '') : 'Connected. Waiting to sync.';
  $('#profile').innerHTML = '<button class="link" data-a="back" style="align-self:flex-start">← Back</button><h1>Profile</h1>' +
    '<div class="card"><h3>Google Sheet</h3><div class="msg' + (st === 'error' ? ' bad' : '') + '">' + esc(status) + '</div>' +
    (Store.connected() ? '<div style="display:flex;gap:10px"><button class="outline" style="flex:1" data-a="syncNow">Sync now</button>' + (s.sheetUrl ? '<a class="outline" style="flex:1;display:flex;align-items:center;justify-content:center;text-decoration:none" href="' + esc(s.sheetUrl) + '" target="_blank" rel="noopener">Open sheet</a>' : '') + '</div><button class="link" data-a="reload">Reload everything from the sheet</button><button class="link" data-a="disconnect">Disconnect</button>' :
      '<input class="field" id="surl" placeholder="Web app URL (ends in /exec)" autocapitalize="off" autocomplete="off"><input class="field" id="skey" type="password" placeholder="Secret key" autocomplete="off"><button class="primary" data-a="connect">Connect</button><div class="hint">Setup steps are in SETUP.md. The key is saved only on this device. On an iPhone, connect from the Home Screen icon too, since it keeps its own storage.</div>') + '</div>' +
      '<div class="hint" style="text-align:center">Version ' + VERSION + '</div>' +
    '<div class="card"><h3>Goodreads</h3><div class="hint">Choose the CSV from Goodreads (My Books › Import and export › Export Library). Books already here are skipped, so it is safe to do twice.</div>' +
    '<label class="filebtn">Import a Goodreads export<input type="file" id="gr" accept=".csv,text/csv"></label>' +
    (S.importMsg ? '<div class="msg' + (S.importMsg.bad ? ' bad' : '') + '">' + esc(S.importMsg.text) + '</div>' : '') + '</div>' +
    '<div class="hint" style="text-align:center">' + Store.books().length + ' books · saved on this device' + (Store.connected() ? ' and in your sheet' : '') + '</div>';
}

/* ---------- toast ---------- */
let tt = 0;
function toast(text, undo) {
  clearTimeout(tt); S.toast = undo || null;
  $('#toast').innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button data-a="undo">Undo</button>' : '');
  $('#toast').classList.add('on');
  tt = setTimeout(() => $('#toast').classList.remove('on'), 5000);
}

function renderAll() { renderHome(); renderBook(); renderProfile(); renderResults(); }

/* ---------- events ---------- */
const actions = {
  back, profile() { renderProfile(); push('profile'); }, search() { $('#q').value = ''; S.ol = []; S.olState = ''; renderResults(); push('search'); setTimeout(() => { try { $('#q').focus(); } catch (e) {} }, 340); },
  tab(d) { S.tab = d.t; S.all = false; renderHome(); }, showAll() { S.all = true; renderHome(); },
  openBook(d) { openBook(d.id, d.from || 'home'); },
  markRead() { const id = S.bookId; Store.setStatus(id, 'read'); renderAll(); toast('Marked as read', () => { Store.setStatus(id, 'want'); renderAll(); }); },
  markUnread() { if (!confirm('Move this book back to Want to read? Its finished date will be cleared.')) return; Store.setStatus(S.bookId, 'want'); renderAll(); toast('Moved to Want to read'); },
  toggleStatus() { const b = Store.book(S.bookId); Store.setStatus(b.id, b.status === 'read' ? 'want' : 'read'); renderAll(); toast(b.status === 'read' ? 'Moved to Read' : 'Moved to Want to read'); },
  again(d) { openSheet({ mode: 'again', bookId: d.id }); },
  editEnc(d) { openSheet({ mode: 'edit', encId: d.id }); },
  detail(d) { S.detail = S.ol[+d.i]; S.detailI = +d.i; renderDetail(); push('detail'); resetScroll('detail'); },
  moreDesc(d, t) { const el = $('#desc'); el.classList.toggle('open'); t.textContent = el.classList.contains('open') ? 'Less' : 'More'; },
  manual() { openSheet({ mode: 'new', ol: { title: $('#q').value.trim(), author: '', year: '', work_id: '', cover_url: '', isbn13: '', manual: true } }); },
  bookmark(d) { openSheet({ mode: 'new', ol: S.ol[+d.i] }); },
  newStatus(d, el) { S.sheet.status = d.s; $('#finrow').style.display = d.s === 'read' ? '' : 'none'; el.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === el)); },
  closeSheet, saveSheet,
  remove() { const b = Store.book(S.bookId); Store.removeBook(b.id); back(); renderAll(); toast('Removed ' + shortTitle(b.title), () => { Store.restoreBook(b.id); renderAll(); }); },
  undo() { const fn = S.toast; S.toast = null; $('#toast').classList.remove('on'); if (fn) fn(); },
  connect() { const u = $('#surl').value.trim(), k = $('#skey').value.trim(); if (!u || !k) return; Store.connect(u, k).then(renderAll); renderProfile(); },
  reload() { if (Store.pendingCount() && !confirm('Some changes have not reached the sheet yet and would be lost. Reload anyway?')) return; if (!Store.pendingCount() && !confirm('Replace this device\'s books with the sheet\'s copy?')) return; Store.reload().then(() => { S.stack = ['home']; layers(); renderAll(); toast('Reloaded from the sheet'); }); },
  syncNow() { Store.sync().then(renderAll); }, disconnect() { Store.disconnect(); renderProfile(); }
};
document.addEventListener('click', (e) => { const t = e.target.closest('[data-a]'); if (t && actions[t.dataset.a]) { e.preventDefault(); actions[t.dataset.a](t.dataset, t); } });
$('#q').addEventListener('input', onQuery);
document.addEventListener('change', (e) => {
  if (e.target.id === 'fin') { Store.updateBook(S.bookId, { finished_on: e.target.value }); renderHome(); }
  if (e.target.id === 'gr' && e.target.files[0]) {
    e.target.files[0].text().then((t) => {
      try { const r = Store.importGoodreads(t); S.importMsg = { text: 'Imported ' + r.added + ' books (' + r.want + ' want to read, ' + r.read + ' read)' + (r.skipped ? '. Skipped ' + r.skipped + ' already here.' : '.') }; }
      catch (err) { S.importMsg = { bad: true, text: String(err.message || err) }; }
      renderAll();
    });
  }
});
Store.onChange = () => { renderProfile(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) Store.sync().then(renderAll); });

Store.load();
renderAll(); layers();
if (Store.connected()) Store.sync().then(renderAll);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

/* Self-update: if the site has a newer version than the one running, drop the caches and reload. */
(async () => {
  try {
    const t = await (await fetch('app.js', { cache: 'no-store' })).text();
    const n = +(t.match(/const VERSION = (\d+)/) || [])[1];
    if (n && n > VERSION && !sessionStorage.getItem('upd' + n)) {
      sessionStorage.setItem('upd' + n, '1');
      (await caches.keys()).forEach((k) => caches.delete(k));
      (await navigator.serviceWorker.getRegistrations()).forEach((r) => r.unregister());
      location.reload();
    }
  } catch (e) {}
})();

/* Self-repair: if any encounter has a date that is not YYYY-MM-DD (damaged copy), re-pull everything from the sheet once. */
setTimeout(() => {
  const bad = Object.values(Store.data.encounters).some((e) => !/^\d{4}-\d{2}-\d{2}$/.test(e.date || ''));
  if (bad && Store.connected() && !Store.pendingCount() && !sessionStorage.getItem('repaired')) {
    sessionStorage.setItem('repaired', '1');
    Store.reload().then((ok) => { renderAll(); if (ok) toast('Repaired from the sheet'); });
  }
}, 800);
