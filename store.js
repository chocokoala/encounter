/* Data layer: books and encounters live on the phone first, then sync to the Google Sheet. */
'use strict';
const pad = (n) => String(n).padStart(2, '0');
const dayStr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => dayStr(new Date());
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const daysAgo = (s) => (parseDay(today()) - parseDay(s)) / 86400000;
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const nowIso = () => new Date().toISOString();

const Store = {
  KEY: 'encounter.v1',
  data: null,
  syncState: 'off', /* off | waiting | syncing | synced | error */
  syncError: '',
  onChange: () => {},

  blank() { return { books: {}, encounters: {}, pending: { books: {}, encounters: {} }, settings: { url: '', key: '', sheetUrl: '', lastSync: '' } }; },
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { saved = null; }
    const b = this.blank();
    this.data = Object.assign(b, saved || {});
    this.data.settings = Object.assign(this.blank().settings, (saved || {}).settings);
    this.data.pending = Object.assign(this.blank().pending, (saved || {}).pending);
    this.syncState = this.connected() ? 'waiting' : 'off';
  },
  persist() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {} },
  connected() { const s = this.data.settings; return !!(s.url && s.key); },

  /* ---- reading ---- */
  books() { return Object.values(this.data.books).filter((b) => !b.deleted); },
  book(id) { const b = this.data.books[id]; return b && !b.deleted ? b : null; },
  /* bookId -> encounters, oldest first */
  index() {
    const map = {};
    Object.values(this.data.encounters).forEach((e) => { if (!e.deleted) (map[e.book_id] = map[e.book_id] || []).push(e); });
    Object.values(map).forEach((l) => l.sort((a, b) => a.date.localeCompare(b.date) || a.updated_at.localeCompare(b.updated_at)));
    return map;
  },
  encounter(id) { const e = this.data.encounters[id]; return e && !e.deleted ? e : null; },
  /* each encounter counts 1, halving every 90 days */
  pull(encs) { return encs.reduce((s, e) => s + Math.pow(0.5, daysAgo(e.date) / 90), 0); },

  /* ---- writing ---- */
  touchBook(b) { b.updated_at = nowIso(); this.data.books[b.id] = b; this.data.pending.books[b.id] = true; this.persist(); this.sync(); },
  touchEnc(e) { e.updated_at = nowIso(); this.data.encounters[e.id] = e; this.data.pending.encounters[e.id] = true; this.persist(); this.sync(); },

  addBook(f, date, note) {
    const b = Object.assign({ id: newId(), title: '', author: '', isbn13: '', work_id: '', cover_url: '', status: 'want', finished_on: '', source: 'app', export: 'new', review: '', added_on: date || today(), deleted: false }, f);
    this.touchBook(b);
    this.addEncounter(b.id, date, note);
    return b;
  },
  updateBook(id, f) { const b = this.data.books[id]; if (b) this.touchBook(Object.assign(b, f)); },
  setStatus(id, status) {
    const b = this.data.books[id]; if (!b || b.status === status) return;
    b.status = status;
    b.finished_on = status === 'read' ? (b.finished_on || today()) : '';
    if (!b.export) b.export = 'update'; /* tells the Goodreads export tab this book changed here */
    this.touchBook(b);
  },
  removeBook(id) { this.updateBook(id, { deleted: true }); },
  restoreBook(id) { this.updateBook(id, { deleted: false }); },
  addEncounter(bookId, date, note) {
    const e = { id: newId(), book_id: bookId, date: date || today(), note: note || '', source: 'app', deleted: false };
    this.touchEnc(e);
    return e;
  },
  updateEncounter(id, f) { const e = this.data.encounters[id]; if (e) this.touchEnc(Object.assign(e, f)); },

  /* ---- Goodreads import (skips books that are already here, so it can be run twice) ---- */
  parseCsv(t) {
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; rows.push(row); row = []; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const head = rows.shift().map((h) => h.trim());
    return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
  },
  importGoodreads(text) {
    const rows = this.parseCsv(text);
    if (!rows.length || !('Exclusive Shelf' in rows[0]) || !('Book Id' in rows[0])) throw new Error('This does not look like a Goodreads export.');
    const iso = (s) => s.trim().replace(/\//g, '-');
    const clean = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    let added = 0, skipped = 0, read = 0, want = 0;
    rows.forEach((r) => {
      const shelf = r['Exclusive Shelf'];
      if (!['to-read', 'read', 'currently-reading'].includes(shelf)) return;
      const id = 'gr-' + r['Book Id'];
      if (this.data.books[id]) { skipped++; return; }
      const status = shelf === 'read' ? 'read' : 'want'; /* currently-reading is just want to read */
      const now = nowIso();
      this.data.books[id] = { id, title: r['Title'], author: r['Author'].replace(/\s+/g, ' ').trim(), isbn13: r['ISBN13'].replace(/[^0-9Xx]/g, ''), work_id: '', cover_url: '', status, finished_on: iso(r['Date Read']), source: 'goodreads', export: '', review: clean(r['My Review']), added_on: iso(r['Date Added']), updated_at: now, deleted: false };
      this.data.encounters[id + '-1'] = { id: id + '-1', book_id: id, date: iso(r['Date Added']) || today(), note: '', source: 'goodreads', updated_at: now, deleted: false };
      this.data.pending.books[id] = true; this.data.pending.encounters[id + '-1'] = true;
      added++; status === 'read' ? read++ : want++;
    });
    this.persist(); this.sync();
    return { added, skipped, read, want };
  },

  /* ---- sync with the Google Sheet ---- */
  setSync(state, err) { this.syncState = state; this.syncError = err || ''; this.onChange(); },
  syncing: null,
  sync() {
    if (!this.connected()) { this.syncState = 'off'; return Promise.resolve(false); }
    if (this.syncing) { this.again = true; return this.syncing; }
    this.syncing = this.runSync().finally(() => { this.syncing = null; if (this.again) { this.again = false; this.sync(); } });
    return this.syncing;
  },
  async runSync() {
    const d = this.data, s = d.settings;
    const sentB = Object.keys(d.pending.books).map((id) => Object.assign({}, d.books[id])).filter((b) => b.id);
    const sentE = Object.keys(d.pending.encounters).map((id) => Object.assign({}, d.encounters[id])).filter((e) => e.id);
    this.setSync('syncing');
    try {
      const res = await fetch(s.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: s.key, books: sentB, encounters: sentE }) });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error === 'bad key' ? 'The secret key was not accepted.' : json.error);
      /* what we sent is saved, unless it was edited again while the request was in flight */
      sentB.forEach((b) => { if (d.books[b.id] && d.books[b.id].updated_at === b.updated_at) delete d.pending.books[b.id]; });
      sentE.forEach((e) => { if (d.encounters[e.id] && d.encounters[e.id].updated_at === e.updated_at) delete d.pending.encounters[e.id]; });
      const merge = (rows, kind) => rows.forEach((r) => {
        if (d.pending[kind][r.id]) return;
        const l = d[kind][r.id];
        if (!l || (r.updated_at || '') > (l.updated_at || '')) d[kind][r.id] = Object.assign(r, { deleted: r.deleted === true || r.deleted === 'true' });
      });
      merge(json.books || [], 'books'); merge(json.encounters || [], 'encounters');
      s.sheetUrl = json.sheetUrl || s.sheetUrl; s.lastSync = nowIso();
      this.persist(); this.setSync('synced');
      return true;
    } catch (err) {
      this.setSync('error', String(err.message || err));
      return false;
    }
  },
  connect(url, key) { this.data.settings.url = url.trim(); this.data.settings.key = key.trim(); this.persist(); return this.sync(); },
  /* Throw away this device's copy and pull everything again from the sheet. Keeps the URL and key. */
  reload() {
    const keep = JSON.stringify({ books: this.data.books, encounters: this.data.encounters, pending: this.data.pending });
    Object.assign(this.data, { books: {}, encounters: {}, pending: { books: {}, encounters: {} } });
    return this.sync().then((ok) => {
      if (this.syncState === 'error' || ok === false) { Object.assign(this.data, JSON.parse(keep)); this.persist(); return false; } // sheet unreachable: keep what we had
      return true;
    });
  },
  disconnect() { Object.assign(this.data.settings, { url: '', key: '', sheetUrl: '' }); this.persist(); this.setSync('off'); },
  pendingCount() { return Object.keys(this.data.pending.books).length + Object.keys(this.data.pending.encounters).length; }
};
