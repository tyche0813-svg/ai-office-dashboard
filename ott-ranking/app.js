/* 오늘뭐볼까 · OTT 순위판 — vanilla, 외부 의존성 0 */
(() => {
  'use strict';

  const LS = {
    plats: 'ottRank.v1.platforms',
    cat: 'ottRank.v1.category',
    wish: 'ottRank.v1.wish',
    wishOnly: 'ottRank.v1.wishOnly'
  };
  const CATS = ['전체', '영화', '드라마', '예능'];
  const OTT = {
    netflix: { name: '넷플릭스', color: '#E50914', url: t => 'https://www.netflix.com/search?q=' + enc(t) },
    tving:   { name: '티빙',     color: '#FF153C', url: t => 'https://www.tving.com/search?keyword=' + enc(t) },
    coupang: { name: '쿠팡플레이', color: '#2D6BFF', url: t => 'https://www.coupangplay.com/search?keyword=' + enc(t) },
    wavve:   { name: '웨이브',   color: '#2E6BF6', url: t => 'https://www.wavve.com/search?searchWord=' + enc(t) },
    disney:  { name: '디즈니+',  color: '#3B6FE0', url: () => 'https://www.disneyplus.com/ko-kr' }
  };
  const enc = s => encodeURIComponent(s);

  const state = {
    data: null,
    items: [],
    plats: new Set(),
    cat: '전체',
    q: '',
    wishOnly: false,
    wish: new Set(),
    lastFocus: null
  };

  const $ = sel => document.querySelector(sel);
  const main = $('#main');
  const chipsEl = $('#platformChips');
  const tabsEl = $('#tabs');
  const qEl = $('#q');
  const qClear = $('#qClear');
  const wishChip = $('#wishChip');
  const wishCount = $('#wishCount');
  const sheet = $('#sheet');
  const sheetBody = $('#sheetBody');
  const backdrop = $('#sheetBackdrop');
  const PLAT_ORDER = ['netflix', 'tving', 'coupang', 'wavve', 'disney'];

  /* ── 저장소 ── */
  function read(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 사생활 모드 */ }
  }
  function saveState() {
    write(LS.plats, [...state.plats]);
    write(LS.cat, state.cat);
    write(LS.wish, [...state.wish]);
    write(LS.wishOnly, state.wishOnly);
  }

  /* ── 유틸 ── */
  const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function hexToRgb(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    const ch = i => Math.max(0, Math.min(255, Math.round(A[i] + (B[i] - A[i]) * t)));
    return '#' + [0, 1, 2].map(i => ch(i).toString(16).padStart(2, '0')).join('');
  }
  function lighten(hex, t) { return mix(hex, '#ffffff', t); }
  function darken(hex, t) { return mix(hex, '#05070b', t); }

  /* 플랫폼 대표색 = 첫 번째 시청 가능 OTT */
  function primaryColor(item) {
    const pid = (item.platforms && item.platforms.length)
      ? PLAT_ORDER.find(p => OTT[p].name === item.platforms[0]) || 'netflix'
      : 'netflix';
    return OTT[pid].color;
  }

  /* ── 포스터 아트워크 (외부 이미지 0, 순수 SVG) ── */
  function wrap(title, maxChars, maxLines) {
    const chars = [...title];
    const lines = [];
    let i = 0;
    while (i < chars.length && lines.length < maxLines) {
      let line = chars.slice(i, i + maxChars).join('');
      const rest = chars.slice(i + maxChars);
      if (rest.length && lines.length === maxLines - 1) line = line.slice(0, Math.max(1, maxChars - 1)) + '…';
      lines.push(line);
      i += maxChars;
    }
    return lines;
  }
  const PALETTE = ['#E50914', '#FF7A1A', '#2E6BF6', '#8B4DFF', '#0FAFA0', '#E23E8C', '#3F8F3F', '#C9A227'];
  function posterSVG(item, w, h, seed) {
    const plat = primaryColor(item);
    const hh = hash(item.id + (seed || ''));
    const base = PALETTE[hh % PALETTE.length];
    const a = darken(base, 0.56 + (hh % 5) / 60);
    const b = lighten(base, 0.05);
    const c = lighten(base, 0.26 + (hh % 4) / 55);
    const gid = 'g' + (seed || 'p') + hh.toString(36);
    const glyph = [...item.title][0] || '·';
    const lines = wrap(item.title, 8, 2);
    const meta = [item.genre || item.category, item.year].filter(Boolean).join(' · ');
    const vw = 100, vh = Math.round(100 * h / w);
    const artH = vh - 34;
    const rot = (hh % 22) - 11;
    return `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(item.title)} 포스터">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/>
        </linearGradient>
        <linearGradient id="${gid}s" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(4,6,10,0)"/><stop offset="1" stop-color="rgba(4,6,10,.94)"/>
        </linearGradient>
      </defs>
      <rect width="${vw}" height="${vh}" fill="url(#${gid})"/>
      <rect x="0" y="0" width="${vw}" height="3" fill="${plat}"/>
      <g opacity=".5" transform="rotate(${rot} ${vw / 2} ${artH / 2})">
        <circle cx="${vw * 0.78}" cy="${artH * 0.26}" r="${vw * 0.34}" fill="rgba(255,255,255,.16)"/>
        <circle cx="${vw * 0.22}" cy="${artH * 0.72}" r="${vw * 0.26}" fill="rgba(0,0,0,.18)"/>
        <path d="M0 ${artH * 0.86} L${vw} ${artH * 0.5} L${vw} ${artH * 0.56} L0 ${artH * 0.92} Z" fill="rgba(255,255,255,.10)"/>
      </g>
      <g opacity=".12">
        ${[0, 1, 2, 3].map(i => `<rect x="${8 + i * 6}" y="8" width="${i === 0 ? 3 : 2}" height="${artH * 0.34}" rx="1" fill="#fff"/>`).join('')}
      </g>
      <text x="${vw * 0.5}" y="${artH * 0.66}" text-anchor="middle" font-family="system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif"
        font-size="${artH * 0.52}" font-weight="800" fill="rgba(255,255,255,.22)">${esc(glyph)}</text>
      <rect x="0" y="${artH - 12}" width="${vw}" height="46" fill="url(#${gid}s)"/>
      ${lines.map((ln, i) => `<text x="7" y="${artH + 5 + i * 11}" font-family="system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif"
        font-size="9" font-weight="800" fill="#fff" opacity=".96">${esc(ln)}</text>`).join('')}
      <text x="7" y="${vh - 6}" font-family="system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif"
        font-size="6.6" font-weight="600" fill="rgba(255,255,255,.66)">${esc(meta)}</text>
    </svg>`;
  }

  /* ── 실제 포스터 (TMDB) ── */
  /* poster 값이 있으면 SVG 아트워크 위에 실제 포스터를 겹쳐 그린다.
     네트워크·핫링크 차단·오프라인으로 로드에 실패하면 onerror에서 즉시 감춰
     아래에 깔린 SVG 아트워크가 그대로 보이게 한다(깨진 이미지 아이콘 노출 없음). */
  function posterHTML(item, w, h, seed, eager) {
    const art = posterSVG(item, w, h, seed);
    const url = item && item.poster;
    if (!url) return art;
    return art.replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"') + `<img class="poster-img" src="${esc(url)}" alt="${esc(item.title)} 포스터" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null;this.style.display='none'">`;
  }

  /* ── 플랫폼 배지 ── */
  function platBadges(item) {
    return (item.platforms || []).map(name => {
      const pid = PLAT_ORDER.find(p => OTT[p].name === name);
      const color = pid ? OTT[pid].color : '#7b8798';
      return `<span class="pbadge"><span class="pdot" style="background:${color}"></span>${esc(name)}</span>`;
    }).join('');
  }
  function rankOf(item, pid) {
    if (item.ranks && item.ranks[pid]) return { n: item.ranks[pid], chart: false };
    if (item.chart && item.chart.platform === pid && state.cat === '영화') {
      return { n: item.chart.rank, chart: true };
    }
    return null;
  }
  function bestRank(item) {
    const vals = Object.values(item.ranks || {});
    if (vals.length) return Math.min(...vals);
    if (item.chart) return item.chart.rank + 100;
    return 999;
  }

  /* ── 카드 ── */
  function cardHTML(item, pid) {
    const r = pid ? rankOf(item, pid) : null;
    const rank = r ? `<span class="rank-badge ${r.chart ? 'chart' : (r.n <= 3 ? 'top' : '')}">${r.chart ? '영화' + r.n : r.n}</span>` : '';
    const wished = state.wish.has(item.id);
    const genre = item.genre && item.genre !== item.category ? item.genre : '';
    return `<div class="card" role="button" tabindex="0" data-id="${esc(item.id)}" aria-label="${esc(item.title)} 상세 보기">
      <div class="poster">${rank}${posterHTML(item, 82, 116, 'c')}</div>
      <div class="info">
        <div class="t">${esc(item.title)}</div>
        <div class="m"><span class="tag cat">${esc(item.category)}</span>${genre ? `<span>${esc(genre)}</span>` : ''}<span style="color:var(--tx-faint)">·</span><span>${esc(item.year)}</span>${item.season ? `<span class="tag">${esc(item.season)}</span>` : ''}</div>
        <div class="s">${esc(item.summary)}</div>
        <div class="bot">${platBadges(item)}</div>
      </div>
      <button class="wish-btn" type="button" data-wish="${esc(item.id)}" aria-pressed="${wished}" aria-label="${esc(item.title)} 찜하기">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 3C19.5 15.4 12 20 12 20z"/></svg>
      </button>
    </div>`;
  }

  /* ── 필터 ── */
  function matchesQuery(item, q) {
    if (!q) return true;
    const hay = norm([item.title, (item.cast || []).join(' '), item.genre, item.category,
      (item.platforms || []).join(' '), item.year, item.summary].join(' '));
    return norm(q).split(/\s+/).filter(Boolean).every(tok => hay.includes(tok));
  }
  function visibleItems() {
    return state.items.filter(it => {
      if (state.wishOnly && !state.wish.has(it.id)) return false;
      if (state.cat !== '전체' && it.category !== state.cat) return false;
      if (!matchesQuery(it, state.q)) return false;
      return true;
    });
  }
  function hasVisibleRank(item) {
    if (state.q || state.wishOnly) return true;
    return PLAT_ORDER.some(p => state.plats.has(p) && rankOf(item, p));
  }

  /* ── 렌더 ── */
  function renderChips() {
    const allOn = state.plats.size === PLAT_ORDER.length;
    let html = `<button class="chip all" type="button" data-all="1" aria-pressed="${allOn}">
      <span class="pip" style="background:linear-gradient(135deg,#ff5470,#ffb457)"></span>전체 보기</button>`;
    html += PLAT_ORDER.map(pid => {
      const on = state.plats.has(pid);
      return `<button class="chip" type="button" data-plat="${pid}" aria-pressed="${on}">
        <span class="pip" style="background:${OTT[pid].color}"></span>${OTT[pid].name}</button>`;
    }).join('');
    chipsEl.innerHTML = html;
  }
  function renderTabs() {
    tabsEl.innerHTML = CATS.map(c =>
      `<button class="tab" type="button" role="tab" data-cat="${c}" aria-selected="${state.cat === c}">${c}</button>`
    ).join('');
  }
  function renderWishState() {
    wishCount.textContent = String(state.wish.size);
    wishChip.setAttribute('aria-pressed', String(state.wishOnly));
  }

  function sectionHTML(pid, list) {
    if (!list.length) return '';
    const unified = list.filter(i => !rankOf(i, pid).chart).map(i => rankOf(i, pid).n);
    const charted = list.length - unified.length;
    const min = unified.length ? Math.min(...unified) : 0;
    const max = unified.length ? Math.max(...unified) : 0;
    const range = unified.length ? `${min}–${max}위${charted ? ' + 영화차트' : ''}` : '영화 차트';
    return `<section class="section">
      <div class="section-head">
        <h2 class="plat-line"><span class="pdot" style="width:9px;height:9px;border-radius:50%;background:${OTT[pid].color};display:inline-block"></span>${OTT[pid].name}</h2>
        <span class="cnt">${list.length}편</span>
        <span class="range">${range}</span>
      </div>
      <div class="grid">${list.map(it => cardHTML(it, pid)).join('')}</div>
    </section>`;
  }

  function render() {
    const items = visibleItems();
    renderWishState();
    if (!state.data) return;

    if (!items.length) {
      main.innerHTML = `<div class="empty"><span class="emoji">🍿</span>
        <p>조건에 맞는 작품이 없어요</p>
        <p class="hint">${state.wishOnly ? '찜한 작품이 아직 없습니다. 카드의 하트를 눌러 담아보세요.' : '다른 OTT를 켜거나 검색어를 바꿔보세요.'}</p></div>`;
      return;
    }

    if (state.q || state.wishOnly) {
      const sorted = items.slice().sort((a, b) => bestRank(a) - bestRank(b));
      const head = state.q
        ? `‘${esc(state.q)}’ 검색 결과 <span class="cnt">${sorted.length}편</span>`
        : `찜한 작품 <span class="cnt">${sorted.length}편</span>`;
      main.innerHTML = `<section class="section">
        <div class="section-head"><h2>${head}</h2></div>
        <div class="grid">${sorted.map(it => cardHTML(it, null)).join('')}</div>
      </section>`;
      return;
    }

    const html = PLAT_ORDER.filter(p => state.plats.has(p)).map(pid => {
      const list = items.filter(it => rankOf(it, pid))
        .sort((a, b) => {
          const ra = rankOf(a, pid), rb = rankOf(b, pid);
          return (ra.chart ? 1 : 0) - (rb.chart ? 1 : 0) || ra.n - rb.n;
        });
      return sectionHTML(pid, list);
    }).join('');

    main.innerHTML = html || `<div class="empty"><span class="emoji">🎬</span><p>이 조건에 해당하는 순위가 없어요</p>
      <p class="hint">다른 카테고리나 OTT를 골라보세요.</p></div>`;
  }

  /* ── 상세 시트 ── */
  function openSheet(item) {
    const ranks = PLAT_ORDER.filter(p => item.ranks && item.ranks[p])
      .map(p => `<span class="rl"><span class="pdot" style="width:7px;height:7px;border-radius:50%;background:${OTT[p].color};display:inline-block"></span>${OTT[p].name} <b>${item.ranks[p]}위</b></span>`).join('');
    const chartLine = item.chart
      ? `<span class="rl">${OTT[item.chart.platform].name} 영화 차트 <b>${item.chart.rank}위</b></span>` : '';
    const plats = (item.platforms || []).map(name => {
      const pid = PLAT_ORDER.find(p => OTT[p].name === name);
      const color = pid ? OTT[pid].color : '#7b8798';
      const href = pid ? OTT[pid].url(item.title) : '#';
      return `<a class="d-plat" href="${href}" target="_blank" rel="noopener">
        <span class="pdot" style="background:${color}"></span>${esc(name)}에서 찾기<span class="go">↗</span></a>`;
    }).join('');
    const wished = state.wish.has(item.id);
    const yt = 'https://www.youtube.com/results?search_query=' + enc(item.title + ' 예고편 리뷰');
    const metaBits = [item.category, item.genre, item.year, item.season].filter(Boolean);

    sheetBody.innerHTML = `
      <div class="d-head">
        <div class="d-poster">${posterHTML(item, 96, 136, 'd', true)}</div>
        <div class="d-txt">
          <h2 id="sheetTitle">${esc(item.title)}</h2>
          <div class="d-meta">${metaBits.map((m, i) => `${i ? '<span style="color:var(--tx-faint)">·</span>' : ''}<span>${esc(m)}</span>`).join('')}</div>
          <div class="d-cast">${(item.cast && item.cast.length) ? `<b>출연</b> ${esc(item.cast.join(', '))}` : '<span style="color:var(--tx-faint)">출연 정보 없음</span>'}</div>
        </div>
      </div>
      ${(ranks || chartLine) ? `<div class="d-rankline">${ranks}${chartLine}</div>` : ''}
      <p class="d-sum">${esc(item.summary)}</p>
      <h3 class="d-h">시청 가능한 OTT</h3>
      <div class="d-plats">${plats || '<span class="d-cast">확인된 OTT 정보 없음</span>'}</div>
      <div class="d-actions" style="margin-top:16px">
        <a class="btn yt" href="${yt}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor" opacity=".9"/><path d="M10 9l5.5 3L10 15z" fill="#1a0b0e"/></svg>
          유튜브 예고편·리뷰</a>
        <button class="btn wish" type="button" data-wish="${esc(item.id)}" aria-pressed="${wished}">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 3C19.5 15.4 12 20 12 20z" fill="${wished ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          <span>${wished ? '찜한 작품' : '찜하기'}</span></button>
      </div>
      <p class="d-foot">순위·정보 기준 2026.12.04 · 출처 ott raon 집계(넷플릭스 공식 TOP10 등 공개 지표). OTT 링크는 각 서비스의 검색 결과로 이동합니다.</p>`;

    state.lastFocus = document.activeElement;
    backdrop.hidden = false;
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    sheet.scrollTop = 0;
    $('#sheetClose').focus({ preventScroll: true });
  }
  function closeSheet() {
    sheet.hidden = true;
    backdrop.hidden = true;
    document.body.style.overflow = '';
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus({ preventScroll: true });
  }
  const sheetOpen = () => !sheet.hidden;

  /* ── 찜 토글 ── */
  function toggleWish(id) {
    if (!id) return;
    if (state.wish.has(id)) state.wish.delete(id); else state.wish.add(id);
    saveState();
    document.querySelectorAll(`[data-wish="${CSS.escape(id)}"]`).forEach(el => {
      el.setAttribute('aria-pressed', String(state.wish.has(id)));
      if (el.classList.contains('btn')) {
        const span = el.querySelector('span');
        if (span) span.textContent = state.wish.has(id) ? '찜한 작품' : '찜하기';
        const path = el.querySelector('path');
        if (path) path.setAttribute('fill', state.wish.has(id) ? 'currentColor' : 'none');
      }
    });
    if (state.wishOnly || !sheetOpen()) render();
    else renderWishState();
  }

  /* ── 이벤트 ── */
  chipsEl.addEventListener('click', e => {
    const all = e.target.closest('[data-all]');
    const chip = e.target.closest('[data-plat]');
    if (all) {
      state.plats = new Set(PLAT_ORDER);
    } else if (chip) {
      const pid = chip.dataset.plat;
      if (state.plats.has(pid)) state.plats.delete(pid); else state.plats.add(pid);
      if (state.plats.size === 0) state.plats = new Set(PLAT_ORDER); // 전부 끄면 전체로 복귀
    } else return;
    saveState(); renderChips(); render();
  });

  tabsEl.addEventListener('click', e => {
    const tab = e.target.closest('[data-cat]');
    if (!tab) return;
    state.cat = tab.dataset.cat;
    saveState(); renderTabs(); render();
  });

  wishChip.addEventListener('click', () => {
    state.wishOnly = !state.wishOnly;
    if (state.wishOnly && state.q) { state.q = ''; qEl.value = ''; qClear.hidden = true; }
    saveState(); render();
  });

  let t = null;
  qEl.addEventListener('input', () => {
    const v = qEl.value.trim();
    qClear.hidden = v === '';
    clearTimeout(t);
    t = setTimeout(() => {
      state.q = v;
      if (v) state.wishOnly = false;
      render();
    }, 90);
  });
  qClear.addEventListener('click', () => {
    qEl.value = ''; state.q = ''; qClear.hidden = true; qEl.focus(); render();
  });

  main.addEventListener('click', e => {
    const wishEl = e.target.closest('[data-wish]');
    if (wishEl) { e.preventDefault(); e.stopPropagation(); toggleWish(wishEl.dataset.wish); return; }
    const card = e.target.closest('.card');
    if (card) {
      const item = state.items.find(i => i.id === card.dataset.id);
      if (item) openSheet(item);
    }
  });
  main.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const wishEl = e.target.closest('[data-wish]');
    if (wishEl) { e.preventDefault(); toggleWish(wishEl.dataset.wish); return; }
    const card = e.target.closest('.card');
    if (card) {
      e.preventDefault();
      const item = state.items.find(i => i.id === card.dataset.id);
      if (item) openSheet(item);
    }
  });

  sheetBody.addEventListener('click', e => {
    const w = e.target.closest('[data-wish]');
    if (w) { toggleWish(w.dataset.wish); }
  });
  $('#sheetClose').addEventListener('click', closeSheet);
  backdrop.addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });

  /* ── 시작 ── */
  function hydrateState() {
    const savedPlats = read(LS.plats, null);
    state.plats = (Array.isArray(savedPlats) && savedPlats.length)
      ? new Set(savedPlats.filter(p => PLAT_ORDER.includes(p)))
      : new Set(PLAT_ORDER);
    if (!state.plats.size) state.plats = new Set(PLAT_ORDER);
    const savedCat = read(LS.cat, '전체');
    state.cat = CATS.includes(savedCat) ? savedCat : '전체';
    state.wish = new Set((read(LS.wish, []) || []).filter(x => typeof x === 'string'));
    state.wishOnly = read(LS.wishOnly, false) === true;
  }

  async function boot() {
    hydrateState();
    renderChips(); renderTabs(); renderWishState();
    try {
      const res = await fetch('./data/rankings.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      state.data = data;
      state.items = data.items || [];
      if (data.asOf) $('#asOf').textContent = data.asOf;
      render();
    } catch (err) {
      main.innerHTML = `<div class="empty"><span class="emoji">📡</span><p>순위 데이터를 불러오지 못했어요</p>
        <p class="hint">잠시 뒤 다시 시도해 주세요. (${esc(err.message)})</p></div>`;
    }
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  boot();

  // 진단용: 화면에서 난 오류를 모아 둠(사용자 UI에는 영향 없음)
  window.__ottErrors = [];
  addEventListener('error', e => window.__ottErrors.push(String(e.message)));
  addEventListener('unhandledrejection', e => window.__ottErrors.push('rejection: ' + String(e.reason)));
})();
