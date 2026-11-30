(() => {
  'use strict';

  const PREFS = window.PREFS;
  const REGIONS = window.REGIONS;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STORE_KEY = 'todoufukenquiz.v1';
  const VIEW_PAD = 0.38; // 対象の県のまわりに見せる余白（県の大きさに対する割合）

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // ---------------------------------------------------------------- 保存
  const store = (() => {
    let data = { penOnly: true, stats: {} };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) data = Object.assign(data, JSON.parse(raw));
    } catch (e) { /* 保存できない環境でも動かす */ }
    return {
      data,
      save() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* noop */ }
      },
    };
  })();

  // 'ok' = おぼえた / 'ng' = にがて / 'new' = まだ
  const statusOf = (pref) => {
    const s = store.data.stats[pref.code];
    if (!s) return 'new';
    return s.last ? 'ok' : 'ng';
  };

  const ruby = (text, kana) => `<ruby>${text}<rt>${kana}</rt></ruby>`;

  // ---------------------------------------------------------------- 入力の種類
  // ペンだけモードでは指・てのひら(touch)を無視する。マウスはPCでの確認用に常に許可。
  const canDraw = (ev) => {
    if (ev.pointerType === 'touch' && store.data.penOnly) {
      toast('ペンで かいてね');
      return false;
    }
    return ev.isPrimary !== false || ev.pointerType === 'pen';
  };

  let toastTimer = 0;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 1800);
  }

  // ---------------------------------------------------------------- 手書きパッド
  class Pad {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.strokes = []; // [[{x, y, p}]] 座標は CSS px
      this.current = null;
      this.locked = false;
      this.pointerId = null;

      canvas.addEventListener('pointerdown', (ev) => this.down(ev));
      canvas.addEventListener('pointermove', (ev) => this.move(ev));
      canvas.addEventListener('pointerup', (ev) => this.up(ev));
      canvas.addEventListener('pointercancel', (ev) => this.up(ev));
      new ResizeObserver(() => this.resize()).observe(canvas);
    }

    resize() {
      const dpr = window.devicePixelRatio || 1;
      const { width, height } = this.canvas.getBoundingClientRect();
      if (!width || !height) return;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redraw();
    }

    point(ev) {
      const r = this.canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top, p: ev.pointerType === 'pen' ? ev.pressure : 0.5 };
    }

    down(ev) {
      ev.preventDefault();
      if (this.locked || this.pointerId !== null || !canDraw(ev)) return;
      this.pointerId = ev.pointerId;
      try { this.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      this.current = [this.point(ev)];
      this.strokes.push(this.current);
      this.drawSegment(this.current, 0);
    }

    move(ev) {
      if (ev.pointerId !== this.pointerId || !this.current) return;
      ev.preventDefault();
      const events = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
      for (const e of events.length ? events : [ev]) {
        this.current.push(this.point(e));
        this.drawSegment(this.current, this.current.length - 1);
      }
    }

    up(ev) {
      if (ev.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.current = null;
    }

    drawSegment(stroke, i) {
      const ctx = this.ctx;
      const b = stroke[i];
      const a = stroke[i - 1] || b;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 2.5 + 3.5 * (a.p + b.p) / 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x + (i === 0 ? 0.01 : 0), b.y);
      ctx.stroke();
    }

    redraw() {
      const { width, height } = this.canvas.getBoundingClientRect();
      this.ctx.clearRect(0, 0, width, height);
      for (const s of this.strokes) for (let i = 0; i < s.length; i++) this.drawSegment(s, i);
    }

    clear() {
      this.strokes = [];
      this.current = null;
      this.pointerId = null;
      this.redraw();
    }

    get empty() { return this.strokes.length === 0; }
  }

  // ---------------------------------------------------------------- 地図
  const map = (() => {
    const svg = $('#map');
    const land = $('#map-land');
    const marks = $('#map-marks');
    const paths = new Map();
    let pref = null;
    let guess = null; // 子どもがつけたしるし（地図の座標）
    let revealed = false;
    let pointerId = null;

    for (const p of PREFS) {
      const el = document.createElementNS(SVG_NS, 'path');
      el.setAttribute('d', p.d);
      land.appendChild(el);
      paths.set(p.code, el);
    }

    const toMap = (ev) => {
      const m = svg.getScreenCTM();
      if (!m) return null;
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
      return [pt.x, pt.y];
    };
    // 画面上の 1px が地図座標でいくつか
    const unit = () => {
      const m = svg.getScreenCTM();
      return m && m.a ? 1 / m.a : 1;
    };

    const el = (name, attrs) => {
      const e = document.createElementNS(SVG_NS, name);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    };

    function render() {
      marks.textContent = '';
      if (!pref) return;
      const u = unit();
      if (revealed) {
        const [cx, cy] = pref.pt;
        marks.appendChild(el('circle', {
          cx, cy, r: pref.tol, fill: 'rgba(30,158,90,.18)', stroke: '#1e9e5a',
          'stroke-width': 2 * u, 'stroke-dasharray': `${6 * u} ${5 * u}`,
        }));
        if (guess) {
          marks.appendChild(el('line', {
            x1: guess[0], y1: guess[1], x2: cx, y2: cy,
            stroke: '#666', 'stroke-width': 1.5 * u, 'stroke-dasharray': `${4 * u} ${4 * u}`,
          }));
        }
        marks.appendChild(el('circle', { cx, cy, r: 7 * u, fill: '#1e9e5a', stroke: '#fff', 'stroke-width': 2.5 * u }));
        const label = el('text', {
          x: cx, y: cy - 14 * u, 'text-anchor': 'middle', 'font-size': 24 * u, 'font-weight': 700,
          fill: '#14713f', stroke: '#fff', 'stroke-width': 5 * u, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
        });
        label.textContent = pref.capital;
        marks.appendChild(label);
      }
      if (guess) {
        const [x, y] = guess;
        const r = 11 * u;
        marks.appendChild(el('circle', { cx: x, cy: y, r, fill: 'rgba(226,72,61,.25)', stroke: '#e2483d', 'stroke-width': 3.5 * u }));
        marks.appendChild(el('circle', { cx: x, cy: y, r: 3 * u, fill: '#e2483d' }));
      }
    }

    function place(ev) {
      const pt = toMap(ev);
      if (!pt) return;
      guess = pt;
      render();
    }

    svg.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (revealed || pointerId !== null || !canDraw(ev)) return;
      pointerId = ev.pointerId;
      try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      place(ev);
    });
    svg.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      place(ev);
    });
    const end = (ev) => { if (ev.pointerId === pointerId) pointerId = null; };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    new ResizeObserver(render).observe(svg);

    return {
      show(p) {
        if (pref) paths.get(pref.code).classList.remove('target');
        pref = p;
        guess = null;
        revealed = false;
        pointerId = null;
        const target = paths.get(p.code);
        target.classList.add('target');
        land.appendChild(target); // 対象の県の線をいちばん上に
        const [x, y, w, h] = p.box;
        const pad = Math.max(w, h) * VIEW_PAD;
        svg.setAttribute('viewBox', `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`);
        render();
      },
      get hasGuess() { return guess !== null; },
      // こたえを表示して、位置が合っているかを返す
      reveal() {
        revealed = true;
        render();
        if (!guess) return false;
        return Math.hypot(guess[0] - pref.pt[0], guess[1] - pref.pt[1]) <= pref.tol;
      },
    };
  })();

  // ---------------------------------------------------------------- 画面切りかえ
  function showScreen(id) {
    for (const s of $$('.screen')) s.hidden = s.id !== id;
  }

  // ---------------------------------------------------------------- ホーム
  function renderHome() {
    const box = $('#regions');
    box.textContent = '';
    for (const region of REGIONS) {
      const prefs = PREFS.filter((p) => p.region === region.id);
      const done = prefs.filter((p) => statusOf(p) === 'ok').length;
      const btn = document.createElement('button');
      btn.className = 'region';
      btn.innerHTML =
        `<span class="region-name">${ruby(region.name, region.kana)}</span>` +
        `<span class="region-count">おぼえた <b>${done}</b> / ${prefs.length}</span>` +
        `<span class="dots">${prefs.map((p) => `<span class="dot ${statusOf(p)}">${p.name.replace(/[都府県]$/, '')}</span>`).join('')}</span>`;
      btn.addEventListener('click', () => startQuiz(prefs));
      box.appendChild(btn);
    }
    const doneAll = PREFS.filter((p) => statusOf(p) === 'ok').length;
    const weak = weakPrefs();
    $('#btn-all').innerHTML = `${ruby('全国', 'ぜんこく')} 47もん<small>おぼえた ${doneAll} / 47</small>`;
    $('#btn-weak').innerHTML = `にがてを ふくしゅう<small>${weak.length ? `${weak.length}もん` : 'いまは ありません'}</small>`;
    $('#btn-weak').disabled = weak.length === 0;
    $('#pen-only').checked = store.data.penOnly;
    showScreen('home');
  }

  // まちがえた回数が多い順（同じなら ランダム）
  function weakPrefs() {
    return shuffle(PREFS.filter((p) => statusOf(p) === 'ng'))
      .sort((a, b) => store.data.stats[b.code].ng - store.data.stats[a.code].ng);
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------------------------------------------------------------- クイズ
  const pads = {
    pref: new Pad($('#q-pref .pad')),
    city: new Pad($('#q-city .pad')),
  };
  const quiz = { list: [], index: 0, results: [], graded: null };

  function startQuiz(prefs, { keepOrder = false } = {}) {
    quiz.list = keepOrder ? prefs.slice() : shuffle(prefs);
    quiz.index = 0;
    quiz.results = [];
    showScreen('quiz');
    showQuestion();
  }

  function showQuestion() {
    const pref = quiz.list[quiz.index];
    quiz.graded = null;
    $('#progress').textContent = `${quiz.index + 1} / ${quiz.list.length}`;
    map.show(pref);
    for (const key of ['pref', 'city']) {
      const q = $(`#q-${key}`);
      pads[key].clear();
      pads[key].locked = false;
      q.classList.remove('locked');
      $('.answer', q).hidden = true;
      $('.erase', q).hidden = false;
      for (const m of $$('.mark', q)) m.classList.remove('on');
    }
    $('#pos-result').hidden = true;
    $('#hint').textContent = '';
    $('#btn-check').hidden = false;
    $('#btn-next').hidden = true;
  }

  function check() {
    const pref = quiz.list[quiz.index];
    const posOk = map.reveal();
    quiz.graded = { pos: posOk, pref: null, city: null };

    const pos = $('#pos-result');
    pos.hidden = false;
    pos.className = `pos-result ${posOk ? 'ok' : 'ng'}`;
    pos.textContent = posOk ? '① ばしょ ○ せいかい！' : (map.hasGuess ? '① ばしょ × おしい…' : '① ばしょ × しるしが ないよ');

    const answers = { pref: ruby(pref.name, pref.kana), city: ruby(pref.capital, pref.capitalKana) };
    for (const key of ['pref', 'city']) {
      const q = $(`#q-${key}`);
      pads[key].locked = true;
      q.classList.add('locked');
      $('.erase', q).hidden = true;
      $('.answer-text', q).innerHTML = answers[key];
      $('.answer', q).hidden = false;
    }
    $('#hint').textContent = 'じぶんの こたえと くらべて ○か × を おしてね';
    $('#btn-check').hidden = true;
    $('#btn-next').hidden = false;
    $('#btn-next').disabled = true;
    $('#btn-next').textContent = quiz.index + 1 < quiz.list.length ? 'つぎへ →' : 'けっかを みる';
  }

  function selfMark(key, value, btn) {
    if (!quiz.graded) return;
    quiz.graded[key] = value;
    for (const m of $$('.mark', $(`#q-${key}`))) m.classList.toggle('on', m === btn);
    const done = quiz.graded.pref !== null && quiz.graded.city !== null;
    $('#btn-next').disabled = !done;
    if (done) $('#hint').textContent = '';
  }

  function next() {
    const pref = quiz.list[quiz.index];
    const g = quiz.graded;
    const ok = g.pos && g.pref && g.city;
    const s = store.data.stats[pref.code] || { n: 0, ng: 0, last: 0 };
    s.n += 1;
    if (!ok) s.ng += 1;
    s.last = ok ? 1 : 0;
    store.data.stats[pref.code] = s;
    store.save();
    quiz.results.push({ pref, ok, pos: g.pos, name: g.pref, city: g.city });

    quiz.index += 1;
    if (quiz.index < quiz.list.length) showQuestion();
    else showResult();
  }

  // ---------------------------------------------------------------- けっか
  function showResult() {
    const total = quiz.results.length;
    const okCount = quiz.results.filter((r) => r.ok).length;
    $('#score').innerHTML = `${okCount}<small> / ${total} もん せいかい</small>`;
    $('#score-msg').textContent =
      okCount === total ? 'ぜんぶ せいかい！ すごい！！'
        : okCount >= total * 0.7 ? 'あと すこし！ よく できました'
          : 'まちがえた ところを もういちど やってみよう';
    const mark = (v) => (v ? '○' : '×');
    $('#result-list').innerHTML = quiz.results.map((r) =>
      `<div class="result-item ${r.ok ? 'ok' : 'ng'}">` +
      `<span class="badge">${mark(r.ok)}</span>` +
      `<span>${r.pref.name}<br><b>${r.pref.capital}</b></span>` +
      `<span class="parts">ばしょ${mark(r.pos)} けん${mark(r.name)} し${mark(r.city)}</span>` +
      '</div>').join('');
    $('#btn-retry').hidden = okCount === total;
    showScreen('result');
  }

  // ---------------------------------------------------------------- イベント
  $('#btn-all').addEventListener('click', () => startQuiz(PREFS));
  $('#btn-weak').addEventListener('click', () => startQuiz(weakPrefs(), { keepOrder: true }));
  $('#btn-check').addEventListener('click', () => {
    if (!map.hasGuess && pads.pref.empty && pads.city.empty) {
      toast('まず こたえを かいてみよう');
      return;
    }
    check();
  });
  $('#btn-next').addEventListener('click', next);
  $('#btn-quit').addEventListener('click', () => {
    if (quiz.results.length === 0 || confirm('クイズを やめて さいしょに もどりますか？')) renderHome();
  });
  $('#btn-home').addEventListener('click', renderHome);
  $('#btn-retry').addEventListener('click', () => startQuiz(quiz.results.filter((r) => !r.ok).map((r) => r.pref)));
  for (const btn of $$('.erase')) btn.addEventListener('click', () => pads[btn.dataset.pad].clear());
  for (const key of ['pref', 'city']) {
    for (const btn of $$('.mark', $(`#q-${key}`))) {
      btn.addEventListener('click', () => selfMark(key, btn.dataset.v === '1', btn));
    }
  }
  $('#pen-only').addEventListener('change', (ev) => {
    store.data.penOnly = ev.target.checked;
    store.save();
  });
  $('#btn-reset').addEventListener('click', () => {
    if (!confirm('これまでの きろくを ぜんぶ けしますか？')) return;
    store.data.stats = {};
    store.save();
    renderHome();
  });

  // ピンチ・ダブルタップでの拡大、長押しメニュー、スクロールのはね返りを止める
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'selectstart', 'dblclick']) {
    document.addEventListener(type, (ev) => ev.preventDefault(), { passive: false });
  }
  document.addEventListener('touchmove', (ev) => {
    if (!ev.target.closest('#home, #result')) ev.preventDefault();
  }, { passive: false });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* オフライン対応なしで動かす */ });
  }

  renderHome();
})();
