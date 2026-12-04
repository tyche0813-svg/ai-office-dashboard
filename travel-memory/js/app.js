/* app.js — 트립볼트 화면 로직
   · 장소 메뉴 + 자연어 시기 검색 + 사진/동영상 업로드(EXIF) + 라이트박스 + Google Drive 준비 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DEFAULT_TRIPS = [
    { id: 'trip-jeju', name: '제주도', emoji: '🍊', color: '#f08a3c', order: 1 },
    { id: 'trip-tokyo', name: '도쿄', emoji: '🗼', color: '#6b7bd6', order: 2 },
    { id: 'trip-gangneung', name: '강릉', emoji: '🌊', color: '#3f8fa8', order: 3 },
    { id: 'trip-busan', name: '부산', emoji: '🎡', color: '#e2603c', order: 4 }
  ];
  var EMOJIS = ['📍', '🍊', '🗼', '🌊', '⛰️', '🏙️', '🚞', '🌴', '🎡', '🏝️', '🗻', '🌸', '🍜', '🏰'];

  /* EXIF GPS 로 장소를 추천할 때 쓰는 대략적 중심점 */
  var GEO_ANCHORS = [
    { name: '제주도', lat: 33.4996, lon: 126.5312, r: 70 },
    { name: '서울', lat: 37.5665, lon: 126.9780, r: 45 },
    { name: '부산', lat: 35.1796, lon: 129.0756, r: 40 },
    { name: '강릉', lat: 37.7519, lon: 128.8761, r: 35 },
    { name: '속초', lat: 38.2070, lon: 128.5918, r: 30 },
    { name: '여수', lat: 34.7604, lon: 127.6622, r: 30 },
    { name: '경주', lat: 35.8562, lon: 129.2247, r: 30 },
    { name: '전주', lat: 35.8242, lon: 127.1480, r: 25 },
    { name: '대구', lat: 35.8714, lon: 128.6014, r: 30 },
    { name: '도쿄', lat: 35.6812, lon: 139.7671, r: 90 },
    { name: '오사카', lat: 34.6937, lon: 135.5023, r: 60 },
    { name: '후쿠오카', lat: 33.5904, lon: 130.4017, r: 45 }
  ];

  var state = {
    trips: [],
    items: [],
    trip: 'all',
    query: '',
    parsed: null,
    settings: { hideSamples: false, clientId: '', seeded: false },
    pendingFiles: [],
    pendingPlaceId: '',
    lbList: [],
    lbIndex: 0,
    searchTimer: null,
    memoTimer: null
  };

  /* ── 작은 도우미들 ───────────────────────────── */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function pad(n) { return ('0' + n).slice(-2); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function tripById(id) {
    for (var i = 0; i < state.trips.length; i++) if (state.trips[i].id === id) return state.trips[i];
    return null;
  }
  function tripName(id) { var t = tripById(id); return t ? t.name : '기타'; }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '날짜 없음';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function fmtMonth(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '날짜 없음';
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
  }
  /* <input type="date"> 에 넣을 지역 날짜 (UTC 로 바꾸면 하루씩 밀린다) */
  function localDateValue(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function ymKey(d) { return d.getFullYear() + pad(d.getMonth() + 1); }
  function bytes(n) {
    if (!n) return '0 B';
    var u = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(n) / Math.log(1024));
    i = Math.min(i, u.length - 1);
    return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
  }
  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, ms || 2600);
  }

  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function suggestPlace(gps) {
    if (!gps) return null;
    var best = null;
    for (var i = 0; i < GEO_ANCHORS.length; i++) {
      var a = GEO_ANCHORS[i];
      var d = haversine(gps.lat, gps.lon, a.lat, a.lon);
      if (d <= a.r && (!best || d < best.d)) best = { name: a.name, d: d };
    }
    return best;
  }

  /* ── 저장 설정 ──────────────────────────────── */
  function saveSettings() { return TripDB.setMeta('settings', state.settings); }

  /* ── 썸네일 만들기 ──────────────────────────── */
  function thumbPlaceholder(kind) {
    var c = document.createElement('canvas');
    c.width = 480; c.height = 480;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 480, 480);
    g.addColorStop(0, kind === 'video' ? '#243243' : '#3a3f52');
    g.addColorStop(1, kind === 'video' ? '#131c27' : '#1b1f2c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 480, 480);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.font = '600 112px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kind === 'video' ? '▶' : '🖼', 240, 240);
    return c.toDataURL('image/jpeg', 0.7);
  }

  function imageThumb(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      var settled = false;
      function finish(data) {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(data);
      }
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var scale = Math.min(1, 720 / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * scale));
          c.height = Math.max(1, Math.round(h * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          finish(c.toDataURL('image/jpeg', 0.76));
        } catch (err) {
          finish(thumbPlaceholder('photo'));
        }
      };
      img.onerror = function () { finish(thumbPlaceholder('photo')); };
      img.src = url;
      setTimeout(function () { if (!settled) finish(thumbPlaceholder('photo')); }, 8000);
    });
  }

  function videoThumb(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      var settled = false;
      v.preload = 'metadata';
      v.muted = true;
      v.playsInline = true;
      v.src = url;
      function finish() {
        if (settled) return;
        settled = true;
        try {
          var w = v.videoWidth || 640;
          var h = v.videoHeight || 360;
          var scale = Math.min(1, 720 / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * scale));
          c.height = Math.max(1, Math.round(h * scale));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          var data = c.toDataURL('image/jpeg', 0.72);
          URL.revokeObjectURL(url);
          resolve(data);
        } catch (err) {
          URL.revokeObjectURL(url);
          resolve(thumbPlaceholder('video'));
        }
      }
      v.onloadeddata = function () {
        try { v.currentTime = Math.min(0.2, (v.duration || 1) / 3); } catch (err) { finish(); }
      };
      v.onseeked = finish;
      v.onerror = function () { settled = true; URL.revokeObjectURL(url); resolve(thumbPlaceholder('video')); };
      setTimeout(function () { if (!settled) finish(); }, 5000);
    });
  }

  function makeThumb(file, kind) {
    return kind === 'video' ? videoThumb(file) : imageThumb(file);
  }

  /* 장소 메뉴 순서: 기본 장소(제주도·도쿄·강릉·부산) → 사용자가 추가한 순서대로 */
  function normalizeTripOrder(trips) {
    var fixed = {};
    DEFAULT_TRIPS.forEach(function (t, i) { fixed[t.name] = i + 1; });
    var needsSave = false;
    var next = 100;
    var sorted = trips.slice().sort(function (a, b) {
      var ao = typeof a.order === 'number' ? a.order : 999;
      var bo = typeof b.order === 'number' ? b.order : 999;
      if (ao !== bo) return ao - bo;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
    sorted.forEach(function (t) {
      if (typeof t.order !== 'number') {
        t.order = fixed[t.name] || next++;
        needsSave = true;
      }
    });
    if (needsSave) {
      TripDB.putMany('trips', sorted);
      sorted.sort(function (a, b) { return a.order - b.order; });
    }
    return sorted;
  }

  /* ── 장소 ─────────────────────────────────── */
  function createTrip(name, emoji) {
    name = (name || '').trim();
    if (!name) return Promise.resolve(null);
    var existing = state.trips.filter(function (t) { return t.name === name; })[0];
    if (existing) return Promise.resolve(existing);
    var trip = {
      id: 'trip-' + uid(),
      name: name,
      emoji: emoji || '📍',
      color: '#1f6f6b',
      order: state.trips.reduce(function (m, t) { return Math.max(m, t.order || 0); }, 4) + 1,
      createdAt: new Date().toISOString()
    };
    return TripDB.put('trips', trip).then(function () {
      state.trips.push(trip);
      return trip;
    });
  }

  function countsFor(tripId) {
    var n = 0;
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      if (state.settings.hideSamples && it.isSample) continue;
      if (tripId !== 'all' && it.tripId !== tripId) continue;
      n++;
    }
    return n;
  }

  function renderPlaces() {
    var list = $('#placeList');
    var html = '';
    html += '<button type="button" class="place-chip' + (state.trip === 'all' ? ' is-on' : '') + '" data-trip="all" role="listitem">' +
      '<span class="emoji">🧳</span><span class="name">전체</span><span class="count">' + countsFor('all') + '</span></button>';
    state.trips.forEach(function (t) {
      html += '<button type="button" class="place-chip' + (state.trip === t.id ? ' is-on' : '') + '" data-trip="' + esc(t.id) + '" role="listitem">' +
        '<span class="emoji">' + esc(t.emoji || '📍') + '</span><span class="name">' + esc(t.name) + '</span>' +
        '<span class="count">' + countsFor(t.id) + '</span></button>';
    });
    list.innerHTML = html;
  }

  /* ── 화면 그리기 ───────────────────────────── */
  function visibleItems() {
    var hideSamples = !!state.settings.hideSamples;
    var list = state.items.filter(function (it) {
      if (hideSamples && it.isSample) return false;
      if (state.trip !== 'all' && it.tripId !== state.trip) return false;
      return DateSearch.matches(it, state.parsed, tripName(it.tripId));
    });
    list.sort(function (a, b) {
      return new Date(b.takenAt || b.addedAt || 0) - new Date(a.takenAt || a.addedAt || 0);
    });
    return list;
  }

  function renderResults() {
    state.parsed = DateSearch.parseQuery(state.query);
    var list = visibleItems();
    state.lbList = list;

    var title;
    if (state.trip === 'all') title = state.query ? '검색 결과' : '모든 추억';
    else {
      var t = tripById(state.trip);
      title = (t ? t.name : '') + ' 추억';
    }
    if (list.length === 0 && state.query && state.trip === 'all') title = '검색 결과';

    $('#resultTitle').textContent = title;

    var sub = list.length + '개의 추억';
    if (state.parsed.chips.length) sub += ' · ' + state.parsed.term;
    if (list.length) {
      var dates = list.map(function (i) { return new Date(i.takenAt || 0); }).filter(function (d) { return !isNaN(d.getTime()); });
      if (dates.length) {
        var min = new Date(Math.min.apply(null, dates));
        var max = new Date(Math.max.apply(null, dates));
        if (ymKey(min) === ymKey(max)) {
          sub += ' · ' + min.getFullYear() + '.' + pad(min.getMonth() + 1);
        } else {
          sub += ' · ' + min.getFullYear() + '.' + pad(min.getMonth() + 1) + ' ~ ' +
            max.getFullYear() + '.' + pad(max.getMonth() + 1);
        }
      }
    }
    $('#resultSub').textContent = sub;

    /* 해석 배지 */
    var chipsEl = $('#chips');
    if (state.parsed.chips.length) {
      var ch = '<span class="chip"><span class="chip-k">이렇게 찾았어요</span>' + esc(state.parsed.term) + '</span>';
      if (state.parsed.tokens.length) {
        ch += '<span class="chip"><span class="chip-k">키워드</span>' + esc(state.parsed.tokens.join(' ')) + '</span>';
      }
      ch += '<button type="button" class="chip chip-clear" id="chipClear">지우기</button>';
      chipsEl.innerHTML = ch;
      chipsEl.hidden = false;
      $('#chipClear').addEventListener('click', function () { resetSearch(); });
    } else {
      chipsEl.hidden = true;
      chipsEl.innerHTML = '';
    }

    /* 그리드 (월별 묶음) */
    var area = $('#gridArea');
    if (!list.length) {
      area.innerHTML = '';
      $('#empty').hidden = false;
      $('#emptyTitle').textContent = state.query || state.trip !== 'all'
        ? '아직 이 조건의 추억이 없어요' : '아직 추억이 없어요';
      $('#emptyText').textContent = state.query
        ? '‘' + state.query + '’에 맞는 추억을 찾지 못했어요. 다른 시기로 찾아보거나, 이 시기 사진을 올려 보세요.'
        : '여행 사진을 올리면 이곳에 쌓입니다.';
      return;
    }
    $('#empty').hidden = true;

    var html = '<div class="grid">';
    list.forEach(function (it) {
      var t = tripById(it.tripId);
      var emoji = t ? t.emoji : '📍';
      var tname = t ? t.name : '기타';
      html += '<div class="card" role="button" tabindex="0" data-id="' + esc(it.id) + '" aria-label="' + esc(tname + ' ' + fmtDate(it.takenAt)) + '">' +
        '<img src="' + it.thumb + '" alt="" loading="lazy" decoding="async">';
      if (it.kind === 'video') html += '<div class="play-badge"><span>▶</span></div>';
      html += '<div class="card-top">' +
        (it.kind === 'video' ? '<span class="badge">동영상</span>' : '') +
        (it.isSample ? '<span class="badge sample">샘플</span>' : '') +
        '</div>';
      html += '<div class="card-meta">' +
        '<div class="card-place">' + esc(emoji + ' ' + tname) + '</div>' +
        '<div class="card-date">' + esc(fmtDate(it.takenAt)) + '</div>' +
        (it.memo ? '<div class="card-memo">' + esc(it.memo) + '</div>' : '') +
        '</div></div>';
    });
    html += '</div>';
    area.innerHTML = html;

    $$('.card', area).forEach(function (card) {
      card.addEventListener('click', function () { openLightbox(card.getAttribute('data-id')); });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(card.getAttribute('data-id')); }
      });
    });
  }

  function renderMode() {
    var mode = TripDrive.mode();
    var badge = $('#modeBadge');
    var label = TripDrive.modeLabel();
    $('#modeBadgeText').textContent = label;
    badge.classList.toggle('is-connected', mode === 'connected');

    var card = $('#modeCard');
    card.classList.toggle('is-connected', mode === 'connected');
    if (mode === 'connected') {
      $('#modeCardTitle').textContent = '드라이브 백업 켜짐';
      $('#modeCardText').textContent = '인증되었습니다. TripVault 폴더로만 백업하며 다른 드라이브 파일은 보지 않습니다.';
    } else if (mode === 'ready') {
      $('#modeCardTitle').textContent = '드라이브 준비됨 (연결 전)';
      $('#modeCardText').textContent = 'Client ID 가 저장되어 있습니다. 아래 "드라이브 연결"을 누르면 구글 동의 화면이 열립니다.';
    } else {
      $('#modeCardTitle').textContent = '로컬 체험 모드';
      $('#modeCardText').textContent = '사진·동영상과 메모는 이 기기의 IndexedDB 에만 저장됩니다. 브라우저 데이터를 지우면 함께 사라지니, 구글 드라이브 백업을 켜 두면 안전합니다.';
    }

    var connected = mode === 'connected';
    $('#driveConnect').disabled = !TripDrive.isConfigured() || connected;
    $('#driveConnect').textContent = connected ? '연결됨' : '드라이브 연결';
    $('#driveSync').disabled = !connected;
    $('#driveOff').disabled = !connected;
    if ($('#clientIdInput') && document.activeElement !== $('#clientIdInput')) {
      $('#clientIdInput').value = state.settings.clientId || '';
    }
    $('#driveStatus').textContent = mode === 'connected'
      ? '연결됨 · 업로드는 앱이 만든 TripVault 폴더에만 저장됩니다.'
      : (TripDrive.isConfigured()
        ? 'Client ID 저장됨 · "드라이브 연결"을 눌러 구글 계정으로 인증하세요.'
        : 'Client ID 를 넣기 전에는 로컬 체험 모드로 동작합니다.');
  }

  function renderAll() {
    renderPlaces();
    renderResults();
    renderMode();
  }

  async function updateStorageLine() {
    var est = await TripDB.usage();
    var line = $('#storageLine');
    if (!line) return;
    if (est && est.quota) {
      line.textContent = '이 사이트 저장 공간 사용량: ' + bytes(est.usage) + ' / ' + bytes(est.quota) +
        ' (' + ((est.usage / est.quota) * 100).toFixed(1) + '%)';
    } else {
      line.textContent = '사진 ' + state.items.length + '건 · ' + bytes(state.items.reduce(function (s, i) { return s + (i.size || 0); }, 0));
    }
  }

  /* ── 검색 ─────────────────────────────────── */
  function setQuery(q) {
    state.query = q;
    $('#searchInput').value = q;
    $('#searchClear').hidden = !q;
    $$('#quickRow .quick').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-query') === q);
    });
    renderResults();
  }

  function resetSearch() {
    setQuery('');
    state.trip = 'all';
    renderPlaces();
    renderResults();
  }

  /* ── 라이트박스 ────────────────────────────── */
  async function openLightbox(id) {
    var idx = -1;
    for (var i = 0; i < state.lbList.length; i++) if (state.lbList[i].id === id) idx = i;
    if (idx === -1) return;
    state.lbIndex = idx;
    await showLightboxItem();
    $('#lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  async function showLightboxItem() {
    var item = state.lbList[state.lbIndex];
    if (!item) return;
    var blobRow = await TripDB.get('blobs', item.id);
    var stage = $('#lbStage');
    stage.innerHTML = '';
    var url = null;
    if (blobRow && blobRow.blob) {
      url = URL.createObjectURL(blobRow.blob);
      if (item.kind === 'video') {
        var v = document.createElement('video');
        v.src = url; v.controls = true; v.autoplay = true; v.playsInline = true;
        v.setAttribute('playsinline', '');
        stage.appendChild(v);
      } else {
        var img = document.createElement('img');
        img.src = url; img.alt = tripName(item.tripId) + ' ' + fmtDate(item.takenAt);
        stage.appendChild(img);
      }
    } else if (item.thumb) {
      var ph = document.createElement('img');
      ph.src = item.thumb; ph.alt = '';
      stage.appendChild(ph);
    }

    $('#lbPlace').textContent = (tripById(item.tripId) || {}).emoji + ' ' + tripName(item.tripId);
    $('#lbDate').textContent = fmtDate(item.takenAt) + ' · ' + (state.lbIndex + 1) + '/' + state.lbList.length;
    $('#lbDateInput').value = localDateValue(item.takenAt);
    var sel = $('#lbPlaceSelect');
    sel.innerHTML = state.trips.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === item.tripId ? ' selected' : '') + '>' + esc(t.emoji + ' ' + t.name) + '</option>';
    }).join('');
    $('#lbMemo').value = item.memo || '';
    var metaParts = [];
    if (item.exif && item.exif.camera) metaParts.push(item.exif.camera);
    if (item.exif && item.exif.gps) metaParts.push('GPS ' + item.exif.gps.lat.toFixed(4) + ', ' + item.exif.gps.lon.toFixed(4));
    metaParts.push(item.name || '');
    metaParts.push(bytes(item.size));
    if (item.isSample) metaParts.push('샘플 이미지');
    $('#lbMeta').textContent = metaParts.join(' · ');
    $('#lbDrive').textContent = item.driveFileId ? '☁️ 드라이브에 백업됨' : '이 기기에만 저장됨';
    $('#lbPrev').disabled = state.lbIndex === 0;
    $('#lbNext').disabled = state.lbIndex >= state.lbList.length - 1;

    // 이전 URL 정리
    if (showLightboxItem._url) URL.revokeObjectURL(showLightboxItem._url);
    showLightboxItem._url = url;
  }

  function syncLightboxIndex(id) {
    var idx = -1;
    for (var i = 0; i < state.lbList.length; i++) {
      if (state.lbList[i].id === id) { idx = i; break; }
    }
    if (idx === -1) { closeLightbox(); return false; }
    state.lbIndex = idx;
    $('#lbPrev').disabled = state.lbIndex === 0;
    $('#lbNext').disabled = state.lbIndex >= state.lbList.length - 1;
    return true;
  }

  function closeLightbox() {
    $('#lightbox').hidden = true;
    $('#lbStage').innerHTML = '';
    if (showLightboxItem._url) { URL.revokeObjectURL(showLightboxItem._url); showLightboxItem._url = null; }
    document.body.style.overflow = '';
  }

  async function patchItem(id, patch) {
    var item = state.items.filter(function (i) { return i.id === id; })[0];
    if (!item) return null;
    Object.assign(item, patch);
    await TripDB.put('items', item);
    return item;
  }

  /* ── 파일 올리기 ───────────────────────────── */
  function pickFiles() {
    var input = $('#fileInput');
    input.value = '';
    input.click();
  }

  async function handleFiles(files) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) {
      return /^image\//.test(f.type) || /^video\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif|mp4|mov|webm|m4v)$/i.test(f.name);
    });
    if (!list.length) { toast('사진이나 동영상 파일만 올릴 수 있어요.'); return; }
    state.pendingFiles = list;

    // 첫 사진의 EXIF 로 장소·날짜를 추정
    var suggestion = null;
    var exifInfo = null;
    for (var i = 0; i < list.length && i < 3; i++) {
      exifInfo = await ExifReader.read(list[i]);
      if (exifInfo && exifInfo.gps) {
        suggestion = suggestPlace(exifInfo.gps);
        if (suggestion) break;
      }
    }

    var summary = '<strong>' + list.length + '개</strong>의 파일을 담았어요.';
    summary += '<ul class="file-list">' + list.slice(0, 4).map(function (f) {
      return '<li>' + esc(f.name) + ' · ' + bytes(f.size) + '</li>';
    }).join('') + (list.length > 4 ? '<li>외 ' + (list.length - 4) + '개</li>' : '') + '</ul>';
    $('#fileSummary').innerHTML = summary;

    // 장소 선택지
    var currentTrip = state.trip !== 'all' ? tripById(state.trip) : null;
    var pickHtml = state.trips.map(function (t) {
      return '<button type="button" class="pick" data-pick="' + esc(t.id) + '">' + esc(t.emoji + ' ' + t.name) +
        (suggestion && suggestion.name === t.name ? '<span class="hint">GPS 추천</span>' : '') + '</button>';
    }).join('');
    $('#uploadPlacePicker').innerHTML = pickHtml;

    var defaultId = '';
    var defaultName = '';
    if (currentTrip) defaultId = currentTrip.id;
    else if (suggestion) {
      var matched = state.trips.filter(function (t) { return t.name === suggestion.name; })[0];
      if (matched) defaultId = matched.id;
      else defaultName = suggestion.name;
    }
    state.pendingPlaceId = defaultId;
    $('#uploadPlaceInput').value = defaultName;
    $('#uploadMemo').value = '';
    $('#placeHint').textContent = suggestion
      ? '사진의 GPS 를 보니 "' + suggestion.name + '" 근처에서 찍힌 것 같아요. 다르면 직접 골라 주세요.'
      : '사진의 GPS·촬영일을 보고 장소를 추천해 드려요. 직접 골라도 됩니다.';
    updatePickUI();
    $('#uploadProgress').hidden = true;
    $('#uploadConfirm').disabled = false;
    $('#uploadModal').hidden = false;
  }

  function updatePickUI() {
    $$('#uploadPlacePicker .pick').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-pick') === state.pendingPlaceId);
    });
  }

  async function confirmUpload() {
    var files = state.pendingFiles;
    if (!files.length) return;
    var newName = $('#uploadPlaceInput').value.trim();
    var trip = null;
    if (newName) {
      trip = await createTrip(newName);
    } else if (state.pendingPlaceId) {
      trip = tripById(state.pendingPlaceId);
    }
    if (!trip) { toast('여행 장소를 골라 주세요.'); return; }

    var memo = $('#uploadMemo').value.trim();
    var btn = $('#uploadConfirm');
    btn.disabled = true;
    $('#uploadProgress').hidden = false;
    var bar = $('#uploadProgressBar');
    var text = $('#uploadProgressText');
    var total = files.length;
    var saved = 0, failed = 0;

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      text.textContent = (i + 1) + ' / ' + total + ' 저장 중… ' + f.name;
      bar.style.width = Math.round((i / total) * 100) + '%';
      try {
        var kind = /^video\//.test(f.type) ? 'video' : 'photo';
        var exif = kind === 'photo' ? await ExifReader.read(f) : null;
        var takenAt = (exif && exif.takenAt) ? exif.takenAt : new Date(f.lastModified || Date.now()).toISOString();
        var thumb = await makeThumb(f, kind);
        var item = {
          id: 'i-' + uid(),
          tripId: trip.id,
          kind: kind,
          mime: f.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          name: f.name || (kind === 'video' ? 'video' : 'photo'),
          size: f.size || 0,
          takenAt: takenAt,
          addedAt: new Date().toISOString(),
          memo: memo,
          thumb: thumb,
          exif: exif ? { camera: exif.camera, gps: exif.gps } : null,
          isSample: false
        };
        await TripDB.put('items', item);
        await TripDB.put('blobs', { id: item.id, blob: f });
        state.items.push(item);
        saved++;
      } catch (err) {
        failed++;
      }
    }

    bar.style.width = '100%';
    text.textContent = saved + '개 저장 완료' + (failed ? ' · ' + failed + '개 실패' : '');
    await saveSettings();
    await reloadItems();
    $('#uploadModal').hidden = true;
    state.trip = trip.id;
    setQuery('');
    renderPlaces();
    renderResults();
    updateStorageLine();
    toast(saved + '개의 추억을 담았어요' + (failed ? ' (' + failed + '개는 저장하지 못했어요)' : ''));
  }

  /* ── 샘플 시드 ─────────────────────────────── */
  async function seedSamples() {
    var presets = Samples.list();
    var items = [];
    var blobs = [];
    for (var i = 0; i < presets.length; i++) {
      var p = presets[i];
      var trip = state.trips.filter(function (t) { return t.name === p.trip; })[0];
      if (!trip) trip = await createTrip(p.trip);
      var blob = await Samples.render(p.scene, p.seed, p.date);
      var thumb = await imageThumb(blob);
      var id = 'sample-' + i;
      items.push({
        id: id,
        tripId: trip.id,
        kind: 'photo',
        mime: 'image/jpeg',
        name: p.name + '.jpg',
        size: blob.size,
        takenAt: new Date(p.date).toISOString(),
        addedAt: new Date(p.date).toISOString(),
        memo: p.memo,
        thumb: thumb,
        exif: null,
        isSample: true
      });
      blobs.push({ id: id, blob: blob });
    }
    await TripDB.putMany('items', items);
    await TripDB.putMany('blobs', blobs);
    state.settings.seeded = true;
    await saveSettings();
  }

  async function reloadItems() {
    state.items = await TripDB.all('items');
  }

  /* ── 설정 동작 ─────────────────────────────── */
  async function doDriveConnect() {
    var status = $('#driveStatus');
    try {
      $('#driveConnect').disabled = true;
      status.textContent = '구글 인증 창을 여는 중…';
      await TripDrive.connect();
      status.textContent = '폴더를 준비하는 중…';
      var folderId = await TripDrive.ensureFolder();
      status.textContent = '연결 완료 · TripVault 폴더(' + folderId.slice(0, 8) + '…)에 백업합니다.';
      renderMode();
      toast('구글 드라이브에 연결했어요');
    } catch (err) {
      status.textContent = '연결 실패: ' + err.message +
        ' — OAuth 클라이언트의 "승인된 JavaScript 출처"에 이 사이트 주소가 들어 있는지 확인해 주세요.';
      renderMode();
    }
  }

  async function doDriveSync() {
    var todo = state.items.filter(function (i) { return !i.driveFileId; });
    if (!todo.length) { toast('백업할 새 추억이 없어요.'); return; }
    var status = $('#driveStatus');
    try {
      $('#driveSync').disabled = true;
      status.textContent = '백업 준비 중…';
      var result = await TripDrive.syncItems(
        todo,
        function (id) { return TripDB.get('blobs', id).then(function (r) { return r && r.blob; }); },
        function (item) { return tripName(item.tripId); },
        function (n, total) { status.textContent = '백업 중 ' + n + ' / ' + total; }
      );
      await TripDB.putMany('items', todo);
      await reloadItems();
      if (result.failed) {
        status.textContent = result.done + '개 백업 · ' + result.failed + '개 실패' + (result.error ? ' (' + result.error.message + ')' : '');
        toast(result.done + '개 백업, ' + result.failed + '개는 실패했어요');
      } else {
        status.textContent = result.done + '개를 TripVault 폴더에 백업했어요.';
        toast(result.done + '개를 드라이브에 백업했어요');
      }
    } catch (err) {
      status.textContent = '백업 실패: ' + err.message;
    } finally {
      renderMode();
    }
  }

  async function resetSamples() {
    var sampleIds = state.items.filter(function (i) { return i.isSample; }).map(function (i) { return i.id; });
    await TripDB.removeMany('items', sampleIds);
    await TripDB.removeMany('blobs', sampleIds);
    state.settings.seeded = false;
    state.settings.hideSamples = false;
    $('#hideSamples').checked = false;
    await seedSamples();
    await reloadItems();
    renderAll();
    updateStorageLine();
    toast('샘플 추억을 되돌렸어요');
  }

  async function wipeAll() {
    if (!confirm('이 기기에 저장된 사진·동영상·메모를 모두 지웁니다. 되돌릴 수 없어요. 계속할까요?')) return;
    await TripDB.clear('items');
    await TripDB.clear('blobs');
    state.items = [];
    state.settings.seeded = true;
    await saveSettings();
    renderAll();
    updateStorageLine();
    toast('모든 추억을 지웠어요');
  }

  /* ── 이벤트 연결 ───────────────────────────── */
  function bindUI() {
    // 검색
    var input = $('#searchInput');
    input.addEventListener('input', function () {
      var v = input.value;
      $('#searchClear').hidden = !v;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(function () { setQuery(v); }, 130);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; resetSearch(); }
    });
    $('#searchClear').addEventListener('click', function () { input.value = ''; setQuery(''); input.focus(); });

    $$('#quickRow .quick').forEach(function (b) {
      b.addEventListener('click', function () {
        var q = b.getAttribute('data-query');
        setQuery(state.query === q ? '' : q);
      });
    });

    // 장소 메뉴
    $('#placeList').addEventListener('click', function (e) {
      var chip = e.target.closest('.place-chip');
      if (!chip) return;
      state.trip = chip.getAttribute('data-trip');
      renderPlaces();
      renderResults();
      $('#gridArea').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#addPlaceBtn').addEventListener('click', function () {
      $('#newPlaceInput').value = '';
      renderEmojiRow();
      $('#placeModal').hidden = false;
      setTimeout(function () { $('#newPlaceInput').focus(); }, 60);
    });

    // 장소 추가
    $('#placeConfirm').addEventListener('click', async function () {
      var name = $('#newPlaceInput').value.trim();
      if (!name) { toast('장소 이름을 넣어 주세요.'); return; }
      var emoji = ($('#emojiRow .is-on') || {}).textContent || '📍';
      var trip = await createTrip(name, emoji);
      $('#placeModal').hidden = true;
      if (trip) {
        state.trip = trip.id;
        renderPlaces();
        renderResults();
        toast('"' + name + '" 장소를 추가했어요');
      }
    });
    $('#newPlaceInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('#placeConfirm').click();
    });

    // 업로드
    $('#uploadBtn').addEventListener('click', pickFiles);
    $('#fabUpload').addEventListener('click', pickFiles);
    $('#emptyUpload').addEventListener('click', pickFiles);
    $('#fileInput').addEventListener('change', function (e) {
      handleFiles(e.target.files);
    });
    $('#uploadPlacePicker').addEventListener('click', function (e) {
      var b = e.target.closest('.pick');
      if (!b) return;
      state.pendingPlaceId = b.getAttribute('data-pick');
      $('#uploadPlaceInput').value = '';
      updatePickUI();
    });
    $('#uploadPlaceInput').addEventListener('input', function () {
      if ($('#uploadPlaceInput').value.trim()) {
        state.pendingPlaceId = '';
        updatePickUI();
      }
    });
    $('#uploadConfirm').addEventListener('click', confirmUpload);

    // 모달 닫기
    document.addEventListener('click', function (e) {
      var c = e.target.closest('[data-close]');
      if (!c) return;
      var id = c.getAttribute('data-close');
      if (id === 'lightbox') closeLightbox();
      else if (id === 'uploadModal') { $('#uploadModal').hidden = true; state.pendingFiles = []; }
      else $('#' + id).hidden = true;
    });

    // 라이트박스
    $('#lbPrev').addEventListener('click', function () {
      if (state.lbIndex > 0) { state.lbIndex--; showLightboxItem(); }
    });
    $('#lbNext').addEventListener('click', function () {
      if (state.lbIndex < state.lbList.length - 1) { state.lbIndex++; showLightboxItem(); }
    });
    $('#lbDateInput').addEventListener('change', async function () {
      var v = this.value;
      if (!v) return;
      var item = state.lbList[state.lbIndex];
      if (!item) return;
      var iso = new Date(v + 'T12:00:00').toISOString();
      await patchItem(item.id, { takenAt: iso });
      renderResults();
      syncLightboxIndex(item.id);
      $('#lbDate').textContent = fmtDate(iso) + ' · ' + (state.lbIndex + 1) + '/' + state.lbList.length;
      toast('촬영일을 바꿨어요');
    });
    $('#lbPlaceSelect').addEventListener('change', async function () {
      var item = state.lbList[state.lbIndex];
      if (!item) return;
      await patchItem(item.id, { tripId: this.value });
      renderPlaces();
      renderResults();
      syncLightboxIndex(item.id);
      $('#lbPlace').textContent = (tripById(item.tripId) || {}).emoji + ' ' + tripName(item.tripId);
      toast('장소를 바꿨어요');
    });
    $('#lbMemo').addEventListener('input', function () {
      var v = this.value;
      var item = state.lbList[state.lbIndex];
      if (!item) return;
      clearTimeout(state.memoTimer);
      state.memoTimer = setTimeout(async function () {
        await patchItem(item.id, { memo: v });
        renderResults();
      }, 400);
    });
    $('#lbDelete').addEventListener('click', async function () {
      var item = state.lbList[state.lbIndex];
      if (!item) return;
      if (!confirm('이 추억을 삭제할까요? 되돌릴 수 없어요.')) return;
      await TripDB.remove('items', item.id);
      await TripDB.remove('blobs', item.id);
      state.items = state.items.filter(function (i) { return i.id !== item.id; });
      closeLightbox();
      renderAll();
      updateStorageLine();
      toast('추억을 삭제했어요');
    });

    // 설정
    $('#settingsBtn').addEventListener('click', function () {
      renderMode();
      updateStorageLine();
      $('#hideSamples').checked = !!state.settings.hideSamples;
      var origin = location.origin + location.pathname.replace(/index\.html$/, '');
      $('#originCode').textContent = origin;
      $('#settingsModal').hidden = false;
    });
    $('#hideSamples').addEventListener('change', async function () {
      state.settings.hideSamples = this.checked;
      await saveSettings();
      renderAll();
    });
    $('#clientIdSave').addEventListener('click', async function () {
      var id = $('#clientIdInput').value.trim();
      if (id && !/\.apps\.googleusercontent\.com$/i.test(id)) {
        toast('클라이언트 ID 형식이 아니에요. (.apps.googleusercontent.com 으로 끝나야 합니다)');
        return;
      }
      state.settings.clientId = id;
      await saveSettings();
      TripDrive.setClientId(id);
      renderMode();
      toast(id ? 'Client ID 를 저장했어요' : 'Client ID 를 지웠어요 (로컬 체험 모드)');
    });
    $('#driveConnect').addEventListener('click', doDriveConnect);
    $('#driveSync').addEventListener('click', doDriveSync);
    $('#driveOff').addEventListener('click', function () {
      TripDrive.disconnect();
      renderMode();
      $('#driveStatus').textContent = '연결을 해제했어요. 로컬 체험 모드로 돌아갑니다.';
    });
    $('#resetSamples').addEventListener('click', resetSamples);
    $('#wipeAll').addEventListener('click', wipeAll);
    $('#emptyReset').addEventListener('click', resetSearch);

    // 드래그 앤 드롭
    var dragDepth = 0;
    window.addEventListener('dragenter', function (e) {
      if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') === -1) return;
      dragDepth++;
      $('#dropOverlay').hidden = false;
    });
    window.addEventListener('dragover', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) e.preventDefault();
    });
    window.addEventListener('dragleave', function () {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) $('#dropOverlay').hidden = true;
    });
    window.addEventListener('drop', function (e) {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      dragDepth = 0;
      $('#dropOverlay').hidden = true;
      handleFiles(e.dataTransfer.files);
    });

    // 키보드
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#lightbox').hidden) { closeLightbox(); return; }
        var open = $('.modal:not([hidden])');
        if (open) { open.hidden = true; return; }
        if (document.activeElement !== $('#searchInput')) $('#searchInput').blur();
      }
      if (!$('#lightbox').hidden) {
        if (e.key === 'ArrowLeft' && state.lbIndex > 0) { state.lbIndex--; showLightboxItem(); }
        if (e.key === 'ArrowRight' && state.lbIndex < state.lbList.length - 1) { state.lbIndex++; showLightboxItem(); }
      }
    });

    // 서비스 워커
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* 오프라인 캐시는 없어도 앱은 동작 */ });
      });
    }
  }

  function renderEmojiRow() {
    var row = $('#emojiRow');
    row.innerHTML = EMOJIS.map(function (e, i) {
      return '<button type="button" class="emoji-opt' + (i === 0 ? ' is-on' : '') + '">' + e + '</button>';
    }).join('');
    $$('.emoji-opt', row).forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.emoji-opt', row).forEach(function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
      });
    });
  }

  /* ── 시작 ─────────────────────────────────── */
  async function boot() {
    bindUI();
    try {
      await TripDB.open();
    } catch (err) {
      toast('저장소를 열지 못했어요: ' + err.message, 6000);
      return;
    }
    var trips = await TripDB.all('trips');
    if (!trips.length) {
      trips = DEFAULT_TRIPS.map(function (t) { return Object.assign({}, t, { createdAt: new Date().toISOString() }); });
      await TripDB.putMany('trips', trips);
    }
    state.trips = normalizeTripOrder(trips);

    var saved = await TripDB.getMeta('settings', null);
    if (saved) state.settings = Object.assign({}, state.settings, saved);
    TripDrive.setClientId(state.settings.clientId || '');

    if (!state.settings.seeded) {
      await seedSamples();
    }
    await reloadItems();
    renderAll();
    updateStorageLine();
    $('#hideSamples').checked = !!state.settings.hideSamples;

    /* 매니페스트 바로가기: ?action=upload 로 열면 바로 파일 선택창 */
    try {
      if (new URLSearchParams(location.search).get('action') === 'upload') {
        setTimeout(pickFiles, 350);
      }
    } catch (err) { /* 구형 브라우저는 무시 */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
