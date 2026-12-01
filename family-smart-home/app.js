/* 우리 집 스마트 홈 — app */
'use strict';

/* ───────── 상수 ───────── */
const LS_STATE = 'fsh.state.v1';
const LS_SETTINGS = 'fsh.settings.v1';
const CHANNEL_NAME = 'family-smart-home';
const MAX_MESSAGES = 300;
const TONES = ['blue', 'pink', 'mint', 'amber', 'purple'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ───────── 유틸 ───────── */
function uid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escAttr(str) { return esc(str).replace(/`/g, '&#96;'); }
function pad(n) { return String(n).padStart(2, '0'); }
function fmtTime(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function todayLabel() {
  try {
    return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
  } catch (e) { return ''; }
}
function safeLink(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
  } catch (e) {
    return '';
  }
}
function capMessages(list) {
  return list.length > MAX_MESSAGES ? list.slice(-MAX_MESSAGES) : list;
}
function contentSig(st) {
  return stableStringify({
    members: st.members,
    messages: st.messages,
    notes: st.notes,
    office: st.office
  });
}
function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}
function debounce(fn, wait) {
  let t = null;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

/* ───────── 기본 데이터 ───────── */
function defaultMembers() {
  return [
    { id: 'dad', name: '아빠', badge: 'AI 사무실', tone: 'blue', desc: '3D 스마트 오피스와 한 줄 요약 보드를 엽니다.', avatar: 'assets/dad.png', link: '', action: 'office', updatedAt: 1 },
    { id: 'mom', name: '엄마', badge: '개인 코너', tone: 'pink', desc: '엄마 전용 코너 아이디어 메모 공간', avatar: 'assets/mom.png', link: '', action: 'corner', updatedAt: 1 },
    { id: 'kid', name: '아이', badge: '개인 코너', tone: 'mint', desc: '아이 전용 코너 아이디어 메모 공간', avatar: 'assets/kid.png', link: '', action: 'corner', updatedAt: 1 }
  ];
}
function blankState() {
  return {
    v: 1,
    members: [],
    messages: [],
    notes: {},
    office: {
      summary: { text: '', updatedAt: 0 },
      memo: { text: '', updatedAt: 0 },
      notices: [],
      todos: []
    },
    updatedAt: 0
  };
}
function defaultState() {
  const s = blankState();
  s.members = defaultMembers();
  s.updatedAt = Date.now();
  return s;
}
function defaultSettings() {
  return {
    mode: 'local',
    firebaseUrl: '',
    supabaseUrl: '',
    supabaseKey: '',
    speakerId: 'dad',
    alarmOn: false
  };
}

/* ───────── 상태 정규화 / 병합 ───────── */
function normMember(m) {
  return {
    id: String(m.id),
    name: String(m.name || '구성원').slice(0, 30),
    badge: String(m.badge || '').slice(0, 30),
    tone: TONES.includes(m.tone) ? m.tone : 'blue',
    desc: String(m.desc || '').slice(0, 120),
    avatar: String(m.avatar || '🙂').slice(0, 500),
    link: safeLink(m.link),
    action: m.action === 'office' ? 'office' : 'corner',
    updatedAt: Number(m.updatedAt) || 0,
    deleted: !!m.deleted
  };
}
function normState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = blankState();
  if (Array.isArray(raw.members)) out.members = raw.members.filter(m => m && m.id).map(normMember);
  if (Array.isArray(raw.messages)) {
    out.messages = raw.messages.filter(m => m && m.id && typeof m === 'object').map(m => ({
      id: String(m.id),
      speakerId: String(m.speakerId || 'guest'),
      speakerName: String(m.speakerName || '가족'),
      type: m.type === 'image' || m.type === 'location' ? m.type : 'text',
      text: String(m.text || '').slice(0, 2000),
      image: typeof m.image === 'string' ? m.image : '',
      lat: Number(m.lat) || 0,
      lng: Number(m.lng) || 0,
      accuracy: Number(m.accuracy) || 0,
      ts: Number(m.ts) || 0
    })).filter(m => m.ts > 0);
  }
  if (raw.notes && typeof raw.notes === 'object') {
    Object.keys(raw.notes).forEach(k => {
      const n = raw.notes[k];
      if (!n || typeof n !== 'object') return;
      out.notes[k] = {
        memo: String(n.memo || '').slice(0, 8000),
        items: Array.isArray(n.items) ? n.items.filter(it => it && it.id).map(normItem) : [],
        updatedAt: Number(n.updatedAt) || 0
      };
    });
  }
  if (raw.office && typeof raw.office === 'object') {
    const o = raw.office;
    out.office.summary = { text: String((o.summary && o.summary.text) || '').slice(0, 500), updatedAt: Number(o.summary && o.summary.updatedAt) || 0 };
    out.office.memo = { text: String((o.memo && o.memo.text) || '').slice(0, 8000), updatedAt: Number(o.memo && o.memo.updatedAt) || 0 };
    out.office.notices = Array.isArray(o.notices) ? o.notices.filter(it => it && it.id).map(normItem) : [];
    out.office.todos = Array.isArray(o.todos) ? o.todos.filter(it => it && it.id).map(normItem) : [];
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}
function normItem(it) {
  return {
    id: String(it.id),
    text: String(it.text || '').slice(0, 500),
    done: !!it.done,
    updatedAt: Number(it.updatedAt) || 0,
    deleted: !!it.deleted
  };
}
function mergeById(a = [], b = []) {
  const map = new Map();
  b.forEach(it => { if (it && it.id) map.set(String(it.id), it); });
  a.forEach(it => {
    if (!it || !it.id) return;
    const prev = map.get(String(it.id));
    if (!prev || (Number(it.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) map.set(String(it.id), it);
  });
  return Array.from(map.values());
}
function mergeMessages(a = [], b = []) {
  const map = new Map();
  b.forEach(m => { if (m && m.id) map.set(String(m.id), m); });
  a.forEach(m => {
    if (!m || !m.id) return;
    const prev = map.get(String(m.id));
    if (!prev || (Number(m.ts) || 0) >= (Number(prev.ts) || 0)) map.set(String(m.id), m);
  });
  return Array.from(map.values()).sort((x, y) => (x.ts - y.ts) || String(x.id).localeCompare(String(y.id))).slice(-MAX_MESSAGES);
}
function mergeNotes(a = {}, b = {}) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.forEach(k => {
    const an = a[k], bn = b[k];
    let pick;
    if (an && bn) pick = (Number(an.updatedAt) || 0) >= (Number(bn.updatedAt) || 0) ? an : bn;
    else pick = an || bn;
    if (!pick) return;
    out[k] = {
      memo: String(pick.memo || ''),
      items: mergeById(Array.isArray(an && an.items) ? an.items : [], Array.isArray(bn && bn.items) ? bn.items : []),
      updatedAt: Number(pick.updatedAt) || 0
    };
  });
  return out;
}
function mergeOffice(a, b) {
  const pickText = (x, y) => ((Number(x && x.updatedAt) || 0) >= (Number(y && y.updatedAt) || 0) ? x : y) || { text: '', updatedAt: 0 };
  return {
    summary: pickText(a && a.summary, b && b.summary),
    memo: pickText(a && a.memo, b && b.memo),
    notices: mergeById((a && a.notices) || [], (b && b.notices) || []),
    todos: mergeById((a && a.todos) || [], (b && b.todos) || [])
  };
}
function mergeStates(a, b) {
  const x = normState(a) || blankState();
  const y = normState(b) || blankState();
  const out = blankState();
  out.members = mergeById(x.members, y.members);
  out.messages = mergeMessages(x.messages, y.messages);
  out.notes = mergeNotes(x.notes, y.notes);
  out.office = mergeOffice(x.office, y.office);
  out.updatedAt = Math.max(x.updatedAt || 0, y.updatedAt || 0);
  return out;
}

/* ───────── 저장소 ───────── */
function loadState() {
  try {
    const raw = localStorage.getItem(LS_STATE);
    if (!raw) return defaultState();
    return normState(JSON.parse(raw)) || defaultState();
  } catch (e) {
    console.warn('저장된 데이터를 읽지 못했습니다.', e);
    return defaultState();
  }
}
function loadSettings() {
  const base = defaultSettings();
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (!raw) return base;
    const parsed = Object.assign(base, JSON.parse(raw) || {});
    if (!['local', 'firebase', 'supabase'].includes(parsed.mode)) parsed.mode = 'local';
    return parsed;
  } catch (e) {
    return base;
  }
}
let state = loadState();
let settings = loadSettings();

let currentTab = 'home';
let speakerId = settings.speakerId || 'dad';
let activeCornerId = null;
let editingMemberId = null;
let editingAvatar = '🙂';
let editingTone = 'purple';
let selectedMode = settings.mode;
let alarmOn = !!settings.alarmOn;
let syncError = null;

function persistState() {
  try {
    localStorage.setItem(LS_STATE, JSON.stringify(state));
  } catch (e) {
    console.warn('저장 공간이 부족합니다.', e);
    toast('저장 공간이 부족해 사진을 줄여야 해요');
  }
}
function persistSettings() {
  settings.speakerId = speakerId;
  settings.alarmOn = alarmOn;
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(settings)); } catch (e) { /* ignore */ }
}

/* ───────── derive ───────── */
function liveMembers() { return state.members.filter(m => !m.deleted); }
function findMember(id) { return state.members.find(m => m.id === id && !m.deleted); }
function speakerMember() { return findMember(speakerId) || liveMembers()[0] || null; }
function speakerName() { const m = speakerMember(); return m ? m.name : '나'; }
function speakerKey() { const m = speakerMember(); return m ? m.id : 'guest'; }
function notesFor(id) {
  if (!state.notes[id]) state.notes[id] = { memo: '', items: [], updatedAt: 0 };
  return state.notes[id];
}
function avatarHTML(member, cls = 'avatar-img') {
  const a = (member && member.avatar) || '🙂';
  if (/^(https?:|assets\/|data:image)/i.test(a)) {
    return `<img class="${cls}" src="${escAttr(a)}" alt="" loading="lazy">`;
  }
  return `<span class="avatar-emoji" aria-hidden="true">${esc(a || '🙂')}</span>`;
}
function cardLabel(m) {
  if (m.action === 'office') return 'AI 사무실 입장';
  if (m.link) return m.badge && /패밀리|링크/.test(m.badge) ? m.badge + ' 열기' : '링크 열기';
  return '코너 보기';
}

/* ───────── 렌더: 가족 카드 ───────── */
function renderMembers() {
  const grid = $('#memberGrid');
  if (!grid) return;
  const members = liveMembers();
  const sig = stableStringify(members);
  if (sig === membersSig) return;
  membersSig = sig;
  const cards = members.map(m => `
    <article class="member-card" data-id="${escAttr(m.id)}" data-action="open">
      <div class="avatar-wrap tone-${m.tone || 'blue'}">${avatarHTML(m)}</div>
      <span class="badge ${m.tone || 'blue'}">${esc(m.badge || '구성원')}</span>
      <h3 class="member-name">${esc(m.name)}</h3>
      <p class="member-desc">${esc(m.desc || '')}</p>
      <div class="card-actions">
        <button class="card-btn" type="button" data-action="open" data-id="${escAttr(m.id)}">${esc(cardLabel(m))}</button>
        <button class="gear-btn" type="button" data-action="edit" data-id="${escAttr(m.id)}" aria-label="${escAttr(m.name)} 카드 편집">⚙️</button>
      </div>
    </article>`).join('');
  grid.innerHTML = cards + `
    <button class="add-card" id="addMemberCard" type="button">
      <span class="add-plus" aria-hidden="true">＋</span>
      <span class="add-title">구성원 추가</span>
      <span class="add-sub">이름·역할·링크를<br>자유롭게 설정</span>
    </button>`;
}

/* ───────── 렌더: 말하는 사람 ───────── */
function ensureSpeaker() {
  const members = liveMembers();
  if (!members.length) { speakerId = 'guest'; return; }
  if (!members.some(m => m.id === speakerId)) speakerId = members[0].id;
}
let membersSig = '';
let speakersSig = '';
let messagesSig = '';
function renderSpeakers() {
  ensureSpeaker();
  const wrap = $('#speakerChips');
  if (!wrap) return;
  const members = liveMembers();
  const sig = speakerId + '|' + stableStringify(members.map(m => [m.id, m.name, m.avatar]));
  if (sig === speakersSig) return;
  speakersSig = sig;
  if (!members.length) {
    wrap.innerHTML = '<span class="chip is-active">나</span>';
    return;
  }
  wrap.innerHTML = members.map(m => `
    <button class="chip ${m.id === speakerId ? 'is-active' : ''}" type="button" data-speaker="${escAttr(m.id)}" aria-pressed="${m.id === speakerId}">
      <span class="chip-avatar">${avatarHTML(m, '')}</span>${esc(m.name)}
    </button>`).join('');
}

/* ───────── 렌더: 메시지 ───────── */
function renderMessages(forceBottom = false) {
  const box = $('#messages');
  if (!box) return;
  const last = state.messages[state.messages.length - 1];
  const sig = speakerKey() + '|' + state.messages.length + '|' + (last ? last.id : '');
  if (sig === messagesSig && !forceBottom) return;
  messagesSig = sig;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  const list = state.messages.filter(m => !m.deleted).slice(-MAX_MESSAGES);
  if (!list.length) {
    box.innerHTML = '<div class="chat-empty"><b>👋</b>아직 대화가 없어요.<br>아래에서 첫 메시지를 보내보세요.</div>';
    return;
  }
  box.innerHTML = list.map(m => messageHTML(m)).join('');
  if (forceBottom || nearBottom) box.scrollTop = box.scrollHeight;
}
function messageHTML(m) {
  const mine = m.speakerId === speakerKey();
  const namePill = `<span class="msg-name">${esc(m.speakerName || '가족')}</span>`;
  const time = `<span class="msg-time">${esc(fmtTime(m.ts))}</span>`;
  let body;
  if (m.type === 'image' && m.image) {
    body = `<div class="bubble media"><img src="${escAttr(m.image)}" alt="보낸 사진"><div class="media-cap">📷 사진</div></div>`;
  } else if (m.type === 'location') {
    const lat = Number(m.lat).toFixed(5), lng = Number(m.lng).toFixed(5);
    const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;
    body = `<div class="bubble"><div class="loc-card">
      <span class="loc-title">📍 현재 위치</span>
      <a href="${escAttr(mapUrl)}" target="_blank" rel="noopener">지도에서 보기 →</a>
      ${m.accuracy ? `<span class="loc-acc">정확도 ±${Math.round(m.accuracy)}m</span>` : ''}
    </div></div>`;
  } else {
    body = `<div class="bubble">${esc(m.text)}</div>`;
  }
  return mine
    ? `<div class="msg mine">${time}${body}${namePill}</div>`
    : `<div class="msg other">${namePill}${body}${time}</div>`;
}

/* ───────── 렌더: AI 사무실 ───────── */
function renderOffice() {
  const o = state.office;
  const summaryEl = $('#officeSummary');
  const memoEl = $('#officeMemo');
  if (summaryEl && document.activeElement !== summaryEl) summaryEl.value = o.summary.text || '';
  if (memoEl && document.activeElement !== memoEl) memoEl.value = o.memo.text || '';
  const label = $('#todayLabel');
  if (label) label.textContent = todayLabel();
  renderCheckList($('#noticeList'), o.notices, 'notices', '아직 등록된 공지가 없어요.');
  renderCheckList($('#todoList'), o.todos, 'todos', '오늘 할 일을 추가해 보세요.');
  const notices = o.notices.filter(i => !i.deleted);
  const todos = o.todos.filter(i => !i.deleted);
  const nc = $('#noticeCount');
  if (nc) nc.textContent = notices.length ? `${notices.length}건` : '';
  const tc = $('#todoCount');
  if (tc) tc.textContent = todos.length ? `${todos.filter(i => i.done).length}/${todos.length} 완료` : '';
  const av = $('#officeAvatar');
  if (av) {
    const officeMember = liveMembers().find(m => m.action === 'office') || findMember('dad') || liveMembers()[0];
    av.innerHTML = officeMember ? avatarHTML(officeMember, '') : '💼';
  }
}
function renderCheckList(ul, items, listName, emptyText) {
  if (!ul) return;
  const live = (items || []).filter(i => !i.deleted);
  if (!live.length) {
    ul.innerHTML = `<li class="empty-line">${esc(emptyText)}</li>`;
    return;
  }
  ul.innerHTML = live.map(it => `
    <li class="check-item ${it.done ? 'done' : ''}">
      <button class="check-box" type="button" data-toggle="${listName}" data-id="${escAttr(it.id)}" aria-pressed="${it.done}" aria-label="완료 표시">✓</button>
      <span class="check-text">${esc(it.text)}</span>
      <button class="check-del" type="button" data-del="${listName}" data-id="${escAttr(it.id)}" aria-label="삭제">✕</button>
    </li>`).join('');
}

/* ───────── 렌더 전체 ───────── */
function renderAll(opts = {}) {
  renderMembers();
  renderSpeakers();
  renderMessages(!!opts.forceBottom);
  if (currentTab === 'office') renderOffice();
  const corner = $('#cornerSheet');
  if (corner && !corner.classList.contains('hidden')) renderCornerList();
  updateSyncBadge();
  updateAlarmBtn();
}

/* ───────── 탭 ───────── */
function switchTab(tab) {
  currentTab = tab === 'office' ? 'office' : 'home';
  const isOffice = currentTab === 'office';
  $('#screenHome').classList.toggle('hidden', isOffice);
  $('#screenOffice').classList.toggle('hidden', !isOffice);
  $$('.tab').forEach(b => {
    const on = b.dataset.tab === currentTab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', String(on));
  });
  if (isOffice) renderOffice();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ───────── 커밋 & 동기화 ───────── */
let channel = null;
try {
  if ('BroadcastChannel' in window) channel = new BroadcastChannel(CHANNEL_NAME);
} catch (e) { channel = null; }

let syncing = false;
let pushTimer = null;

function commit(opts = {}) {
  state.updatedAt = Date.now();
  persistState();
  renderAll(opts);
  broadcastLocal();
  schedulePush();
}
function broadcastLocal() {
  if (settings.mode !== 'local' || !channel) return;
  try { channel.postMessage({ type: 'state', state: state }); } catch (e) { /* ignore */ }
}
function schedulePush() {
  if (settings.mode === 'local') return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow(), 350);
}

const Cloud = {
  headers(cfg) {
    return {
      apikey: cfg.supabaseKey,
      Authorization: 'Bearer ' + cfg.supabaseKey,
      Accept: 'application/json'
    };
  },
  async get(cfg) {
    if (cfg.mode === 'firebase') {
      const res = await fetch(cfg.firebaseUrl.replace(/\/+$/, '') + '/state.json', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) throw new Error('Firebase 읽기 권한이 없어요. 규칙을 확인하세요.');
      if (!res.ok) throw new Error('Firebase 응답 오류 (' + res.status + ')');
      const data = await res.json();
      return data && data.v ? normState(data) : null;
    }
    if (cfg.mode === 'supabase') {
      const base = cfg.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(base + '/rest/v1/home_state?id=eq.main&select=data', {
        headers: this.headers(cfg), cache: 'no-store'
      });
      if (res.status === 404) throw new Error('home_state 표를 찾을 수 없어요. README의 SQL을 실행하세요.');
      if (!res.ok) throw new Error('Supabase 응답 오류 (' + res.status + ')');
      const rows = await res.json();
      const data = rows && rows[0] && rows[0].data;
      return data && data.v ? normState(data) : null;
    }
    return null;
  },
  async put(cfg, st) {
    if (cfg.mode === 'firebase') {
      const res = await fetch(cfg.firebaseUrl.replace(/\/+$/, '') + '/state.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(st)
      });
      if (res.status === 401 || res.status === 403) throw new Error('Firebase 쓰기 권한이 없어요. 규칙을 확인하세요.');
      if (!res.ok) throw new Error('Firebase 저장 실패 (' + res.status + ')');
      return true;
    }
    if (cfg.mode === 'supabase') {
      const base = cfg.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(base + '/rest/v1/home_state', {
        method: 'POST',
        headers: Object.assign(this.headers(cfg), {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        }),
        body: JSON.stringify([{ id: 'main', data: st, updated_at: new Date().toISOString() }])
      });
      if (!res.ok) throw new Error('Supabase 저장 실패 (' + res.status + ')');
      return true;
    }
    return false;
  },
  async test(cfg) {
    if (cfg.mode === 'firebase') {
      if (!cfg.firebaseUrl) throw new Error('URL을 입력해 주세요.');
      const res = await fetch(cfg.firebaseUrl.replace(/\/+$/, '') + '/state.json?shallow=true', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) throw new Error('연결됐지만 읽기 권한이 막혀 있어요 (규칙 확인)');
      if (!res.ok) throw new Error('연결 실패 (' + res.status + ')');
      return '연결 성공 · Firebase에 쓸 준비가 됐어요';
    }
    if (cfg.mode === 'supabase') {
      if (!cfg.supabaseUrl || !cfg.supabaseKey) throw new Error('URL과 anon key를 모두 입력해 주세요.');
      const base = cfg.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(base + '/rest/v1/home_state?select=id&limit=1', {
        headers: this.headers(cfg), cache: 'no-store'
      });
      if (res.status === 404) throw new Error('연결됐지만 home_state 표가 없어요 (README의 SQL 실행)');
      if (res.status === 401 || res.status === 403) throw new Error('anon key 또는 RLS 정책을 확인해 주세요');
      if (!res.ok) throw new Error('연결 실패 (' + res.status + ')');
      return '연결 성공 · Supabase 표를 확인했어요';
    }
    return '로컬 모드는 연결이 필요 없어요';
  }
};

async function syncNow() {
  if (settings.mode === 'local' || syncing) return;
  if (!settings.firebaseUrl && settings.mode === 'firebase') return;
  if ((!settings.supabaseUrl || !settings.supabaseKey) && settings.mode === 'supabase') return;
  syncing = true;
  const beforeIds = new Set(state.messages.map(m => m.id));
  try {
    const remote = await Cloud.get(settings);
    const merged = mergeStates(state, remote || blankState());
    if (contentSig(merged) !== contentSig(state)) {
      state = merged;
      persistState();
      renderAll();
    }
    if (!remote || contentSig(merged) !== contentSig(remote)) {
      await Cloud.put(settings, merged);
    }
    syncError = null;
    notifyNewMessages(merged.messages, beforeIds);
  } catch (err) {
    syncError = err && err.message ? err.message : '동기화 오류';
    console.warn('[sync]', err);
  } finally {
    syncing = false;
    updateSyncBadge();
  }
}
function notifyNewMessages(list, beforeIds) {
  if (!alarmOn) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!document.hidden) return;
  const fresh = list.filter(m => !beforeIds.has(m.id) && m.speakerId !== speakerKey() && Date.now() - m.ts < 120000);
  fresh.slice(-3).forEach(m => {
    const title = `${m.speakerName} · 우리 집`;
    const options = {
      body: m.type === 'image' ? '📷 사진을 보냈어요' : m.type === 'location' ? '📍 위치를 공유했어요' : m.text,
      icon: 'icons/icon-192.png',
      tag: m.id
    };
    showNotification(title, options);
  });
}
async function showNotification(title, options) {
  // Android Chrome / iOS는 new Notification()을 막고 서비스 워커 알림을 요구합니다.
  if ('serviceWorker' in navigator) {
    try {
      const timeout = new Promise(resolve => setTimeout(() => resolve(null), 1200));
      const reg = await Promise.race([navigator.serviceWorker.ready, timeout]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    } catch (e) { /* 아래 fallback */ }
  }
  try { new Notification(title, options); } catch (e) { /* 알림 표시 실패 */ }
}

function applyIncoming(incoming) {
  const beforeIds = new Set(state.messages.map(m => m.id));
  state = mergeStates(state, incoming);
  persistState();
  renderAll();
  notifyNewMessages(state.messages, beforeIds);
}
if (channel) {
  channel.addEventListener('message', event => {
    const data = event.data;
    if (!data || data.type !== 'state') return;
    const incoming = normState(data.state);
    if (incoming) applyIncoming(incoming);
  });
}
window.addEventListener('storage', event => {
  if (event.key !== LS_STATE || !event.newValue) return;
  try {
    const incoming = normState(JSON.parse(event.newValue));
    if (incoming) applyIncoming(incoming);
  } catch (e) { /* ignore */ }
});
setInterval(syncNow, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });

/* ───────── 동기화 배지 ───────── */
function updateSyncBadge() {
  const badge = $('#syncBadge');
  if (!badge) return;
  const text = $('#syncBadgeText');
  const chatLabel = $('#chatSyncLabel');
  badge.classList.remove('is-local', 'is-error');
  badge.removeAttribute('title');
  const configured = settings.mode === 'firebase'
    ? !!settings.firebaseUrl
    : !!(settings.supabaseUrl && settings.supabaseKey);
  if (settings.mode === 'local') {
    badge.classList.add('is-local');
    if (text) text.textContent = '로컬 모드 · 이 기기';
    if (chatLabel) chatLabel.textContent = '3초 자동 동기화';
  } else if (!configured) {
    badge.classList.add('is-error');
    if (text) text.textContent = '동기화 설정 필요';
    if (chatLabel) chatLabel.textContent = '3초 자동 동기화';
  } else if (syncError) {
    badge.classList.add('is-error');
    if (text) text.textContent = '동기화 오류 · 설정 확인';
    if (chatLabel) chatLabel.textContent = '3초 자동 동기화';
    badge.title = syncError;
  } else {
    if (text) text.textContent = '실시간 동기화 중';
    if (chatLabel) chatLabel.textContent = '3초 자동 동기화';
    badge.title = settings.mode === 'firebase' ? 'Firebase Realtime Database' : 'Supabase';
  }
}

/* ───────── 알람 ───────── */
function updateAlarmBtn() {
  const btn = $('#alarmBtn');
  if (!btn) return;
  btn.classList.toggle('is-on', alarmOn);
  btn.textContent = alarmOn ? '🔔 알람 켜짐' : '🔔 알람 켜기';
  btn.setAttribute('aria-pressed', String(alarmOn));
  btn.title = alarmOn ? '탭을 보고 있지 않을 때 새 메시지를 알려드려요' : '새 메시지 알림 받기';
}
async function toggleAlarm() {
  if (alarmOn) {
    alarmOn = false;
    persistSettings();
    updateAlarmBtn();
    toast('새 메시지 알람을 껐어요');
    return;
  }
  if (!('Notification' in window)) {
    toast('이 브라우저는 알림을 지원하지 않아요');
    return;
  }
  if (Notification.permission === 'granted') {
    alarmOn = true;
    persistSettings();
    updateAlarmBtn();
    toast('새 메시지 알람을 켰어요');
    return;
  }
  if (Notification.permission === 'denied') {
    toast('브라우저 설정에서 알림을 허용해 주세요');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      alarmOn = true;
      persistSettings();
      updateAlarmBtn();
      toast('새 메시지 알람을 켰어요');
    } else {
      toast('알림 권한이 허용되지 않아 알람을 켤 수 없어요');
    }
  } catch (e) {
    toast('알림 권한을 요청하지 못했어요');
  }
}

/* ───────── 메시지 보내기 ───────── */
function addMessage(partial) {
  const member = speakerMember();
  const msg = Object.assign({
    id: uid('msg'),
    speakerId: member ? member.id : 'guest',
    speakerName: member ? member.name : '나',
    type: 'text',
    text: '',
    image: '',
    lat: 0,
    lng: 0,
    accuracy: 0,
    ts: Date.now()
  }, partial);
  state.messages.push(msg);
  state.messages = capMessages(state.messages);
  commit({ forceBottom: true });
}
function sendText() {
  const input = $('#chatInput');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  input.value = '';
  addMessage({ type: 'text', text: text });
}

function shareLocation() {
  if (!navigator.geolocation) {
    toast('이 브라우저는 위치 기능을 지원하지 않아요');
    return;
  }
  toast('현재 위치를 확인하는 중...');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const c = pos.coords;
      addMessage({ type: 'location', text: '현재 위치를 공유했어요', lat: c.latitude, lng: c.longitude, accuracy: c.accuracy || 0 });
      toast('현재 위치를 보냈어요');
    },
    err => {
      if (err && err.code === 1) toast('위치 권한이 꺼져 있어요. 브라우저 설정에서 허용해 주세요');
      else if (err && err.code === 3) toast('위치 확인 시간이 초과됐어요. 다시 시도해 주세요');
      else toast('위치를 가져오지 못했어요. 잠시 후 다시 시도해 주세요');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

function pickPhoto() {
  const input = $('#photoInput');
  if (!input) return;
  input.value = '';
  input.click();
}
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1000;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.72;
        let data = canvas.toDataURL('image/jpeg', quality);
        while (data.length > 180000 && quality > 0.35) {
          quality -= 0.1;
          data = canvas.toDataURL('image/jpeg', quality);
        }
        URL.revokeObjectURL(url);
        resolve(data);
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했습니다')); };
    img.src = url;
  });
}
async function handlePhoto(file) {
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    toast('이미지 파일만 보낼 수 있어요');
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    toast('15MB 이하의 사진을 선택해 주세요');
    return;
  }
  toast('사진을 준비하는 중...');
  try {
    const data = await compressImage(file);
    addMessage({ type: 'image', text: '사진을 보냈어요', image: data });
    toast('사진을 보냈어요');
  } catch (e) {
    toast('사진을 보내지 못했어요');
  }
}

/* ───────── 개인 코너 ───────── */
function openCorner(memberId) {
  const member = findMember(memberId);
  if (!member) return;
  activeCornerId = memberId;
  $('#cornerTitle').textContent = member.name + ' · 개인 코너';
  $('#cornerName').textContent = member.name;
  $('#cornerBadge').textContent = member.badge || '개인 코너';
  $('#cornerAvatar').innerHTML = avatarHTML(member, '');
  const note = notesFor(memberId);
  $('#cornerMemo').value = note.memo || '';
  renderCornerList();
  openSheet('cornerSheet');
}
function renderCornerList() {
  if (!activeCornerId) return;
  const note = notesFor(activeCornerId);
  renderCheckList($('#cornerList'), note.items, 'corner', '아직 체크리스트가 없어요. 하나 추가해 보세요.');
  const live = note.items.filter(i => !i.deleted);
  $('#cornerCount').textContent = live.length ? `${live.filter(i => i.done).length}/${live.length} 완료` : '';
}
const commitCornerMemo = debounce(() => { commit(); }, 400);

/* ───────── 구성원 편집 ───────── */
function openMemberEditor(memberId) {
  editingMemberId = memberId || null;
  const m = memberId ? findMember(memberId) : null;
  $('#memberTitle').textContent = m ? '구성원 편집' : '구성원 추가';
  $('#mName').value = m ? m.name : '';
  $('#mBadge').value = m ? (m.badge || '') : '개인 코너';
  $('#mDesc').value = m ? (m.desc || '') : '';
  $('#mAvatar').value = m ? (m.avatar || '') : '';
  $('#mLink').value = m ? (m.link || '') : '';
  editingAvatar = m ? (m.avatar || '🙂') : '🙂';
  editingTone = m ? (m.tone || 'purple') : 'purple';
  $('#deleteMemberBtn').classList.toggle('hidden', !m);
  syncMemberPickers();
  openSheet('memberSheet');
}
function syncMemberPickers() {
  $$('#avatarPicker .avatar-opt').forEach(b => {
    b.classList.toggle('is-selected', b.dataset.avatar === editingAvatar);
  });
  $$('#toneRow .tone-dot').forEach(b => {
    b.classList.toggle('is-selected', b.dataset.tone === editingTone);
  });
}
function saveMember() {
  const name = $('#mName').value.trim();
  if (!name) { toast('이름을 입력해 주세요'); $('#mName').focus(); return; }
  const avatarInput = $('#mAvatar').value.trim();
  const data = {
    name: name,
    badge: $('#mBadge').value.trim() || '구성원',
    desc: $('#mDesc').value.trim(),
    avatar: avatarInput || editingAvatar || '🙂',
    link: safeLink($('#mLink').value),
    tone: editingTone,
    updatedAt: Date.now()
  };
  if (editingMemberId) {
    const m = findMember(editingMemberId);
    if (m) Object.assign(m, data);
  } else {
    state.members.push(Object.assign({
      id: uid('m'),
      action: 'corner',
      deleted: false
    }, data));
  }
  commit();
  closeSheet('memberSheet');
  toast(editingMemberId ? '카드를 수정했어요' : '구성원을 추가했어요');
}
function deleteMember() {
  const m = editingMemberId ? findMember(editingMemberId) : null;
  if (!m) return;
  if (!window.confirm(`'${m.name}' 카드를 삭제할까요?\n대화 기록과 메모는 그대로 남습니다.`)) return;
  m.deleted = true;
  m.updatedAt = Date.now();
  if (speakerId === m.id) {
    const next = liveMembers()[0];
    speakerId = next ? next.id : 'guest';
    persistSettings();
  }
  commit();
  closeSheet('memberSheet');
  toast('카드를 삭제했어요');
}

/* ───────── 리스트 토글 / 삭제 ───────── */
function listArray(listName) {
  if (listName === 'notices' || listName === 'todos') return state.office[listName];
  if (listName === 'corner' && activeCornerId) return notesFor(activeCornerId).items;
  return null;
}
function markListUpdate(listName) {
  if (listName === 'corner' && activeCornerId) {
    notesFor(activeCornerId).updatedAt = Date.now();
  }
}
function toggleItem(listName, id) {
  const arr = listArray(listName);
  if (!arr) return;
  const it = arr.find(x => x.id === id);
  if (!it) return;
  it.done = !it.done;
  it.updatedAt = Date.now();
  markListUpdate(listName);
  commit();
}
function deleteItem(listName, id) {
  const arr = listArray(listName);
  if (!arr) return;
  const it = arr.find(x => x.id === id);
  if (!it) return;
  it.deleted = true;
  it.updatedAt = Date.now();
  markListUpdate(listName);
  commit();
}
function addListItem(listName, text) {
  const arr = listArray(listName);
  if (!arr) return;
  arr.push({ id: uid('item'), text: text, done: false, updatedAt: Date.now(), deleted: false });
  markListUpdate(listName);
  commit();
}

/* ───────── 설정 시트 ───────── */
function openSettings() {
  selectedMode = settings.mode;
  $('#firebaseUrl').value = settings.firebaseUrl || '';
  $('#supabaseUrl').value = settings.supabaseUrl || '';
  $('#supabaseKey').value = settings.supabaseKey || '';
  $('#testResult').textContent = '';
  $('#testResult').className = 'test-result';
  $('#currentModeName').textContent = settings.mode === 'local' ? '로컬 모드' : settings.mode === 'firebase' ? 'Firebase' : 'Supabase';
  applyModeUI();
  openSheet('settingsSheet');
}
function applyModeUI() {
  $$('#modeList .mode-card').forEach(card => {
    const on = card.dataset.mode === selectedMode;
    card.classList.toggle('is-selected', on);
    const radio = card.querySelector('input');
    if (radio) radio.checked = on;
  });
  $('#firebaseCfg').classList.toggle('hidden', selectedMode !== 'firebase');
  $('#supabaseCfg').classList.toggle('hidden', selectedMode !== 'supabase');
}
function normFirebase(value) {
  let v = (value || '').trim().replace(/\/+$/, '');
  if (!v) return '';
  v = v.replace(/\/state\.json$/i, '');
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  return v;
}
function normSupabase(value) {
  let v = (value || '').trim().replace(/\/+$/, '');
  if (!v) return '';
  v = v.replace(/\/rest\/v1.*$/i, '');
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  return v;
}
function readCfgFromForm() {
  return {
    mode: selectedMode,
    firebaseUrl: normFirebase($('#firebaseUrl').value),
    supabaseUrl: normSupabase($('#supabaseUrl').value),
    supabaseKey: $('#supabaseKey').value.trim()
  };
}
async function testConnection() {
  const out = $('#testResult');
  const cfg = readCfgFromForm();
  if (cfg.mode === 'local') {
    out.className = 'test-result ok';
    out.textContent = '로컬 모드는 바로 사용할 수 있어요';
    return;
  }
  out.className = 'test-result';
  out.textContent = '확인 중...';
  $('#testBtn').disabled = true;
  try {
    const message = await Cloud.test(cfg);
    out.className = 'test-result ok';
    out.textContent = '✓ ' + message;
  } catch (err) {
    out.className = 'test-result fail';
    out.textContent = '✕ ' + (err && err.message ? err.message : '연결 실패');
  } finally {
    $('#testBtn').disabled = false;
  }
}
function saveSettings() {
  const cfg = readCfgFromForm();
  if (cfg.mode === 'firebase' && !cfg.firebaseUrl) { toast('Firebase URL을 입력해 주세요'); return; }
  if (cfg.mode === 'supabase' && (!cfg.supabaseUrl || !cfg.supabaseKey)) { toast('Supabase URL과 anon key를 입력해 주세요'); return; }
  settings.mode = cfg.mode;
  settings.firebaseUrl = cfg.firebaseUrl;
  settings.supabaseUrl = cfg.supabaseUrl;
  settings.supabaseKey = cfg.supabaseKey;
  persistSettings();
  syncError = null;
  closeSheet('settingsSheet');
  updateSyncBadge();
  broadcastLocal();
  if (settings.mode === 'local') {
    toast('로컬 모드로 저장했어요');
  } else {
    toast('연결을 확인하는 중...');
    syncNow().then(() => {
      if (syncError) toast('연결하지 못했어요: ' + syncError);
      else toast('실시간 동기화를 시작했어요');
    });
  }
}

/* ───────── 시트 공통 ───────── */
function openSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.setAttribute('aria-hidden', 'false');
  document.body.classList.add('locked');
}
function closeSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.setAttribute('aria-hidden', 'true');
  if (!$$('.overlay:not(.hidden)').length) document.body.classList.remove('locked');
}

/* ───────── 토스트 ───────── */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ───────── 이벤트 ───────── */
function bindEvents() {
  // 탭
  $$('.tab').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.addEventListener('click', event => {
    const back = event.target.closest('.ghost-back');
    if (back) switchTab(back.dataset.tab);
  });

  // 카드 그리드
  $('#memberGrid').addEventListener('click', event => {
    const add = event.target.closest('#addMemberCard');
    if (add) { openMemberEditor(null); return; }
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const id = target.dataset.id;
    const member = findMember(id);
    if (!member) return;
    if (target.dataset.action === 'edit') { openMemberEditor(id); return; }
    if (member.action === 'office') { switchTab('office'); return; }
    if (member.link) { window.open(member.link, '_blank', 'noopener'); return; }
    openCorner(id);
  });

  // 말하는 사람
  $('#speakerChips').addEventListener('click', event => {
    const chip = event.target.closest('[data-speaker]');
    if (!chip) return;
    speakerId = chip.dataset.speaker;
    persistSettings();
    renderSpeakers();
    renderMessages();
  });

  // 채팅
  $('#chatForm').addEventListener('submit', event => { event.preventDefault(); sendText(); });
  $('#locBtn').addEventListener('click', shareLocation);
  $('#photoBtn').addEventListener('click', pickPhoto);
  $('#photoInput').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];
    if (file) handlePhoto(file);
  });

  // 알람 / 설정
  $('#alarmBtn').addEventListener('click', toggleAlarm);
  $('#settingsBtn').addEventListener('click', openSettings);
  $$('#modeList .mode-card').forEach(card => {
    card.addEventListener('click', () => { selectedMode = card.dataset.mode; applyModeUI(); });
  });
  $('#testBtn').addEventListener('click', testConnection);
  $('#saveSettingsBtn').addEventListener('click', saveSettings);

  // 구성원 편집
  $('#avatarPicker').addEventListener('click', event => {
    const btn = event.target.closest('[data-avatar]');
    if (!btn) return;
    editingAvatar = btn.dataset.avatar;
    $('#mAvatar').value = btn.dataset.avatar;
    syncMemberPickers();
  });
  $('#toneRow').addEventListener('click', event => {
    const btn = event.target.closest('[data-tone]');
    if (!btn) return;
    editingTone = btn.dataset.tone;
    syncMemberPickers();
  });
  $('#mAvatar').addEventListener('input', () => {
    editingAvatar = $('#mAvatar').value.trim() || '🙂';
    syncMemberPickers();
  });
  $('#saveMemberBtn').addEventListener('click', saveMember);
  $('#deleteMemberBtn').addEventListener('click', deleteMember);

  // 시트 닫기
  $$('[data-close]').forEach(btn => btn.addEventListener('click', () => closeSheet(btn.dataset.close)));
  $$('.overlay').forEach(overlay => {
    overlay.addEventListener('click', event => {
      if (event.target === overlay) closeSheet(overlay.id);
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = $$('.overlay:not(.hidden)').pop();
    if (open) closeSheet(open.id);
  });

  // AI 사무실 — 입력 즉시 state에 반영하고, 저장(렌더·동기화)은 살짝 모아서
  const commitOffice = debounce(() => { commit(); }, 400);
  $('#officeSummary').addEventListener('input', () => {
    state.office.summary = { text: $('#officeSummary').value, updatedAt: Date.now() };
    commitOffice();
  });
  $('#officeMemo').addEventListener('input', () => {
    state.office.memo = { text: $('#officeMemo').value, updatedAt: Date.now() };
    commitOffice();
  });
  $('#noticeForm').addEventListener('submit', event => {
    event.preventDefault();
    const input = $('#noticeInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addListItem('notices', text);
  });
  $('#todoForm').addEventListener('submit', event => {
    event.preventDefault();
    const input = $('#todoInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addListItem('todos', text);
  });

  // 개인 코너
  $('#cornerMemo').addEventListener('input', () => {
    if (!activeCornerId) return;
    const note = notesFor(activeCornerId);
    note.memo = $('#cornerMemo').value;
    note.updatedAt = Date.now();
    commitCornerMemo();
  });
  $('#cornerForm').addEventListener('submit', event => {
    event.preventDefault();
    const input = $('#cornerInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addListItem('corner', text);
  });

  // 체크리스트 토글 / 삭제 (위임)
  document.addEventListener('click', event => {
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) { toggleItem(toggle.dataset.toggle, toggle.dataset.id); return; }
    const del = event.target.closest('[data-del]');
    if (del) { deleteItem(del.dataset.del, del.dataset.id); }
  });

  window.addEventListener('online', () => { if (settings.mode !== 'local') syncNow(); });
}

/* ───────── 시작 ───────── */
function init() {
  // 저장된 알람이 켜져 있는데 권한이 없으면 꺼진 상태로 표시
  if (alarmOn && (!('Notification' in window) || Notification.permission !== 'granted')) {
    alarmOn = false;
  }
  ensureSpeaker();
  bindEvents();
  renderAll();
  updateSyncBadge();
  updateAlarmBtn();
  if (currentTab === 'office') renderOffice();

  if (settings.mode !== 'local') {
    syncNow();
  }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline 캐시는 없어도 동작 */ });
  }
}

document.addEventListener('DOMContentLoaded', init);
