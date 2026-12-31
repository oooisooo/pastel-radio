/* ============================================================
   Pastel Radio — app logic (vanilla JS, no dependencies)
   List + soft pastel interactive world map
   ============================================================ */
(function () {
  'use strict';

  const STATIONS = Array.isArray(window.PASTEL_STATIONS) ? window.PASTEL_STATIONS : [];
  const byId = new Map(STATIONS.map(s => [s.id, s]));
  if (!STATIONS.length) return;

  const GENRE_KO = { all: '전체', jazz: '재즈', classical: '클래식', indie: '인디', brazil: '브라질' };
  const REGION_EN = {
    all: 'All', us: 'US', canada: 'Canada', europe: 'Europe', brazil: 'Brazil',
    latam: 'LatAm', korjpn: 'Korea/Japan', asia: 'Asia/Oceania', other: 'Other'
  };
  const KEYS = {
    fav: 'pastel-radio:favorites',
    last: 'pastel-radio:last',
    vol: 'pastel-radio:volume',
    muted: 'pastel-radio:muted',
    theme: 'pastel-radio:theme',
    view: 'pastel-radio:view'
  };
  const GENRE_CLASSES = ['genre-jazz', 'genre-classical', 'genre-indie', 'genre-brazil'];

  const $ = id => document.getElementById(id);
  const read = (k, fb) => { try { const v = localStorage.getItem(k); return v === null ? fb : v; } catch (e) { return fb; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function initialOf(name) {
    const n = String(name).replace(/^the\s+/i, '').trim();
    const m = n.match(/[A-Za-z0-9가-힣]/);
    return (m ? m[0] : '♪').toUpperCase();
  }
  function placeMeta(s) {
    return (s.city ? s.city + ' · ' : '') + s.country;
  }

  function loadFavorites() {
    try {
      const arr = JSON.parse(read(KEYS.fav, '[]'));
      return new Set(Array.isArray(arr) ? arr.filter(id => byId.has(id)) : []);
    } catch (e) { return new Set(); }
  }
  function loadVolume() {
    const v = parseFloat(read(KEYS.vol, '0.8'));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8;
  }
  function loadLast() {
    const l = read(KEYS.last, '');
    return byId.has(l) ? l : STATIONS[0].id;
  }

  const state = {
    genre: 'all',
    region: 'all',
    query: '',
    view: read(KEYS.view, 'list') === 'map' ? 'map' : 'list',
    favoritesOnly: false,
    favorites: loadFavorites(),
    currentId: loadLast(),
    playing: false,
    connecting: false,
    volume: loadVolume(),
    muted: read(KEYS.muted, '0') === '1',
    sleepMin: 0,
    sleepEndsAt: 0,
    failed: new Set(),
    visible: [],
    theme: read(KEYS.theme, 'auto'),
    mapSelected: null
  };

  // ---------- elements ----------
  const audio = $('audio');
  const grid = $('stationGrid');
  const emptyState = $('emptyState');
  const listTitle = $('listTitle');
  const listCount = $('listCount');
  const listNote = $('listNote');
  const listView = $('listView');
  const genreTabs = $('genreTabs');
  const favToggle = $('favToggle');
  const favToggleIcon = $('favToggleIcon');
  const favCount = $('favCount');
  const regionRow = $('regionRow');
  const themeToggle = $('themeToggle');
  const toastEl = $('toast');
  const miniPlayer = $('miniPlayer');
  const mpInitial = $('mpInitial');
  const mpTitle = $('mpTitle');
  const mpSub = $('mpSub');
  const playBtn = $('playBtn');
  const playBtnIcon = $('playBtnIcon');
  const playerFav = $('playerFav');
  const playerFavIcon = $('playerFavIcon');
  const prevBtn = $('prevBtn');
  const nextBtn = $('nextBtn');
  const muteBtn = $('muteBtn');
  const muteIcon = $('muteIcon');
  const volumeSlider = $('volume');
  const sleepBtn = $('sleepBtn');
  const sleepLabel = $('sleepLabel');
  const sleepPop = $('sleepPop');
  const sleepOpts = $('sleepOpts');
  const heroPlay = $('heroPlay');
  const heroPlayLabel = $('heroPlayLabel');
  const heroPlayIcon = $('heroPlayIcon');
  const heroHint = $('heroHint');
  const posterDisc = $('posterDisc');
  const posterInitial = $('posterInitial');
  const searchInput = $('searchInput');
  const searchClear = $('searchClear');
  const viewToggle = $('viewToggle');
  const viewListBtn = $('viewList');
  const viewMapBtn = $('viewMap');
  const footerNote = $('footerNote');
  const mapSection = $('mapSection');
  const mapStage = $('mapStage');
  const worldMap = $('worldMap');
  const mapGrid = $('mapGrid');
  const mapLand = $('mapLand');
  const mapPins = $('mapPins');
  const mapCard = $('mapCard');
  const mapEmpty = $('mapEmpty');
  const mapCount = $('mapCount');
  const mapJumps = $('mapJumps');
  const zoomIn = $('zoomIn');
  const zoomOut = $('zoomOut');
  const zoomReset = $('zoomReset');

  audio.preload = 'none';
  audio.volume = state.volume;
  audio.muted = state.muted;

  // ---------- toast ----------
  let toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 4600);
  }

  // ---------- filtering & rendering ----------
  const HAY = new Map(STATIONS.map(s => [
    s.id,
    [s.name, s.city, s.country, s.cc, s.blurb, GENRE_KO[s.genre]].join(' ').toLowerCase()
  ]));

  function filtered() {
    const q = state.query.toLowerCase();
    return STATIONS.filter(s =>
      (state.genre === 'all' || s.genre === state.genre) &&
      (state.region === 'all' || s.region === state.region) &&
      (!state.favoritesOnly || state.favorites.has(s.id)) &&
      (!q || HAY.get(s.id).indexOf(q) !== -1)
    );
  }
  function updateVisible() {
    state.visible = filtered().map(s => s.id);
  }

  function listTitleText() {
    if (state.favoritesOnly) return '♥ 즐겨찾기';
    if (state.query) return '‘' + state.query + '’ 검색 결과';
    const base = state.genre === 'all' ? '전체 방송' : GENRE_KO[state.genre] + ' 방송';
    return state.region === 'all' ? base : base + ' · ' + REGION_EN[state.region];
  }

  function cardHTML(s) {
    const fav = state.favorites.has(s.id);
    return (
      '<article class="card genre-' + s.genre + '" data-id="' + s.id + '">' +
        '<div class="card-art" aria-hidden="true"><span class="card-initial">' + esc(initialOf(s.name)) + '</span></div>' +
        '<div class="card-main">' +
          '<div class="card-head">' +
            '<div class="card-titles">' +
              '<h3 class="card-name">' + esc(s.name) + '</h3>' +
              '<p class="card-place">' + esc(placeMeta(s)) + '</p>' +
            '</div>' +
            '<button class="heart-btn" type="button" data-action="fav" data-id="' + s.id + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '즐겨찾기 해제' : '즐겨찾기 추가') + ': ' + esc(s.name) + '" title="즐겨찾기">' +
              '<svg class="icon"><use href="' + (fav ? '#i-heart-fill' : '#i-heart') + '"/></svg>' +
            '</button>' +
          '</div>' +
          '<p class="card-blurb">' + esc(s.blurb) + '</p>' +
        '</div>' +
        '<div class="card-foot">' +
          '<span class="badge">' + s.bitrate + ' kbps · ' + esc(s.codec) + '</span>' +
          '<span class="live-tag"><i class="live-dot" aria-hidden="true"></i> LIVE</span>' +
          '<button class="play-btn" type="button" data-action="play" data-id="' + s.id + '" aria-label="재생: ' + esc(s.name) + '">' +
            '<svg class="icon"><use href="#i-play"/></svg>' +
          '</button>' +
        '</div>' +
      '</article>'
    );
  }

  function renderGrid() {
    const list = filtered();
    state.visible = list.map(s => s.id);
    grid.innerHTML = list.map(cardHTML).join('');
    listTitle.textContent = listTitleText();
    listCount.textContent = list.length + '곳';
    const isEmpty = list.length === 0;
    grid.hidden = isEmpty;
    emptyState.hidden = !isEmpty;
    if (isEmpty) {
      if (state.query) {
        $('emptyTitle').textContent = '‘' + state.query + '’에 맞는 방송이 없어요';
        $('emptySub').textContent = '방송국 이름·도시·나라를 다른 말로 검색해 보세요.';
      } else if (state.favoritesOnly && state.favorites.size === 0) {
        $('emptyTitle').textContent = '아직 즐겨찾기한 방송이 없어요';
        $('emptySub').textContent = '방송 카드의 ♥를 누르면 여기에 모아 둘 수 있어요.';
      } else if (state.favoritesOnly) {
        $('emptyTitle').textContent = '이 조건의 즐겨찾기가 없어요';
        $('emptySub').textContent = '다른 장르·지역을 골라 보거나 필터를 초기화해 보세요.';
      } else {
        $('emptyTitle').textContent = '조건에 맞는 방송이 없어요';
        $('emptySub').textContent = '다른 장르나 지역을 골라 보세요.';
      }
    }
    updateCardStates();
    renderFavToggle();
  }

  function liveTagHTML(playing, connecting) {
    if (playing) return '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span> ON AIR';
    if (connecting) return '<span class="spinner" aria-hidden="true"></span> 연결 중';
    return '<i class="live-dot" aria-hidden="true"></i> LIVE';
  }

  function updateCardStates() {
    grid.querySelectorAll('.card').forEach(card => {
      const id = card.dataset.id;
      const s = byId.get(id);
      if (!s) return;
      const isCur = id === state.currentId;
      const playing = isCur && state.playing;
      const connecting = isCur && state.connecting;
      card.classList.toggle('is-current', isCur);
      card.classList.toggle('is-playing', playing);
      const pb = card.querySelector('.play-btn');
      pb.setAttribute('aria-label', (playing ? '일시정지: ' : '재생: ') + s.name);
      pb.innerHTML = connecting
        ? '<span class="spinner" aria-hidden="true"></span>'
        : '<svg class="icon"><use href="' + (playing ? '#i-pause' : '#i-play') + '"/></svg>';
      card.querySelector('.live-tag').innerHTML = liveTagHTML(playing, connecting);
      const hb = card.querySelector('.heart-btn');
      const fav = state.favorites.has(id);
      hb.classList.toggle('is-fav', fav);
      hb.setAttribute('aria-pressed', String(fav));
      hb.setAttribute('aria-label', (fav ? '즐겨찾기 해제' : '즐겨찾기 추가') + ': ' + s.name);
      hb.querySelector('use').setAttribute('href', fav ? '#i-heart-fill' : '#i-heart');
    });
    syncMapUI();
  }

  function renderTabs() {
    genreTabs.querySelectorAll('.genre-tab').forEach(tab => {
      const on = tab.dataset.genre === state.genre;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
    });
  }

  function renderChips() {
    regionRow.querySelectorAll('.chip').forEach(chip => {
      const on = chip.dataset.region === state.region;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  }

  function renderFavToggle() {
    const n = state.favorites.size;
    favCount.textContent = String(n);
    favToggle.classList.toggle('is-active', state.favoritesOnly);
    favToggle.setAttribute('aria-pressed', String(state.favoritesOnly));
    favToggle.setAttribute('aria-label', '즐겨찾기 ' + n + '개 보기');
    favToggleIcon.setAttribute('href', state.favoritesOnly ? '#i-heart-fill' : '#i-heart');
  }

  function renderPlayerFav() {
    const s = byId.get(state.currentId);
    const fav = !!s && state.favorites.has(s.id);
    playerFav.classList.toggle('is-fav', fav);
    playerFav.setAttribute('aria-pressed', String(fav));
    playerFav.setAttribute('aria-label', (fav ? '즐겨찾기 해제' : '즐겨찾기 추가') + (s ? ': ' + s.name : ''));
    playerFavIcon.setAttribute('href', fav ? '#i-heart-fill' : '#i-heart');
  }

  function setGenreClass(el, genre) {
    if (!el) return;
    GENRE_CLASSES.forEach(c => el.classList.remove(c));
    el.classList.add('genre-' + genre);
  }

  function renderPlayer() {
    const s = byId.get(state.currentId);
    if (!s) return;
    document.body.dataset.playing = state.playing ? '1' : '0';

    setGenreClass(miniPlayer, s.genre);
    miniPlayer.classList.toggle('is-playing', state.playing);
    miniPlayer.classList.toggle('is-connecting', state.connecting);

    mpInitial.textContent = initialOf(s.name);
    mpTitle.textContent = s.name;
    mpSub.textContent = GENRE_KO[s.genre] + ' · ' + placeMeta(s);
    renderPlayerFav();

    if (state.connecting) {
      playBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span>';
    } else {
      playBtn.innerHTML = '<svg class="icon"><use href="' + (state.playing ? '#i-pause' : '#i-play') + '"/></svg>';
    }
    playBtn.setAttribute('aria-label', state.playing ? '일시정지' : '재생');

    setGenreClass(posterDisc, s.genre);
    posterInitial.textContent = initialOf(s.name);

    if (state.playing) {
      heroHint.textContent = '지금 재생 중 · ' + s.name;
      heroPlayLabel.textContent = '일시정지';
      heroPlayIcon.setAttribute('href', '#i-pause');
    } else if (state.connecting) {
      heroHint.textContent = '연결 중 · ' + s.name;
      heroPlayLabel.textContent = '지금 듣기';
      heroPlayIcon.setAttribute('href', '#i-play');
    } else {
      const isDefault = state.currentId === STATIONS[0].id;
      heroHint.textContent = (isDefault ? '추천 · ' : '다음 재생 · ') + s.name;
      heroPlayLabel.textContent = '지금 듣기';
      heroPlayIcon.setAttribute('href', '#i-play');
    }

    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused'; } catch (e) {}
    }
    syncMapUI();
  }

  function renderVolume() {
    volumeSlider.value = String(Math.round(state.volume * 100));
    volumeSlider.style.setProperty('--fill', Math.round(state.volume * 100) + '%');
    const silent = state.muted || state.volume === 0;
    muteIcon.setAttribute('href', silent ? '#i-mute' : '#i-volume');
    muteBtn.setAttribute('aria-label', silent ? '음소거 해제' : '음소거');
    muteBtn.setAttribute('aria-pressed', String(state.muted));
  }

  function fmtClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function renderSleep() {
    const active = state.sleepEndsAt > 0;
    sleepBtn.classList.toggle('is-active', active);
    sleepLabel.textContent = active ? fmtClock(state.sleepEndsAt - Date.now()) : '수면 타이머';
    sleepOpts.querySelectorAll('button').forEach(b => {
      b.classList.toggle('is-active', Number(b.dataset.min) === (active ? state.sleepMin : 0));
    });
  }

  // ---------- audio engine ----------
  let connectTimer = null;
  let stallTimer = null;

  function clearTimers() {
    clearTimeout(connectTimer);
    clearTimeout(stallTimer);
    connectTimer = null;
    stallTimer = null;
  }

  function updateMediaSession(s) {
    if (!('mediaSession' in navigator)) return;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: s.name,
          artist: GENRE_KO[s.genre] + ' · ' + (s.city || s.country),
          album: 'Pastel Radio',
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      const setH = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, fn); } catch (e) {} };
      setH('play', () => tune(state.currentId));
      setH('pause', () => pausePlayback());
      setH('previoustrack', () => step(-1));
      setH('nexttrack', () => step(1));
      setH('stop', () => pausePlayback());
    } catch (e) {}
  }

  function armConnectTimeout(id) {
    clearTimeout(connectTimer);
    connectTimer = setTimeout(() => {
      if (state.connecting && state.currentId === id) fail('connect-timeout');
    }, 12000);
  }

  function tune(id) {
    const s = byId.get(id);
    if (!s) return;
    clearTimers();
    state.currentId = id;
    write(KEYS.last, id);
    state.connecting = true;
    state.playing = false;
    state.failed.delete(id);

    audio.src = s.url;
    audio.volume = state.volume;
    audio.muted = state.muted;

    updateMediaSession(s);
    renderPlayer();
    updateCardStates();
    armConnectTimeout(id);

    let p;
    try { p = audio.play(); } catch (e) { p = null; }
    if (p && typeof p.catch === 'function') {
      p.catch(err => {
        const name = err && err.name;
        if (name === 'AbortError') return; // interrupted by a newer tune()
        if (state.currentId !== id) return;
        if (name === 'NotAllowedError') {
          state.connecting = false;
          renderPlayer(); updateCardStates();
          toast('재생 버튼을 한 번 더 눌러 주세요');
          return;
        }
        fail('play-rejected');
      });
    }
  }

  function pausePlayback() {
    clearTimers();
    state.connecting = false;
    state.playing = false;
    try { audio.pause(); } catch (e) {}
    renderPlayer();
    updateCardStates();
  }

  function togglePlayback() {
    if (state.playing || state.connecting) pausePlayback();
    else tune(state.currentId);
  }

  function step(dir) {
    const list = state.visible.length ? state.visible : STATIONS.map(s => s.id);
    if (!list.length) return;
    const i = list.indexOf(state.currentId);
    const nextId = list[((i === -1 ? (dir > 0 ? -1 : 0) : i) + dir + list.length) % list.length];
    tune(nextId);
  }

  function fail(reason) {
    clearTimers();
    const s = byId.get(state.currentId);
    if (!s) return;
    state.failed.add(s.id);
    state.connecting = false;
    state.playing = false;

    const list = state.visible.length ? state.visible : STATIONS.map(x => x.id);
    const idx = list.indexOf(s.id);
    let nextId = null;
    for (let k = 1; k <= list.length; k++) {
      const cand = list[(((idx === -1 ? -1 : idx) + k) % list.length + list.length) % list.length];
      if (!state.failed.has(cand)) { nextId = cand; break; }
    }

    if (nextId && nextId !== s.id) {
      toast('‘' + s.name + '’ 연결이 불안정해요 — ‘' + byId.get(nextId).name + '’로 넘어갈게요');
      tune(nextId);
    } else {
      state.failed.clear();
      try { audio.removeAttribute('src'); audio.load(); } catch (e) {}
      renderPlayer();
      updateCardStates();
      toast('‘' + s.name + '’에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }

  audio.addEventListener('playing', () => {
    clearTimers();
    state.connecting = false;
    state.playing = true;
    state.failed.clear();
    renderPlayer();
    updateCardStates();
  });

  audio.addEventListener('pause', () => {
    if (state.connecting) return;
    if (!state.playing) return;
    state.playing = false;
    renderPlayer();
    updateCardStates();
  });

  audio.addEventListener('waiting', () => {
    if (!state.playing) return;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      if (state.playing && audio.readyState < 3) fail('stalled');
    }, 14000);
  });

  audio.addEventListener('stalled', () => {
    if (!state.playing) return;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      if (state.playing && audio.readyState < 3) fail('stalled');
    }, 14000);
  });

  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    if (state.connecting || state.playing) fail('error');
  });

  audio.addEventListener('ended', () => {
    if (state.playing || state.connecting) fail('ended');
  });

  // ---------- favorites ----------
  function toggleFav(id) {
    const s = byId.get(id);
    if (!s) return;
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
      toast('‘' + s.name + '’ 즐겨찾기에서 뺐어요');
    } else {
      state.favorites.add(id);
      toast('♥ ‘' + s.name + '’ 즐겨찾기에 담았어요');
    }
    write(KEYS.fav, JSON.stringify(Array.from(state.favorites)));
    renderFavToggle();
    renderPlayerFav();
    if (state.view === 'list') {
      if (state.favoritesOnly) renderGrid();
      else updateCardStates();
    } else {
      syncMapUI();
    }
  }

  // ---------- sleep timer ----------
  function openSleepPop(open) {
    sleepPop.hidden = !open;
    sleepBtn.setAttribute('aria-expanded', String(open));
  }
  function setSleep(min) {
    state.sleepMin = min;
    if (min > 0) {
      state.sleepEndsAt = Date.now() + min * 60000;
      const t = new Date(state.sleepEndsAt);
      const hh = String(t.getHours()).padStart(2, '0');
      const mm = String(t.getMinutes()).padStart(2, '0');
      toast('수면 타이머 ' + min + '분 — ' + hh + ':' + mm + '에 부드럽게 멈춰요');
    } else {
      state.sleepEndsAt = 0;
      toast('수면 타이머를 껐어요');
    }
    openSleepPop(false);
    renderSleep();
  }
  let sleepFadeTimer = null;
  function endSleep() {
    state.sleepEndsAt = 0;
    state.sleepMin = 0;
    renderSleep();
    if (!state.playing && !state.connecting) {
      toast('수면 타이머 시간이 다 됐어요');
      return;
    }
    if (sleepFadeTimer) return;
    const startVol = audio.volume;
    let n = 0;
    const steps = 12;
    sleepFadeTimer = setInterval(() => {
      n++;
      try { audio.volume = Math.max(0, startVol * (1 - n / steps)); } catch (e) {}
      if (n >= steps) {
        clearInterval(sleepFadeTimer);
        sleepFadeTimer = null;
        try { audio.pause(); } catch (e) {}
        state.playing = false;
        state.connecting = false;
        try { audio.volume = state.volume; } catch (e) {}
        renderPlayer();
        updateCardStates();
        toast('수면 타이머가 끝나 재생을 멈췄어요 🌙');
      }
    }, 250);
  }
  function sleepTick() {
    if (!state.sleepEndsAt) return;
    if (Date.now() >= state.sleepEndsAt) endSleep();
    else renderSleep();
  }

  // ---------- theme ----------
  function isDarkEffective() {
    if (state.theme === 'dark') return true;
    if (state.theme === 'light') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme() {
    const root = document.documentElement;
    if (state.theme === 'light' || state.theme === 'dark') root.dataset.theme = state.theme;
    else delete root.dataset.theme;
    const dark = isDarkEffective();
    themeToggle.innerHTML = '<svg class="icon"><use href="' + (dark ? '#i-sun' : '#i-moon') + '"/></svg>';
    themeToggle.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#1A1821' : '#FAF6F1');
  }

  // ============================================================
  // WORLD MAP
  // ============================================================
  const MAP = window.PASTEL_WORLD || { path: '', h: 505.9 };
  const MAP_W = 1000;
  const MAP_H = MAP.h || 505.9;
  const LAT_TOP = 74;
  const LAT_BOT = -57;
  const MERC_TOP = Math.log(Math.tan(Math.PI / 4 + LAT_TOP * Math.PI / 360));
  const MERC_BOT = Math.log(Math.tan(Math.PI / 4 + LAT_BOT * Math.PI / 360));

  function merc(lat) {
    const l = Math.max(-85, Math.min(85, lat));
    return Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360));
  }
  function project(lat, lon) {
    return {
      x: (lon + 180) / 360 * MAP_W,
      y: (MERC_TOP - merc(lat)) / (MERC_TOP - MERC_BOT) * MAP_H
    };
  }
  const PTS = new Map(STATIONS.map(s => [s.id, project(s.lat, s.lon)]));

  const view = { cx: MAP_W / 2, cy: MAP_H / 2, w: MAP_W, h: MAP_H, anim: null, clusters: [] };
  let mapReady = false;
  let layoutRaf = 0;

  function stageSize() {
    return { w: mapStage.clientWidth || 1, h: mapStage.clientHeight || 1 };
  }
  function fitWorld() {
    const { w: sw, h: sh } = stageSize();
    return Math.max(MAP_W, MAP_H * sw / sh);
  }
  function clampTarget(t) {
    const { w: sw, h: sh } = stageSize();
    const maxW = fitWorld();
    const w = Math.max(90, Math.min(maxW, t.w));
    const hh = w * sh / sw;
    let cx = t.cx, cy = t.cy;
    const loX = w / 2 - 60, hiX = MAP_W - w / 2 + 60;
    cx = (loX > hiX) ? MAP_W / 2 : Math.max(loX, Math.min(hiX, cx));
    const loY = hh / 2 - 60, hiY = MAP_H - hh / 2 + 60;
    cy = (loY > hiY) ? MAP_H / 2 : Math.max(loY, Math.min(hiY, cy));
    return { cx: cx, cy: cy, w: w };
  }
  function clampView() {
    const c = clampTarget(view);
    view.cx = c.cx; view.cy = c.cy; view.w = c.w;
  }
  function syncViewBox() {
    const { w: sw, h: sh } = stageSize();
    const h = view.w * sh / sw;
    view.h = h;
    const x = view.cx - view.w / 2;
    const y = view.cy - h / 2;
    worldMap.setAttribute('viewBox', [x, y, view.w, h].map(v => v.toFixed(2)).join(' '));
  }

  function initMap() {
    if (mapReady) return;
    mapLand.setAttribute('d', MAP.path || '');
    let g = '';
    for (let lon = -150; lon <= 150; lon += 30) {
      const a = project(LAT_BOT, lon), b = project(LAT_TOP, lon);
      g += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '"/>';
    }
    for (let lat = -40; lat <= 60; lat += 20) {
      const a = project(lat, -180), b = project(lat, 180);
      g += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '"/>';
    }
    mapGrid.innerHTML = g;
    mapReady = true;
    view.cx = MAP_W / 2; view.cy = MAP_H / 2; view.w = fitWorld();
    clampView();
    syncViewBox();
  }

  function stopAnim() {
    if (view.anim) {
      cancelAnimationFrame(view.anim);
      view.anim = null;
      mapPins.classList.remove('is-animating');
    }
  }

  function animateTo(target, ms) {
    stopAnim();
    const t = clampTarget(target);
    const from = { cx: view.cx, cy: view.cy, w: view.w };
    if (ms <= 0) {
      view.cx = t.cx; view.cy = t.cy; view.w = t.w;
      syncViewBox();
      layoutPins();
      return;
    }
    const start = (window.performance && performance.now) ? performance.now() : Date.now();
    mapPins.classList.add('is-animating');
    const step = now => {
      const k = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      view.cx = from.cx + (t.cx - from.cx) * e;
      view.cy = from.cy + (t.cy - from.cy) * e;
      view.w = from.w + (t.w - from.w) * e;
      syncViewBox();
      if (k < 1) {
        view.anim = requestAnimationFrame(step);
      } else {
        view.anim = null;
        mapPins.classList.remove('is-animating');
        layoutPins();
      }
    };
    view.anim = requestAnimationFrame(step);
  }

  function fitBBox(x0, y0, x1, y1, pad, animate) {
    const { w: sw, h: sh } = stageSize();
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const bw = Math.max(1, x1 - x0);
    const bh = Math.max(1, y1 - y0);
    let w = Math.max(bw * pad, bh * pad * sw / sh, 90);
    w = Math.min(fitWorld(), w);
    if (animate === false) {
      const c = clampTarget({ cx: cx, cy: cy, w: w });
      view.cx = c.cx; view.cy = c.cy; view.w = c.w;
      syncViewBox();
      layoutPins();
    } else {
      animateTo({ cx: cx, cy: cy, w: w }, 480);
    }
  }

  function jumpToRegion(r, syncJump) {
    closeMapCard();
    const pts = [];
    STATIONS.forEach(s => {
      if (s.region === r) { const p = PTS.get(s.id); if (p) pts.push(p); }
    });
    if (!pts.length) return;
    if (syncJump) setJumpActive(r);
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    fitBBox(Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys), 1.35, true);
  }

  function setJumpActive(r) {
    mapJumps.querySelectorAll('.jump').forEach(b => {
      const on = b.dataset.jump === r;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  // ---------- pins & clustering ----------
  function buildClusters(items, sw) {
    const cell = sw < 480 ? 26 : 22;
    const gridMap = new Map();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const key = Math.floor(it.px / cell) + ':' + Math.floor(it.py / cell);
      let g = gridMap.get(key);
      if (!g) { g = []; gridMap.set(key, g); }
      g.push(it);
    }
    const out = [];
    gridMap.forEach(g => {
      if (g.length === 1) {
        out.push({ type: 'single', s: g[0].s, px: g[0].px, py: g[0].py });
      } else {
        let sx = 0, sy = 0;
        const counts = {};
        g.forEach(it => { sx += it.px; sy += it.py; counts[it.s.genre] = (counts[it.s.genre] || 0) + 1; });
        const genres = Object.keys(counts);
        genres.sort((a, b) => counts[b] - counts[a]);
        out.push({
          type: 'cluster', members: g.map(it => it.s), px: sx / g.length, py: sy / g.length,
          genre: genres[0], mixed: genres.length > 1
        });
      }
    });
    return out;
  }

  function updateMapHeader(list) {
    list = list || filtered();
    let cc = {};
    list.forEach(s => { cc[s.cc] = 1; });
    mapCount.textContent = list.length + '곳 · ' + Object.keys(cc).length + '개국';
    mapEmpty.hidden = list.length > 0;
  }

  function layoutPins() {
    if (!mapReady) return;
    const { w: sw, h: sh } = stageSize();
    if (!sw || !sh) return;
    const list = filtered();
    updateMapHeader(list);
    const hh = view.w * sh / sw;
    const x0 = view.cx - view.w / 2;
    const y0 = view.cy - hh / 2;
    const scale = sw / view.w;
    const items = [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const p = PTS.get(s.id);
      if (!p) continue;
      const px = (p.x - x0) * scale;
      const py = (p.y - y0) * scale;
      if (px < -26 || px > sw + 26 || py < -26 || py > sh + 26) continue;
      items.push({ s: s, px: px, py: py });
    }
    view.clusters = buildClusters(items, sw);
    let html = '';
    for (let i = 0; i < view.clusters.length; i++) {
      const c = view.clusters[i];
      if (c.type !== 'cluster') continue;
      html += '<button class="pin pin-cluster genre-' + c.genre + (c.mixed ? ' is-mixed' : '') + '" type="button" data-cluster="' + i + '"' +
        ' style="left:' + c.px.toFixed(1) + 'px;top:' + c.py.toFixed(1) + 'px"' +
        ' aria-label="' + c.members.length + '개 방송국 모음 — 눌러서 확대">' +
        '<span>' + c.members.length + '</span></button>';
    }
    for (let i = 0; i < view.clusters.length; i++) {
      const c = view.clusters[i];
      if (c.type !== 'single') continue;
      const s = c.s;
      let cls = 'pin genre-' + s.genre;
      if (s.id === state.mapSelected) cls += ' is-selected';
      if (s.id === state.currentId && state.playing) cls += ' is-playing';
      const label = s.name + ' — ' + placeMeta(s) + ' 방송 열기';
      html += '<button class="' + cls + '" type="button" data-id="' + s.id + '"' +
        ' style="left:' + c.px.toFixed(1) + 'px;top:' + c.py.toFixed(1) + 'px"' +
        ' aria-label="' + esc(label) + '" title="' + esc(s.name) + '"></button>';
    }
    mapPins.innerHTML = html;
  }

  function scheduleLayout() {
    if (layoutRaf) return;
    layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; layoutPins(); });
  }

  // ---------- map station card ----------
  function renderMapCard() {
    const s = state.mapSelected ? byId.get(state.mapSelected) : null;
    if (!s) { mapCard.hidden = true; return; }
    const fav = state.favorites.has(s.id);
    const isCur = state.currentId === s.id;
    const playing = isCur && state.playing;
    const connecting = isCur && state.connecting;
    mapCard.className = 'map-card genre-' + s.genre;
    mapCard.innerHTML =
      '<div class="mc-top">' +
        '<span class="mc-art" aria-hidden="true">' + esc(initialOf(s.name)) + '</span>' +
        '<div class="mc-text">' +
          '<p class="mc-name">' + esc(s.name) + '</p>' +
          '<p class="mc-meta">' + esc(placeMeta(s)) + ' · ' + s.bitrate + 'k ' + esc(s.codec) + '</p>' +
        '</div>' +
        '<button class="mc-heart' + (fav ? ' is-fav' : '') + '" type="button" data-action="mc-fav" data-id="' + s.id + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '즐겨찾기 해제' : '즐겨찾기 추가') + ': ' + esc(s.name) + '">' +
          '<svg class="icon"><use href="' + (fav ? '#i-heart-fill' : '#i-heart') + '"/></svg>' +
        '</button>' +
        '<button class="mc-close" type="button" data-action="mc-close" aria-label="카드 닫기">' +
          '<svg class="icon"><use href="#i-close"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="mc-actions">' +
        '<button class="mc-play' + (playing ? ' is-playing' : '') + '" type="button" data-action="mc-play" data-id="' + s.id + '">' +
          (connecting
            ? '<span class="spinner" aria-hidden="true"></span> 연결 중…'
            : '<svg class="icon"><use href="' + (playing ? '#i-pause' : '#i-play') + '"/></svg> ' + (playing ? '일시정지' : '지금 듣기')) +
        '</button>' +
        '<span class="live-tag">' + liveTagHTML(playing, connecting) + '</span>' +
      '</div>';
    mapCard.hidden = false;
  }

  function openMapCard(id) {
    const s = byId.get(id);
    if (!s) return;
    state.mapSelected = id;
    renderMapCard();
    mapPins.querySelectorAll('.pin[data-id]').forEach(p => {
      p.classList.toggle('is-selected', p.dataset.id === id);
    });
  }

  function closeMapCard() {
    if (!state.mapSelected) return;
    state.mapSelected = null;
    mapCard.hidden = true;
    mapPins.querySelectorAll('.pin.is-selected').forEach(p => p.classList.remove('is-selected'));
  }

  function syncMapUI() {
    if (!mapReady) return;
    mapPins.querySelectorAll('.pin[data-id]').forEach(p => {
      const id = p.dataset.id;
      p.classList.toggle('is-selected', id === state.mapSelected);
      p.classList.toggle('is-playing', id === state.currentId && state.playing);
    });
    if (state.mapSelected && !mapCard.hidden) renderMapCard();
  }

  mapPins.addEventListener('click', e => {
    const pin = e.target.closest('.pin');
    if (!pin) return;
    if (pin.dataset.cluster !== undefined) {
      const c = view.clusters[Number(pin.dataset.cluster)];
      if (c && c.members) {
        const pts = c.members.map(s => PTS.get(s.id)).filter(Boolean);
        if (!pts.length) return;
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        fitBBox(Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys), 1.9, true);
      }
      return;
    }
    if (pin.dataset.id) openMapCard(pin.dataset.id);
  });

  mapCard.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    const id = btn.dataset.id || state.mapSelected;
    if (act === 'mc-close') { closeMapCard(); return; }
    if (act === 'mc-fav') { toggleFav(id); return; }
    if (act === 'mc-play') {
      if (id === state.currentId && (state.playing || state.connecting)) pausePlayback();
      else tune(id);
    }
  });

  // ---------- map gestures: drag / pinch / wheel ----------
  const pointers = new Map();
  let dragState = null;
  let pinchState = null;

  function zoomAtPoint(clientX, clientY, factor, animate) {
    const rect = mapStage.getBoundingClientRect();
    const { w: sw, h: sh } = stageSize();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const scale = sw / view.w;
    const hh = view.w * sh / sw;
    const mx = view.cx - view.w / 2 + px / scale;
    const my = view.cy - hh / 2 + py / scale;
    const nw = Math.max(90, Math.min(fitWorld(), view.w * factor));
    const nscale = sw / nw;
    const nh = nw * sh / sw;
    const target = { cx: mx - (px / nscale - nw / 2), cy: my - (py / nscale - nh / 2), w: nw };
    if (animate) {
      animateTo(target, 280);
    } else {
      const c = clampTarget(target);
      view.cx = c.cx; view.cy = c.cy; view.w = c.w;
      syncViewBox();
      scheduleLayout();
    }
  }

  mapStage.addEventListener('pointerdown', e => {
    if (e.target.closest('.pin, .map-card, .map-tools')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { mapStage.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (view.anim) { stopAnim(); syncViewBox(); layoutPins(); }
    if (pointers.size === 1) {
      dragState = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
      mapPins.style.transition = 'none';
    } else if (pointers.size === 2) {
      dragState = null;
      const arr = Array.from(pointers.values());
      const a = arr[0], b = arr[1];
      pinchState = {
        d: Math.hypot(a.x - b.x, a.y - b.y), w: view.w, cx: view.cx, cy: view.cy,
        mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2
      };
      mapPins.classList.add('is-pinching');
    }
  });

  mapStage.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { w: sw, h: sh } = stageSize();
    if (pinchState && pointers.size >= 2) {
      const arr = Array.from(pointers.values());
      const a = arr[0], b = arr[1];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchState.d > 0 && d > 0) {
        const ratio = pinchState.d / d;
        const nw = Math.max(90, Math.min(fitWorld(), pinchState.w * ratio));
        const nh = nw * sh / sw;
        const rect = mapStage.getBoundingClientRect();
        const px = pinchState.mx - rect.left;
        const py = pinchState.my - rect.top;
        const initScale = sw / pinchState.w;
        const initH = pinchState.w * sh / sw;
        const mx = pinchState.cx - pinchState.w / 2 + px / initScale;
        const my = pinchState.cy - initH / 2 + py / initScale;
        const nscale = sw / nw;
        view.w = nw;
        view.cx = mx - (px / nscale - nw / 2);
        view.cy = my - (py / nscale - nh / 2);
        clampView();
        syncViewBox();
      }
      return;
    }
    if (dragState && dragState.id === e.pointerId) {
      const dx = e.clientX - dragState.x;
      const dy = e.clientY - dragState.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragState.moved = true;
      const scale = sw / view.w;
      view.cx = dragState.cx - dx / scale;
      view.cy = dragState.cy - dy / scale;
      clampView();
      syncViewBox();
      if (dragState.moved) {
        mapStage.classList.add('is-dragging');
        const adx = (dragState.cx - view.cx) * scale;
        const ady = (dragState.cy - view.cy) * scale;
        mapPins.style.transform = 'translate(' + adx.toFixed(1) + 'px,' + ady.toFixed(1) + 'px)';
      }
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pinchState) {
      if (pointers.size < 2) {
        pinchState = null;
        mapPins.classList.remove('is-pinching');
        mapPins.style.transition = '';
        layoutPins();
      }
      if (pointers.size === 1) {
        const entry = Array.from(pointers.entries())[0];
        dragState = { id: entry[0], x: entry[1].x, y: entry[1].y, cx: view.cx, cy: view.cy, moved: true };
      }
      return;
    }
    if (dragState && dragState.id === e.pointerId) {
      const wasMoved = dragState.moved;
      dragState = null;
      mapStage.classList.remove('is-dragging');
      mapPins.style.transform = '';
      mapPins.style.transition = '';
      if (wasMoved) layoutPins();
      else if (e.type === 'pointerup') closeMapCard();
    }
  }
  mapStage.addEventListener('pointerup', endPointer);
  mapStage.addEventListener('pointercancel', endPointer);

  mapStage.addEventListener('wheel', e => {
    e.preventDefault();
    if (view.anim) { stopAnim(); syncViewBox(); layoutPins(); }
    zoomAtPoint(e.clientX, e.clientY, e.deltaY > 0 ? 1.14 : 0.88, false);
  }, { passive: false });

  mapStage.addEventListener('dblclick', e => {
    if (e.target.closest('.pin, .map-card, .map-tools')) return;
    zoomAtPoint(e.clientX, e.clientY, 0.62, true);
  });

  zoomIn.addEventListener('click', () => {
    animateTo({ cx: view.cx, cy: view.cy, w: view.w * 0.62 }, 280);
  });
  zoomOut.addEventListener('click', () => {
    animateTo({ cx: view.cx, cy: view.cy, w: view.w / 0.62 }, 280);
  });
  zoomReset.addEventListener('click', () => {
    setJumpActive('all');
    closeMapCard();
    animateTo({ cx: MAP_W / 2, cy: MAP_H / 2, w: fitWorld() }, 460);
  });

  mapJumps.addEventListener('click', e => {
    const b = e.target.closest('.jump');
    if (!b) return;
    const r = b.dataset.jump;
    if (r === 'all') {
      setJumpActive('all');
      closeMapCard();
      animateTo({ cx: MAP_W / 2, cy: MAP_H / 2, w: fitWorld() }, 480);
    } else {
      jumpToRegion(r, true);
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (state.view !== 'map' || !mapReady) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { clampView(); syncViewBox(); layoutPins(); }, 120);
  });

  // ---------- view switching ----------
  function setView(v, silent) {
    state.view = v === 'map' ? 'map' : 'list';
    write(KEYS.view, state.view);
    const isMap = state.view === 'map';
    viewListBtn.classList.toggle('is-active', !isMap);
    viewListBtn.setAttribute('aria-selected', String(!isMap));
    viewMapBtn.classList.toggle('is-active', isMap);
    viewMapBtn.setAttribute('aria-selected', String(isMap));
    listView.hidden = isMap;
    mapSection.hidden = !isMap;
    if (isMap) {
      updateVisible();
      if (!mapReady) initMap();
      updateMapHeader();
      requestAnimationFrame(() => {
        clampView();
        syncViewBox();
        layoutPins();
        // bring the map view into the viewport (controls stay visible above it)
        try {
          const ctrl = document.querySelector('.controls');
          if (ctrl) {
            const top = window.scrollY + ctrl.getBoundingClientRect().top - 8;
            if (top > window.scrollY + 4) window.scrollTo({ top: top, behavior: 'smooth' });
          }
        } catch (err) {}
      });
    } else if (!silent) {
      renderGrid();
    }
  }

  function onFilterChange() {
    updateVisible();
    if (state.view === 'map') {
      if (state.mapSelected && state.visible.indexOf(state.mapSelected) === -1) {
        state.mapSelected = null;
        mapCard.hidden = true;
      }
      if (mapReady) layoutPins();
    } else {
      renderGrid();
    }
  }

  // ---------- events ----------
  genreTabs.addEventListener('click', e => {
    const tab = e.target.closest('.genre-tab');
    if (!tab) return;
    state.genre = tab.dataset.genre;
    renderTabs();
    onFilterChange();
  });

  favToggle.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    renderFavToggle();
    onFilterChange();
  });

  regionRow.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.region = chip.dataset.region;
    renderChips();
    onFilterChange();
    if (state.view === 'map' && mapReady) {
      if (state.region === 'all') {
        setJumpActive('all');
        closeMapCard();
        animateTo({ cx: MAP_W / 2, cy: MAP_H / 2, w: fitWorld() }, 480);
      } else if (['us', 'europe', 'brazil', 'korjpn'].indexOf(state.region) !== -1) {
        jumpToRegion(state.region, true);
      } else {
        setJumpActive('');
        jumpToRegion(state.region, false);
      }
    }
  });

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim();
    searchClear.hidden = !searchInput.value;
    onFilterChange();
  });
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      state.query = '';
      searchClear.hidden = true;
      onFilterChange();
    }
  });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.query = '';
    searchClear.hidden = true;
    onFilterChange();
    try { searchInput.focus(); } catch (e) {}
  });

  viewToggle.addEventListener('click', e => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    if (btn.dataset.view === state.view) return;
    setView(btn.dataset.view);
  });

  grid.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.action === 'fav') toggleFav(id);
    else if (btn.dataset.action === 'play') {
      if (id === state.currentId && (state.playing || state.connecting)) pausePlayback();
      else tune(id);
    }
  });

  $('emptyReset').addEventListener('click', () => {
    state.genre = 'all';
    state.region = 'all';
    state.favoritesOnly = false;
    state.query = '';
    searchInput.value = '';
    searchClear.hidden = true;
    renderTabs();
    renderChips();
    renderFavToggle();
    onFilterChange();
  });

  heroPlay.addEventListener('click', togglePlayback);
  playBtn.addEventListener('click', togglePlayback);
  playerFav.addEventListener('click', () => toggleFav(state.currentId));
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));

  muteBtn.addEventListener('click', () => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    if (!state.muted && state.volume === 0) {
      state.volume = 0.8;
      audio.volume = state.volume;
      write(KEYS.vol, String(state.volume));
    }
    write(KEYS.muted, state.muted ? '1' : '0');
    renderVolume();
  });

  volumeSlider.addEventListener('input', () => {
    state.volume = Math.min(1, Math.max(0, Number(volumeSlider.value) / 100));
    if (state.muted && state.volume > 0) {
      state.muted = false;
      audio.muted = false;
      write(KEYS.muted, '0');
    }
    audio.volume = state.volume;
    write(KEYS.vol, String(state.volume));
    renderVolume();
  });

  sleepBtn.addEventListener('click', e => {
    e.stopPropagation();
    openSleepPop(sleepPop.hidden);
  });
  sleepOpts.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    setSleep(Number(b.dataset.min));
  });
  document.addEventListener('click', e => {
    if (!sleepPop.hidden && !e.target.closest('.mp-sleep')) openSleepPop(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !sleepPop.hidden) { openSleepPop(false); sleepBtn.focus(); return; }
  });

  themeToggle.addEventListener('click', () => {
    state.theme = isDarkEffective() ? 'light' : 'dark';
    write(KEYS.theme, state.theme);
    applyTheme();
  });
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (state.theme === 'auto') applyTheme(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.isContentEditable)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlayback(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  // ---------- init ----------
  function init() {
    applyTheme();
    renderVolume();
    renderSleep();
    renderTabs();
    renderChips();
    renderGrid();
    renderPlayer();

    // hide region chips that have no stations
    const counts = {};
    STATIONS.forEach(s => { counts[s.region] = (counts[s.region] || 0) + 1; });
    regionRow.querySelectorAll('.chip').forEach(chip => {
      const r = chip.dataset.region;
      if (r !== 'all' && !counts[r]) chip.hidden = true;
    });

    // footer note with real numbers
    const ccSet = new Set(STATIONS.map(s => s.cc));
    if (footerNote) {
      footerNote.textContent = 'Pastel Radio — 광고도, 추적도, 로그인도 없어요. 전 세계 ' + ccSet.size + '개국 ' + STATIONS.length + '개의 공개 라디오 스트림은 모두 HTTPS로 검증했어요.';
    }

    setView(state.view, true);
    if (state.view === 'list') renderGrid();

    setInterval(sleepTick, 500);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  init();
})();
