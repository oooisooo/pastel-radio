/* ============================================================
   Pastel Radio — app logic (vanilla JS, no dependencies)
   ============================================================ */
(function () {
  'use strict';

  const STATIONS = Array.isArray(window.PASTEL_STATIONS) ? window.PASTEL_STATIONS : [];
  const byId = new Map(STATIONS.map(s => [s.id, s]));
  if (!STATIONS.length) return;

  const GENRE_KO = { all: '전체', jazz: '재즈', classical: '클래식', indie: '인디', brazil: '브라질' };
  const REGION_EN = { all: 'All', us: 'US', europe: 'Europe', brazil: 'Brazil', asia: 'Korea/Japan', other: 'Other' };
  const KEYS = {
    fav: 'pastel-radio:favorites',
    last: 'pastel-radio:last',
    vol: 'pastel-radio:volume',
    muted: 'pastel-radio:muted',
    theme: 'pastel-radio:theme'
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
    theme: read(KEYS.theme, 'auto')
  };

  // ---------- elements ----------
  const audio = $('audio');
  const grid = $('stationGrid');
  const emptyState = $('emptyState');
  const listTitle = $('listTitle');
  const listCount = $('listCount');
  const listNote = $('listNote');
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
  function filtered() {
    return STATIONS.filter(s =>
      (state.genre === 'all' || s.genre === state.genre) &&
      (state.region === 'all' || s.region === state.region) &&
      (!state.favoritesOnly || state.favorites.has(s.id))
    );
  }

  function listTitleText() {
    if (state.favoritesOnly) return '♥ 즐겨찾기';
    const base = state.genre === 'all' ? '전체 방송' : `${GENRE_KO[state.genre]} 방송`;
    return state.region === 'all' ? base : `${base} · ${REGION_EN[state.region]}`;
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
              '<p class="card-place">' + esc(s.city) + ' · ' + esc(s.country) + '</p>' +
            '</div>' +
            '<button class="heart-btn" type="button" data-action="fav" data-id="' + s.id + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '즐겨찾기 해제' : '즐겨찾기 추가') + ': ' + esc(s.name) + '" title="즐겨찾기">' +
              '<svg class="icon"><use href="' + (fav ? '#i-heart-fill' : '#i-heart') + '"/></svg>' +
            '</button>' +
          '</div>' +
          '<p class="card-blurb">' + esc(s.blurb) + '</p>' +
          '<div class="card-foot">' +
            '<span class="badge">' + s.bitrate + ' kbps · ' + esc(s.codec) + '</span>' +
            '<span class="live-tag"><i class="live-dot" aria-hidden="true"></i> LIVE</span>' +
            '<button class="play-btn" type="button" data-action="play" data-id="' + s.id + '" aria-label="재생: ' + esc(s.name) + '">' +
              '<svg class="icon"><use href="#i-play"/></svg>' +
            '</button>' +
          '</div>' +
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
      if (state.favoritesOnly && state.favorites.size === 0) {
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
    mpSub.textContent = GENRE_KO[s.genre] + ' · ' + s.city + ' · ' + s.country;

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
          artist: GENRE_KO[s.genre] + ' · ' + s.city,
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
    if (state.favoritesOnly) renderGrid();
    else updateCardStates();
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

  // ---------- events ----------
  genreTabs.addEventListener('click', e => {
    const tab = e.target.closest('.genre-tab');
    if (!tab) return;
    state.genre = tab.dataset.genre;
    renderTabs();
    renderGrid();
  });

  favToggle.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    renderFavToggle();
    renderGrid();
  });

  regionRow.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.region = chip.dataset.region;
    renderChips();
    renderGrid();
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
    renderTabs();
    renderChips();
    renderFavToggle();
    renderGrid();
  });

  heroPlay.addEventListener('click', togglePlayback);
  playBtn.addEventListener('click', togglePlayback);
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
    setInterval(sleepTick, 500);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  init();
})();
