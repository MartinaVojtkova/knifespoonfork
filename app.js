/* Knife · Spoon · Fork - daily cutlery order log.
 * Codes: K = knife, S = spoon, F = fork, read LEFT → RIGHT. MIX = no clean order.
 * Storage: Supabase REST (see config.js), or localStorage in demo mode. */
(() => {
  'use strict';

  // ------------------------------------------------------------------ constants
  const ORDERS = ['FKS', 'FSK', 'KFS', 'KSF', 'SFK', 'SKF'];
  const ALL = [...ORDERS, 'MIX'];
  const UT = ['K', 'S', 'F'];
  const NAME = { K: 'KNIFE', S: 'SPOON', F: 'FORK' };
  const POS = ['LEFT', 'MIDDLE', 'RIGHT'];
  const WD = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const css = getComputedStyle(document.documentElement);
  const COLOR = Object.fromEntries(ALL.map(o => [o, css.getPropertyValue('--o-' + o).trim()]));
  const LS_DATA = 'ksf.entries.v1';
  
  // Utensil icons (smooth vector), viewBox 20 × 60, head at the top.
  const HANDLE = 'M8.7 21 C9 27 8.6 33 8 39 C7.3 46 7 52 7.4 56 C7.8 59.2 12.2 59.2 12.6 56 C13 52 12.7 46 12 39 C11.4 33 11 27 11.3 21 Z';
  const ICON = {
    K: '<path d="M7.6 33 V9.5 C7.6 5.5 9.6 2.6 12.4 1.8 C14.4 6.5 14.8 19 13.8 33 Z"/>' +
       '<rect x="6.8" y="32.4" width="7.8" height="3" rx="1.2"/>' +
       '<rect x="7.1" y="35.8" width="7.2" height="22.6" rx="3.6"/>',
    S: '<ellipse cx="10" cy="11.5" rx="7.2" ry="10"/>' + `<path d="${HANDLE}"/>`,
    F: [3.1, 7.1, 11.1, 15.1].map(x => `<rect x="${x}" y="1.5" width="1.9" height="13" rx=".95"/>`).join('') +
       '<path d="M3.1 12 H16.9 V14.5 C16.9 19.5 14.2 22 11.4 23 H8.6 C5.8 22 3.1 19.5 3.1 14.5 Z"/>' + `<path d="${HANDLE}"/>`,
  };
  const smoothSvg = u => `<svg viewBox="0 0 20 60" fill="currentColor" aria-hidden="true">${ICON[u]}</svg>`;

  // ---- Pixel-art mode (<body class="pixel">): shaded sprites + pixel props.
  const PIXEL = document.body.classList.contains('pixel');
  const INK = '#3a2f45';
  const STEEL = { hi: '#ffffff', lt: '#e6ebf0', md: '#c4ccd6', dk: '#8b96a4' };
  const rects = cells => cells.map(([x, y, w, c]) => `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`).join('');
  // mask: '#' = solid. Adds a 1px ink outline and shades each row left→right (highlight → shadow).
  function sprite(mask) {
    const H = mask.length, W = mask[0].length, cells = [];
    const on = (x, y) => y >= 0 && y < H && x >= 0 && x < W && mask[y][x] === '#';
    for (let y = -1; y <= H; y++) {
      let run = null;
      const flush = () => { if (run) { cells.push(run); run = null; } };
      for (let x = -1; x <= W; x++) {
        let c = null;
        if (on(x, y)) {
          let l = x, r = x;
          while (on(l - 1, y)) l--;
          while (on(r + 1, y)) r++;
          const t = r === l ? 0.5 : (x - l) / (r - l);
          c = r - l < 2 ? (t < 0.5 ? STEEL.lt : STEEL.md) : t < 0.2 ? STEEL.hi : t < 0.75 ? STEEL.md : STEEL.dk;
        } else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) c = INK;
        if (run && run[3] === c && run[0] + run[2] === x + 1) run[2]++;
        else { flush(); if (c) run = [x + 1, y + 1, 1, c]; }
      }
      flush();
    }
    return `<svg viewBox="0 0 ${W + 2} ${H + 2}" shape-rendering="crispEdges" aria-hidden="true">${rects(cells)}</svg>`;
  }
  const rep = (row, n) => Array(n).fill(row);
  const BIG = {
    K: sprite(['...#.....', '...##....', '...###...', '...####..', ...rep('...#####.', 11), '..######.', ...rep('...##....', 12)]),
    S: sprite(['...###...', '..#####..', ...rep('.#######.', 5), '..#####..', '...###...', ...rep('....#....', 7), ...rep('...###...', 10), '....#....']),
    F: sprite([...rep('.#.#.#.#.', 6), '.#######.', '.#######.', '..#####..', '...###...', ...rep('....#....', 6), ...rep('...###...', 10), '....#....']),
  };
  // small versions for chips, stickers and charts: 7 × 15, order-coloured, shaded right edge
  const MINI = {
    K: ['..#....', '..##...', '..###..', '..####.', '..####.', '..####.', '..####.', '..####.', '..####.', '..####.',
        '.#####.', '..##...', '..##...', '..##...', '..##...'],
    S: ['..###..', '.#####.', '.#####.', '.#####.', '..###..', '...#...', '...#...', '...#...', '...#...',
        '..###..', '..###..', '..###..', '..###..', '..###..', '...#...'],
    F: ['#.#.#.#', '#.#.#.#', '#.#.#.#', '#.#.#.#', '#######', '.#####.', '..###..', '...#...', '...#...', '...#...',
        '..###..', '..###..', '..###..', '..###..', '...#...'],
  };
  const miniCache = {};
  function miniSvg(u) {
    if (!miniCache[u]) {
      let body = '', shade = '';
      MINI[u].forEach((row, y) => [...row].forEach((c, x) => {
        if (c !== '#') return;
        body += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
        const edge = row[x + 1] !== '#' && row[x - 1] === '#';
        if (edge) shade += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      }));
      miniCache[u] = `<svg class="mini" viewBox="0 0 7 15" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${body}<g fill="#000" fill-opacity=".28">${shade}</g></svg>`;
    }
    return miniCache[u];
  }
  // MIXED in charts: a little dish rack with utensils sticking out every which way
  const RACK_MINI = (() => {
    const rows = [
      '#.#.#.......#....###.', '.#.#.#......##..#####', '..###.......###..###.', '...#........###..#...',
      '....#.......##..#....', '.....#......#..#.....', '#####################', '#...#...#...#...#...#',
      '#...#...#...#...#...#', '#####################', '#...#...#...#...#...#', '#...#...#...#...#...#',
      '#####################', '.###################.',
    ];
    let r = '';
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }));
    return `<svg class="mini rack-mini" viewBox="0 0 21 14" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
  })();
  const uSvg = PIXEL ? (u => BIG[u]) : smoothSvg;
  const chipSvg = PIXEL ? miniSvg : smoothSvg;
  // steel container (front) and grey dish rack, as pixel-art backgrounds
  function propSvg(W, H, colorAt) {
    const cells = [];
    for (let y = 0; y < H; y++) {
      let run = null;
      for (let x = 0; x < W; x++) {
        const c = colorAt(x, y);
        if (run && run[3] === c) run[2]++;
        else { if (run && run[3]) cells.push(run); run = [x, y, 1, c]; }
      }
      if (run && run[3]) cells.push(run);
    }
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${rects(cells)}</svg>`)}")`;
  }
  if (PIXEL) {
    const root = document.documentElement.style;
    root.setProperty('--can', propSvg(32, 34, (x, y) => {
      if (y <= 3) { // rim
        if (y === 0 || y === 3 || x === 0 || x === 31) return INK;
        return y === 1 ? STEEL.hi : STEEL.md;
      }
      const inset = 1 + Math.floor((y - 4) / 11), l = inset, r = 31 - inset;
      if (x < l || x > r) return null;
      if (x === l || x === r || y === 33) return INK;
      const t = (x - l) / (r - l);
      if (y === 4) return STEEL.dk;
      return t < 0.12 ? STEEL.dk : t < 0.26 ? STEEL.hi : t < 0.4 ? STEEL.lt : t < 0.72 ? STEEL.md : t < 0.84 ? STEEL.lt : STEEL.dk;
    }));
    root.setProperty('--rack', propSvg(66, 30, (x, y) => {
      if (x === 0 || x === 65 || y === 0 || y === 29) return INK;
      if (y <= 2) return y === 1 ? '#d5d9de' : '#a4aab2';
      if (y === 3) return INK;
      const hole = (x - 3) % 6 < 4 && x > 2 && x < 63 && (y - 5) % 5 < 3 && y > 4 && y < 27;
      if (hole) return (y - 5) % 5 === 0 ? '#22262e' : '#3b414c';
      return x < 3 || (x - 3) % 6 === 4 ? '#b3b9c1' : '#9299a3';
    }));
  }
  const label = o => o === 'MIX' ? 'MIXED / NO ORDER' : [...o].map(u => NAME[u]).join(' · ');
  function glyph(o) {
    if (o === 'MIX' && PIXEL) return `<span class="og mix" style="color:${COLOR.MIX}" role="img" aria-label="mixed">${RACK_MINI}</span>`;
    if (o === 'MIX') return `<span class="og mix" style="color:${COLOR.MIX}" role="img" aria-label="mixed">???</span>`;
    return `<span class="og" style="color:${COLOR[o]}" role="img" aria-label="${label(o).toLowerCase()}">${[...o].map(chipSvg).join('')}</span>`;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

  // ---------------------------------------------------------------------- dates
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const wdOf = k => (dateOf(k).getDay() + 6) % 7; // 0 = Monday
  const todayKey = () => keyOf(new Date());
  const isWeekend = k => wdOf(k) >= 5;
  const dayDiff = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);
  const pretty = k => { const d = dateOf(k); return `${WD[wdOf(k)]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
  const short = k => { const d = dateOf(k); return `${WD[wdOf(k)]} ${d.getDate()} ${MON[d.getMonth()]}`; };
  function prevWorkday(k) { do k = addDays(k, -1); while (isWeekend(k)); return k; }
  function nextWorkday(k) { do k = addDays(k, 1); while (isWeekend(k)); return k; }
  const lastWorkday = () => { const t = todayKey(); return isWeekend(t) ? prevWorkday(t) : t; }; // newest loggable day

  // -------------------------------------------------------------------- storage
  const cfg = window.KSF_CONFIG || {};
  const DEMO = !(cfg.supabaseUrl && cfg.supabaseKey);
  const base = DEMO ? '' : cfg.supabaseUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, '') + '/rest/v1/entries';
  function headers(extra) {
    const h = { apikey: cfg.supabaseKey, 'Content-Type': 'application/json', ...extra };
    if (/^eyJ/.test(cfg.supabaseKey)) h.Authorization = 'Bearer ' + cfg.supabaseKey; // legacy anon JWT
    return h;
  }
  async function check(res) {
    if (res.ok) return res;
    let msg = res.status + ' ' + res.statusText;
    try { const j = await res.json(); msg = j.message || j.hint || msg; } catch (_) { /* ignore */ }
    throw new Error(msg);
  }
  const store = {
    async list() {
      if (DEMO) return JSON.parse(localStorage.getItem(LS_DATA) || '[]');
      const out = [];
      for (let off = 0; ; off += 1000) {
        const res = await check(await fetch(`${base}?select=day,ord&order=day.asc&limit=1000&offset=${off}`, { headers: headers(), cache: 'no-store' }));
        const rows = await res.json();
        out.push(...rows);
        if (rows.length < 1000) return out;
      }
    },
    async upsert(rows) {
      if (DEMO) {
        const m = new Map(JSON.parse(localStorage.getItem(LS_DATA) || '[]').map(r => [r.day, r.ord]));
        rows.forEach(r => m.set(r.day, r.ord));
        localStorage.setItem(LS_DATA, JSON.stringify([...m].sort().map(([day, ord]) => ({ day, ord }))));
        return;
      }
      for (let i = 0; i < rows.length; i += 500) {
        await check(await fetch(`${base}?on_conflict=day`, {
          method: 'POST',
          headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify(rows.slice(i, i + 500)),
        }));
      }
    },
    // First log of a day. Fails with code 'taken' if somebody beat us to it.
    async insert(row) {
      if (DEMO) {
        const rows = JSON.parse(localStorage.getItem(LS_DATA) || '[]');
        if (rows.some(r => r.day === row.day)) throw Object.assign(new Error('already logged'), { code: 'taken' });
        rows.push(row); rows.sort((a, b) => a.day < b.day ? -1 : 1);
        localStorage.setItem(LS_DATA, JSON.stringify(rows));
        return;
      }
      const res = await fetch(base, { method: 'POST', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify(row) });
      if (res.status === 409) throw Object.assign(new Error('already logged'), { code: 'taken' });
      await check(res);
    },
    // Correction of an existing day.
    async update(row) {
      if (DEMO) return this.upsert([row]);
      const res = await check(await fetch(`${base}?day=eq.${encodeURIComponent(row.day)}`, {
        method: 'PATCH', headers: headers({ Prefer: 'return=representation' }), body: JSON.stringify({ ord: row.ord }),
      }));
      if (!(await res.json()).length) await this.insert(row); // it was deleted meanwhile
    },
    async remove(day) {
      if (DEMO) {
        const rows = JSON.parse(localStorage.getItem(LS_DATA) || '[]').filter(r => r.day !== day);
        localStorage.setItem(LS_DATA, JSON.stringify(rows));
        return;
      }
      await check(await fetch(`${base}?day=eq.${encodeURIComponent(day)}`, { method: 'DELETE', headers: headers({ Prefer: 'return=minimal' }) }));
    },
  };

  // ---------------------------------------------------------------------- state
  let entries = new Map();      // day -> ord
  let sel = lastWorkday();      // selected day (never a weekend)
  let draft = [null, null, null]; // utensil per container, left → right
  let mixed = false;
  let fresh = -1;                   // container whose label should animate in
  let editing = false;              // correcting an already-logged day
  const isLocked = () => entries.has(sel) && !editing;
  let busy = false;

  // ---------------------------------------------------------------------- entry
  const isEmpty = () => !mixed && draft.every(x => !x);
  function setDraftFromEntry() {
    const o = entries.get(sel);
    mixed = o === 'MIX';
    draft = o && o !== 'MIX' ? [...o] : [null, null, null];
  }
  const draftCode = () => mixed ? 'MIX' : draft.every(Boolean) ? draft.join('') : null;

  function renderEntry() {
    const t = todayKey();
    $('dateLabel').textContent = pretty(sel);
    const ago = dayDiff(sel, t);
    const rel = ago === 0 ? 'TODAY' : ago === 1 ? 'YESTERDAY' : `${ago} DAYS AGO`;
    const cur = entries.get(sel);
    const locked = isLocked();
    $('dateSub').innerHTML = esc(rel) + (editing ? ' · <span class="fixing">CORRECTING</span>' : cur ? ` · <span class="logged">LOGGED ✓</span>` : ' · NOT LOGGED');
    $('next').disabled = sel >= t;
    $('entry').classList.toggle('locked', locked);
    $('entry').classList.toggle('editing', editing);
    $('hint').innerHTML = locked
      ? (ago === 0 ? '<b>Today is done.</b> One entry per day, so come back tomorrow!' : '<b>This day is logged.</b>') +
        ' Spotted a mistake? Use <b>CORRECT A MISTAKE</b>.'
      : editing ? 'Rearrange the utensils to fix the entry, then save the correction.' : HINT;

    $('slots').classList.toggle('is-mixed', mixed);
    if (mixed) $('slots').innerHTML = rackHtml(locked);
    else $('slots').innerHTML = POS.map((p, i) => {
      const u = draft[i];
      const peek = u ? [u, u, u] : [];
      const body = u
        ? `<div class="label${fresh === i ? ' fresh' : ''}">${chipSvg(u)}<span>${NAME[u]}</span></div>`
        : `<div class="empty">DROP<br>HERE</div>`;
      return `<div class="bin${u ? ' filled' : ''}" data-i="${i}" ${locked ? 'role="img"' : 'role="button" tabindex="0"'}
        aria-label="${p} container: ${u ? NAME[u].toLowerCase() + (locked ? '' : '. Press to empty it') : 'empty'}">
        <div class="peek">${peek.map((x, j) => `<span class="pk pk${j}">${uSvg(x)}</span>`).join('')}</div>
        <div class="rim"></div>
        <div class="body">${body}</div>
        <div class="pos">${p}</div>
      </div>`;
    }).join('');
    fresh = -1;

    $('tray').innerHTML = UT.map(u =>
      `<button type="button" class="utensil${!mixed && draft.includes(u) ? ' used' : ''}" data-u="${u}" aria-label="${NAME[u].toLowerCase()}: drag into a container, or tap to fill the next empty one">${uSvg(u)}${NAME[u]}</button>`
    ).join('') + `<button type="button" class="utensil mix" data-u="MIX" aria-pressed="${mixed}"><span class="jumble">${uSvg('F')}${uSvg('K')}${uSvg('S')}</span>MIXED</button>`;

    $('tray').hidden = locked;
    const code = draftCode();
    $('save').hidden = locked;
    $('save').disabled = busy || !code || code === cur;
    $('save').textContent = editing ? 'SAVE CORRECTION' : 'SAVE';
    $('fix').hidden = !locked;
    $('fix').disabled = busy;
    $('del').hidden = !editing;
    $('reset').hidden = locked;
    $('reset').textContent = editing ? 'CANCEL' : 'RESET';
    $('reset').disabled = busy || (!editing && isEmpty());
  }

  // MIXED: everything thrown together in one grey dish rack.
  const JUMBLE = [ // utensil, x %, rotation °, lift px
    ['F', 10, -24, 0], ['K', 15, -12, 10], ['S', 22, 24, -4], ['F', 31, -6, 14], ['K', 37, 38, -8],
    ['S', 45, -22, 6], ['F', 52, 15, 16], ['K', 58, -40, -6], ['S', 65, 4, 12], ['F', 72, 30, 2],
    ['K', 79, -16, 14], ['S', 84, 28, -2], ['F', 90, -8, 6],
  ];
  function rackHtml(locked) {
    return `<div class="rack" ${locked ? 'role="img"' : 'role="button" tabindex="0"'} aria-label="All utensils mixed together in one rack${locked ? '' : '. Press to undo'}">
      <div class="peek">${JUMBLE.map(([u, x, r, y]) =>
        `<span class="pk" style="left:${x}%;bottom:${-46 + y}px;transform:rotate(${r}deg)">${uSvg(u)}</span>`).join('')}</div>
      <div class="rim"></div>
      <div class="body"><div class="label${fresh === 0 ? ' fresh' : ''}"><span class="jumble">${chipSvg('F')}${chipSvg('K')}${chipSvg('S')}</span><span>MIXED</span></div></div>
    </div>`;
  }

  // put utensil u into container i (moving / swapping if it is already elsewhere)
  function place(u, i) {
    if (busy || isLocked()) return;
    if (mixed) { mixed = false; draft = [null, null, null]; }
    const from = draft.indexOf(u);
    if (from === i) return;
    if (from >= 0) draft[from] = draft[i];
    draft[i] = u;
    fresh = i;
    setStatus('');
    renderEntry();
  }
  function tapUtensil(u) {
    if (busy || isLocked()) return;
    if (u === 'MIX') {
      mixed = !mixed; draft = [null, null, null];
      fresh = mixed ? 0 : -1; setStatus(''); renderEntry();
      return;
    }
    if (mixed) { mixed = false; draft = [null, null, null]; }
    if (draft.includes(u)) return;
    const i = draft.indexOf(null);
    if (i >= 0) place(u, i);
  }
  function clearSlot(i) {
    if (busy || isLocked()) return;
    if (mixed) { mixed = false; draft = [null, null, null]; }
    else if (!draft[i]) return;
    else draft[i] = null;
    renderEntry();
  }

  // ------------------------------------------------------------- drag and drop
  // Pointer events, so it works with touch as well as a mouse.
  let drag = null, suppressClick = false;
  const binAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest('.bin'); };
  function clearOver() { document.querySelectorAll('.bin.over').forEach(b => b.classList.remove('over')); }
  document.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (busy || e.button > 0) return;
    const src = isLocked() ? null : e.target.closest('#tray .utensil:not(.mix), #slots .bin.filled');
    if (!src) return;
    const fromBin = src.classList.contains('bin');
    drag = { u: fromBin ? draft[+src.dataset.i] : src.dataset.u, from: fromBin ? +src.dataset.i : -1,
             x: e.clientX, y: e.clientY, id: e.pointerId, src, on: false, ghost: null };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.on = true;
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'drag-ghost';
      drag.ghost.innerHTML = uSvg(drag.u);
      document.body.appendChild(drag.ghost);
      document.body.classList.add('dragging-on');
      drag.src.classList.add('dragging');
      tip.hidden = true;
    }
    e.preventDefault();
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -75%) rotate(-8deg)`;
    const over = binAt(e.clientX, e.clientY);
    clearOver();
    if (over) over.classList.add('over');
  }, { passive: false });
  function dragEnd(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    suppressClick = true;
    d.ghost.remove();
    d.src.classList.remove('dragging');
    document.body.classList.remove('dragging-on');
    clearOver();
    const over = e.type === 'pointerup' ? binAt(e.clientX, e.clientY) : null;
    if (over) place(d.u, +over.dataset.i);
    else if (d.from >= 0 && e.type === 'pointerup') clearSlot(d.from); // dragged out = taken out
  }
  document.addEventListener('pointerup', dragEnd);
  document.addEventListener('pointercancel', dragEnd);

  function goto(k) {
    const t = lastWorkday();
    if (isWeekend(k)) k = k > sel ? nextWorkday(k) : prevWorkday(k);
    sel = k > t ? t : k;
    editing = false;
    setDraftFromEntry();
    setStatus('');
    renderEntry();
    renderHistory();
  }
  let typing = 0;
  function setStatus(msg, cls) {
    const s = $('status');
    s.className = 'status' + (cls ? ' ' + cls : '');
    clearInterval(typing);
    s.setAttribute('aria-label', msg);
    if (!PIXEL || !msg || matchMedia('(prefers-reduced-motion: reduce)').matches) { s.textContent = msg; return; }
    let i = 0; // RPG-style typewriter
    s.textContent = '';
    typing = setInterval(() => { s.textContent = msg.slice(0, ++i); if (i >= msg.length) clearInterval(typing); }, 22);
  }
  function pop(text, kind) {
    const p = $('pop');
    p.textContent = text;
    p.className = 'pop' + (kind ? ' ' + kind : '');
    p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
  }

  // ------------------------------------------------------------ save reactions
  // How the kitchen reacts depends on how rare the order is. Several variants each.
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function react(code, day, before) {
    const scene = document.querySelector('.scene');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = before.n - (before.rows.some(([d]) => d === day) ? 1 : 0);
    const seen = before.count[code] || 0;
    const share = n ? seen / n : 0;
    const prev = before.rows.filter(([d]) => d < day);
    let run = 1;
    for (let i = prev.length - 1; i >= 0 && prev[i][1] === code; i--) run++;
    const top = ALL.filter(o => o !== 'MIX').sort((a, b) => before.count[b] - before.count[a])[0];
    const L = label(code), times = `${seen} time${seen === 1 ? '' : 's'}`;
    let tier;
    if (n < 3) tier = 'normal';
    else if (code === 'MIX') tier = 'chaos';
    else if (seen === 0) tier = 'legendary';
    else if (run >= 3) tier = 'combo';
    else if (share < 0.12) tier = 'rare';
    else if (code === top && share >= 0.3) tier = 'common';
    else tier = 'normal';

    const T = {
      legendary: () => {
        pop('NEW ORDER!', 'big');
        setStatus(pick([
          `NEW ORDER DISCOVERED! Nobody has ever logged ${L} before. Frame this day.`,
          `A wild new order appears: ${L}! First sighting in recorded history.`,
          `Historic! ${L} has never happened before. Alert the office.`,
        ]), 'ok');
        if (calm) return;
        fx(scene, 'flash', 700); confetti(scene, 46, true); hop();
        setTimeout(() => confetti(scene, 30, true), 500);
      },
      rare: () => {
        pop(pick(['RARE!', 'WOW!', 'NO WAY!']), 'big');
        setStatus(pick([
          `A rare one! ${L} has only shown up ${times} before.`,
          `Ooh, ${L}. That's only been seen ${times}. Lucky day.`,
          `Rare sighting: ${L}. The cutlery is feeling adventurous.`,
        ]), 'ok');
        if (calm) return;
        pick([() => confetti(scene, 36, false), () => firework(scene), () => { hop(); confetti(scene, 18, false); }])();
      },
      chaos: () => {
        pop(pick(['CHAOS!', 'ANARCHY!', 'OH NO']), 'chaos');
        setStatus(pick([
          'CHAOS! The cutlery has given up on society.',
          'Total anarchy in the dish rack. Somebody just threw it all in.',
          'No order today. The forks are living among the spoons now.',
          'Mixed again. Respect the mess.',
        ]), 'ok');
        if (!calm) fx(scene, 'shake', 600);
      },
      combo: () => {
        pop(`×${run} COMBO!`, 'big');
        setStatus(pick([
          `${L} for ${run} days running. A dynasty is forming.`,
          `${run} in a row! ${L} is on a streak.`,
          `${L} again. That's ${run} days straight. Are you guys okay?`,
        ]), 'ok');
        if (!calm) hop();
      },
      common: () => {
        pop(pick(['meh.', '...', 'yawn']), 'meh');
        setStatus(pick([
          `${L}. Nothing new to see here.`,
          `Ah yes, ${L}. Again. Seen it ${times}.`,
          'The cutlery is in its comfort zone. Nothing to report.',
          `${L}, as foretold. Evangeline saw this coming.`,
        ]), 'ok');
        if (calm) return;
        pick([() => tumbleweed(scene), () => zzz(scene), () => fx(scene, 'sigh', 1600)])();
      },
      normal: () => {
        pop('+1 DAY!');
        setStatus(`Logged ${short(day)}: ${L}. See you tomorrow!`, 'ok');
        if (!calm) confetti(scene, 10, false);
      },
    };
    T[tier]();
  }
  function fx(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
  function layer(scene) {
    const l = document.createElement('div');
    l.className = 'fx-layer';
    scene.appendChild(l);
    setTimeout(() => l.remove(), 3200);
    return l;
  }
  const COLS = () => ORDERS.map(o => COLOR[o]);
  function confetti(scene, count, withUtensils) {
    const l = layer(scene), cols = COLS();
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'confetti';
      if (withUtensils && i % 4 === 0) { p.innerHTML = chipSvg(pick(UT)); p.style.color = pick(cols); p.classList.add('ut'); }
      else p.style.background = pick(cols);
      p.style.left = (5 + Math.random() * 90) + '%';
      p.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360).toFixed(0) + 'deg');
      p.style.animationDuration = (1.1 + Math.random() * 1.1).toFixed(2) + 's';
      p.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
      l.appendChild(p);
    }
  }
  function firework(scene) {
    const l = layer(scene), cols = COLS();
    [[30, 35], [70, 28], [50, 45]].forEach(([x, y], k) => {
      for (let i = 0; i < 12; i++) {
        const p = document.createElement('span');
        p.className = 'spark';
        p.innerHTML = chipSvg(UT[i % 3]);
        p.style.color = cols[(i + k * 2) % cols.length];
        p.style.left = x + '%'; p.style.top = y + '%';
        const a = (i / 12) * Math.PI * 2, r = 60 + Math.random() * 20;
        p.style.setProperty('--tx', (Math.cos(a) * r).toFixed(0) + 'px');
        p.style.setProperty('--ty', (Math.sin(a) * r).toFixed(0) + 'px');
        p.style.animationDelay = (k * 0.35) + 's';
        l.appendChild(p);
      }
    });
  }
  function hop() {
    document.querySelectorAll('#slots .bin, #slots .rack').forEach((b, i) => {
      b.style.animationDelay = (i * 0.12) + 's';
      fx(b, 'hop', 1200);
    });
  }
  function tumbleweed(scene) {
    const l = layer(scene);
    const t = document.createElement('span');
    t.className = 'tumble';
    t.innerHTML = '<svg viewBox="0 0 10 10"><path fill="#b49a6a" d="M3 0h4v1h2v2h1v4H9v2H7v1H3V9H1V7H0V3h1V1h2z"/><path fill="#8d7548" d="M3 2h1v1H3zm3 1h2v1H6zM2 5h2v1H2zm4 1h1v2H6zM4 7h1v1H4z"/></svg>';
    l.appendChild(t);
  }
  function zzz(scene) {
    const l = layer(scene);
    ['z', 'z', 'Z'].forEach((c, i) => {
      const z = document.createElement('span');
      z.className = 'zzz'; z.textContent = c;
      z.style.animationDelay = (i * 0.45) + 's';
      z.style.left = (52 + i * 6) + '%';
      l.appendChild(z);
    });
  }

  async function save() {
    const code = draftCode();
    if (!code || busy || isLocked()) return;
    const correcting = editing;
    const before = stats();
    const prevStreak = before.streak;
    busy = true; renderEntry(); setStatus('SAVING…');
    try {
      if (correcting) await store.update({ day: sel, ord: code });
      else await store.insert({ day: sel, ord: code });
      entries.set(sel, code);
      editing = false;
      refreshGame(); // closes guessing for the day and scores it
      const st = stats();
      if (PIXEL && !correcting) {
        const day = sel;
        setTimeout(() => react(code, day, before), 40); // after the re-render below
      } else {
        pop(correcting ? 'CORRECTED!' : st.streak > prevStreak && st.streak >= 3 ? `STREAK ×${st.streak}!` : '+1 DAY!');
        setStatus(`${correcting ? 'Corrected' : 'Logged'} ${short(sel)}: ${label(code)}`, 'ok');
      }
    } catch (e) {
      if (e.code === 'taken') {
        busy = false;
        await load(true);
        setStatus('Someone else logged this day just before you. This is what they saved. If it\'s wrong, use CORRECT A MISTAKE.', 'err');
        return;
      }
      setStatus('SAVE FAILED: ' + e.message, 'err');
    } finally {
      busy = false; renderAll();
    }
  }
  function startFix() {
    if (busy || !entries.has(sel)) return;
    editing = true;
    setDraftFromEntry();
    setStatus('');
    renderEntry();
  }
  function cancelOrReset() {
    if (editing) { editing = false; setDraftFromEntry(); setStatus('Correction cancelled.'); }
    else { draft = [null, null, null]; mixed = false; setStatus(''); }
    renderEntry();
  }
  async function del() {
    if (!entries.has(sel) || busy) return;
    if (!confirm(`Delete the entry for ${pretty(sel)}?`)) return;
    busy = true; renderEntry(); setStatus('DELETING…');
    try {
      await store.remove(sel);
      entries.delete(sel);
      editing = false;
      refreshGame();
      draft = [null, null, null]; mixed = false; setStatus('ENTRY DELETED', 'ok');
    } catch (e) { setStatus('DELETE FAILED: ' + e.message, 'err');
    } finally {
      busy = false; renderAll();
    }
  }

  // ---------------------------------------------------------------------- stats
  function sorted() { return [...entries].sort((a, b) => a[0] < b[0] ? -1 : 1); }
  function stats() {
    const rows = sorted();
    const count = Object.fromEntries(ALL.map(o => [o, 0]));
    rows.forEach(([, o]) => count[o]++);
    // logging streak: consecutive workdays ending today (or the last workday if today isn't logged yet)
    const t = todayKey();
    let k = entries.has(t) ? t : prevWorkday(t);
    let streak = 0;
    while (entries.has(k)) { streak++; k = prevWorkday(k); }
    // longest run of the same order on consecutive logged days
    let best = { n: 0, o: null, end: null }, run = 0;
    rows.forEach(([d, o], i) => {
      run = i && rows[i - 1][1] === o ? run + 1 : 1;
      if (run > best.n) best = { n: run, o, end: d };
    });
    return { rows, count, n: rows.length, streak, best };
  }

  // ------------------------------------------------------------------------ HUD
  function renderHud(st) {
    const t = todayKey();
    const top = ALL.filter(o => st.count[o]).sort((a, b) => st.count[b] - st.count[a])[0];
    const tile = (k, v, s) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    const ordered = st.n - st.count.MIX;
    $('hud').innerHTML =
      tile('DAYS LOGGED', st.n, st.n ? `${pct(ordered, st.n)}% in a clean order` : 'insert first coin') +
      tile('LOG STREAK', st.streak, st.streak ? 'workdays in a row' : entries.has(t) ? '' : 'log today to start') +
      tile('TOP ORDER', top ? glyph(top) : '—', top ? `${top} · ${st.count[top]}× (${pct(st.count[top], st.n)}%)` : 'no data yet') +
      tile('LONGEST RUN', st.best.n || '—', st.best.o ? `${st.best.o} on ${st.best.n} logged day${st.best.n > 1 ? 's' : ''} in a row` : 'no data yet');
  }

  // ----------------------------------------------------------------- frequency
  function barRow(o, n, total, rank) {
    const share = total ? n / total : 0;
    return `<div class="freq-row" data-tip="<span class='code'>${o}</span><br>${esc(label(o))}<br>${n} day${n === 1 ? '' : 's'} · ${pct(n, total)}%">
      ${rank != null ? `<span class="rank">${rank}</span>` : ''}
      ${glyph(o)}
      <div class="track"><div class="bar ${o}" style="width:${(share * 100).toFixed(1)}%;background-color:${COLOR[o]}"></div></div>
      <span class="num"><b>${n}</b> · ${pct(n, total)}%</span>
    </div>`;
  }
  function renderFreq(st) {
    if (!st.n) { $('freq').innerHTML = '<p class="dim">No scores yet. Be the first.</p>'; return; }
    const ranked = [...ALL].sort((a, b) => st.count[b] - st.count[a] || ALL.indexOf(a) - ALL.indexOf(b));
    const max = Math.max(...ALL.map(o => st.count[o]));
    const ord = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH'];
    $('freq').innerHTML = ranked.map((o, i) => barRow(o, st.count[o], st.n, ord[i]).replace(
      /width:([\d.]+)%/, `width:${max ? (100 * st.count[o] / max).toFixed(1) : 0}%`)).join('');
  }

  // -------------------------------------------------------------------- oracle
  // Evangeline's reading for day `target`, from the days logged before it: three opinions
  // (overall, what followed the last order, same weekday), each add-one smoothed, averaged.
  // The database runs the same formula (ksf_evangeline_pick) when she plays the guessing game,
  // so ranking compares exact integers and ties go to the earlier order in ALL.
  function prophecy(target) {
    const rows = sorted().filter(([d]) => d < target);
    if (rows.length < 3) return null;
    const last = rows[rows.length - 1], wd = wdOf(target);
    const one = () => Object.fromEntries(ALL.map(o => [o, 1]));
    const A = one(), B = one(), C = one();
    let nTrans = 0, nWd = 0;
    rows.forEach(([d, o], i) => {
      A[o]++;
      if (i && rows[i - 1][1] === last[1]) { B[o]++; nTrans++; }
      if (wdOf(d) === wd) { C[o]++; nWd++; }
    });
    const sum = m => ALL.reduce((s, o) => s + m[o], 0);
    const [sa, sb, sc] = [sum(A), sum(B), sum(C)];
    const p = Object.fromEntries(ALL.map(o => [o, (A[o] / sa + B[o] / sb + C[o] / sc) / 3]));
    const score = o => A[o] * sb * sc + B[o] * sa * sc + C[o] * sa * sb;
    const ranked = [...ALL].sort((x, y) => score(y) - score(x));
    return { p, ranked, last, wd, nTrans, nWd };
  }
  function renderOracle(st) {
    const el = $('oracle');
    if (st.n < 3) { el.innerHTML = `<p class="dim">${PIXEL ? 'Evangeline needs at least 3 days in the goo' : 'The oracle needs at least 3 days of data'} to see the future.</p>`; return; }
    const t = todayKey();
    const target = !entries.has(t) && !isWeekend(t) ? t : nextWorkday(t);
    const { p, ranked, last, wd, nTrans, nWd } = prophecy(target);
    // once guessing has closed, show the guess she locked in for the leaderboard
    const locked = !gameOpenDays().includes(target) && board.find(g => g.bot && g.day === target && g.ord);
    const best = locked ? locked.ord : ranked[0];
    const conf = p[best] > 0.4 ? 'HIGH' : p[best] > 0.25 ? 'MEDIUM' : 'LOW';
    const quips = [
      'The spoons have spoken.', 'Results not legally binding.', 'Past performance is no guarantee of future cutlery.',
      'Consult the fork before making major decisions.', 'The knife knows. The knife always knows.', 'Trust the process. Wash the spoons.',
    ];
    const quip = quips[(st.n + wd) % quips.length];
    if (PIXEL) {
      const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const when = dayDiff(todayKey(), target) === 0 ? 'today' : dayDiff(todayKey(), target) === 1 ? 'tomorrow' : FULL[wd];
      el.innerHTML = `
        <div class="guess-line">${[
          `The goo today tells me that <b>${when}</b> will be…`,
          `I stir the goo… it bubbles, and whispers that <b>${when}</b> brings…`,
          `Hmm. The goo turned a little orange. <b>${when}</b> will surely be…`,
          `The goo is thick with omens. For <b>${when}</b> I see…`,
          `*sniffs the goo* Ah yes. <b>${when}</b> smells like…`,
        ][(st.n + wd) % 5]}</div>
        <div class="oracle-best">${glyph(best)}<div><div class="big">${best === 'MIX' ? 'MIXED' : best}</div><div class="conf">${pct(p[best], 1)}% sure, says the goo</div></div></div>
        <div class="oracle-why">The goo reveals the most common orders, what usually follows ${last[1] === 'MIX' ? 'a mixed day' : last[1]}, and past ${FULL[wd]}s.${locked ? ' This guess is locked in for the leaderboard.' : ''}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="oracle-target">PROPHECY FOR ${esc(pretty(target))}</div>
      <div class="oracle-best">${glyph(best)}<div><div class="big">${best}</div><div class="conf">${pct(p[best], 1)}% · CONFIDENCE ${conf}</div></div></div>
      <div class="oracle-list">${ranked.filter(o => o !== best).slice(0, 3).map(o => {
        const v = Math.round(p[o] * 100);
        return `<div class="freq-row" data-tip="<span class='code'>${o}</span><br>${esc(label(o))}<br>${v}% chance">
          ${glyph(o)}<div class="track"><div class="bar ${o}" style="width:${(p[o] / p[best] * 100).toFixed(1)}%;background-color:${COLOR[o]}"></div></div>
          <span class="num">${v}%</span></div>`;
      }).join('')}</div>
      <div class="oracle-why">Blend of: overall frequency (${st.n} days), what followed ${last[1]} before (${nTrans} time${nTrans === 1 ? '' : 's'}), and past ${WD[wd]}s (${nWd}).</div>
      <div class="oracle-quip">“${quip}”</div>`;
  }

  // Evangeline, the Cutlery Fortune Teller: a Jerusalem artichoke reading the future
  // from a pot of bubbling yellow/red/green/orange goo (pixel art, two animation frames).
  const SEER_SVG = (() => {
    const P = { o: '#3a2f45', k: '#3a2f45', g: '#ffd166', p: '#a066e8', P: '#7440bd', t: '#e0b47c', T: '#b3844d',
                w: '#ffffff', r: '#f59fa8', y: '#ffd23f', R: '#ef4444', G: '#4cc35a', O: '#ff8c2a',
                s: '#d0613f', S: '#9c4128' };
    const body = [
      '......ogo......', '.....ogggo.....', '...oooogoooo...', '..oppppppppPo..', '.opppPppppPPPo.', '.oPPPPPPPPPPPo.',
      '.otttttttttTTo.', 'otttttttttttTTo', 'ottwkttttwktTTo', 'ottkkttttkktTTo', '.otttttttttTTo.', 'ortttoootttrTo.',
      'otttttttttttTTo', 'ottTtttttttTtTo', '.otttttttttTTo.', 'ottttTttttttTTo', 'otttttttttttTTo', '.otTtttttTttTo.',
      '..otttttttTTo..', '...ooooooooo...',
    ];
    const pot = ['ossssssso', 'osSsssSso', '.ossssSo.', '..ossSo..', '.ooooooo.'];
    const gooA = ['....O....', '..R...y..', '..oyyGo..', '.oyRRGGo.', 'oGGyOOROo'];
    const gooB = ['..y......', '......R..', '..oGGyo..', '.oORRyyo.', 'oyyGGORRo'];
    const px = (rows, x0, y0) => rows.map((row, y) => [...row].map((c, x) =>
      P[c] ? `<rect x="${x + x0}" y="${y + y0}" width="1" height="1" fill="${P[c]}"/>` : '').join('')).join('');
    return `<svg viewBox="0 0 24 20" shape-rendering="crispEdges">${px(body, 0, 0)}${px(pot, 15, 13)}` +
        `<g class="goo-a">${px(gooA, 15, 8)}</g><g class="goo-b">${px(gooB, 15, 8)}</g></svg>`;
  })();

  // Avatars for the guessing game: science vegetables (pixel art, any size, drawn centred).
  const AV_PAL = { o: '#3a2f45', w: '#ffffff', p: '#ff9fb8', r: '#e8344e', R: '#a8243a', g: '#4cc35a', G: '#2f8a3e',
    l: '#a7e07a', L: '#6fbf4a', y: '#ffd23f', Y: '#e0a100', n: '#ff8c2a', N: '#c9601a', b: '#8fd0f5', B: '#3a86d4',
    s: '#d5dbe2', S: '#8b96a4', v: '#a066e8', V: '#6a3aa8', t: '#e8c48a', T: '#b3844d', m: '#8a5a3c', e: '#c23a78', E: '#7d1f4c', M: '#4a3d5c', a: '#e3f0a6' };
  const AVATARS = {
    carrot: { name: 'Lab Carrot', px: [
      '......g.g.......',
      '.....gGgGg......',
      '......gGg.......',
      '....oooooooo....',
      '...onnnnnnnNo...',
      '..oBBBBBBBBBBo..',
      '..oBbbbBBbbbBo..',
      '..oBbobBBbobBo..',
      '..oBBBBBBBBBBo..',
      '...onnnnnnnNo...',
      '...onnnooonNo...',
      '....onnnnnNo....',
      '....onnnnnNo....',
      '.....onnnNo.....',
      '......onNo......',
      '.......oo.......',
    ] },
    broccoli: { name: 'Chemist Broccoli', px: [
      '....ooo..ooo....',
      '...ogggoogggo...',
      '..ogggGggggGgo..',
      '.oggGggggGgggGo.',
      '.oGgggGggggGgGo.',
      '..oGGooGGooGGo..',
      '....ollllllo....',
      '....olollolo.ooo',
      '....opllllpo.owo',
      '....olloollo.owo',
      '....ollllllo.ogo',
      '....ollllllo.ogo',
      '....olllllLo.ogo',
      '....oLLLLLLo..o.',
      '.....oooooo.....',
    ] },
    onion: { name: 'Sir Onion', px: [
      '.....oGo........',
      '.....oGo......s.',
      '....ovvVo.....w.',
      '...ovvvvVo....w.',
      '..ovvVvvvVo...w.',
      '.ovvvVvvvvVo..w.',
      'ovvvoVvvovvVo.w.',
      'ovpvvVvvvpvVo.w.',
      'oooovoooVvvVoYYY',
      'oBYovVvvvvVo..m.',
      'oYBovVvvvVo...Y.',
      '.ooooVVVoo......',
      '....m.m.m.......',
    ] },
    corn: { name: 'Prof. Corn', px: [
      '...ooooooo...',
      '.ooMMMMMMMoo.',
      'oMMMMMMMMMMMo',
      '.ooMMMMMMMooy',
      '...oMMMMMo..y',
      '...oyYyYyo..Y',
      '...oYyYyYo...',
      '...oyoyoyo...',
      '...opyYypo...',
      '...oyoooyo...',
      '..goYyYyYog..',
      '.gGoyYyYyoGg.',
      '.gGgoYyYoGGg.',
      '..gGGoooGGg..',
      '...ggGGGgg...',
    ] },
    beet: { name: 'Detective Beet', px: [
      '..g...g.........',
      '..gG.Gg.........',
      '...gGgG.........',
      '..ooooooo.......',
      '.oeeeeeeEo......',
      'oeeeeeeeeEo.....',
      'oeeoeeeoeEo.ooo.',
      'oepeeeeepEoobwbo',
      'oeeeoooeeEoobbbo',
      '.oeeeeeeeo..ooo.',
      '..oeeeeeo....m..',
      '...oeeeo.....m..',
      '....oEo.........',
      '.....o..........',
    ] },
    avocado: { name: 'Hipster Avocado', px: [
      '.....ooooo.....',
      '....onnnnno....',
      '...oNnNnNnNo...',
      '...oGaaaaaGo...',
      '..oGaoaaaoaGo..',
      '..oGaMMaMMaGo..',
      '.oGaaaaaaaaaGo.',
      '.oGaaoooooaaGo.',
      '.oGaomTmmmoaGo.',
      '.oGaommmmmoaGo.',
      '.oGaaommmoaaGo.',
      '..oGaaoooaaGo..',
      '...ooGGGGGoo...',
      '.....ooooo.....',
    ] },
    pepper: { name: 'Bookworm Pepper', px: [
      '.....ogo...........',
      '.....oGo...........',
      '..ooooGoooo........',
      '.oyyyyyyyyYo.......',
      '.oyoooyoooYo..r....',
      '.oyowoyowoYooooooo.',
      '.oyoooyoooYooBrBBwo',
      '.oypyyyyypYooByyBwo',
      '.oyyyoooyyYooBBBBwo',
      '.oyyyyyyyyYooByyBwo',
      '.oyyYyyYyyYooBBBBwo',
      '.oYYYoYoYYYooBBBBwo',
      '..ooo.o.ooo.ooooooo',
    ] },
    tomato: { name: 'Sporty Tomato', px: [
      '...ooo......b...',
      '..oGgGo.....bb..',
      'oooGGGooo.......',
      'orrrrGrrrro.....',
      'oBBBBBBBBBo.....',
      'orrrrrrrrRo.....',
      'orrorrrorRo.....',
      'orprrrrrpRo.....',
      'orrrooorrRo.ooo.',
      'orrrrrrrrRoonNno',
      'orrrrrrrRo.oNNNo',
      '.ooRRRRoo..onNno',
      '...oooo.....ooo.',
    ] },
    eggplant: { name: 'Astro Eggplant', px: [
      '....ooooo....',
      '..oobbbbboo..',
      '.ob...gG..wbo',
      '.ob..ovvVo.bo',
      'ob.ovvvvvVo.b',
      'ob.ovovovVo.b',
      'ob.opvvvpVo.b',
      'ob.ovvovvVo.b',
      '.ob.oVVVo.bo.',
      '.ob..ooo..bo.',
      '..oobbbbboo..',
      '.ossssssssso.',
      'osssrssBsssSo',
      'ooooooooooooo',
    ] },
    radish: { name: 'DJ Radish', px: [
      '....g.g.............',
      '...gGgGg............',
      '....gGg..........BB.',
      '...SSSSSSS.......B..',
      '.oSrrrrrrRSo.....B..',
      'oBrrrrrrrrRBo...BB..',
      'oBrrorrrorRBo.......',
      '.orprrrrrpRo...ooo..',
      '.orrrooorrRo..oMMMo.',
      '..owwwwwwwso.oMMrMMo',
      '...owwwwwso...oMMMo.',
      '....owwwso.....ooo..',
      '......os............',
      '.......o............',
    ] },
  };
  // square, centred viewBox around the drawing
  function avatarSvg(key, cls) {
    const a = AVATARS[key]; if (!a) return '';
    const rows = a.px, H = rows.length, W = rows[0].length, S = Math.max(W, H) + 2;
    const ox = (S - W) / 2, oy = (S - H) / 2;
    const r = rows.map((row, y) => [...row].map((c, x) => AV_PAL[c] ? `<rect x="${x + ox}" y="${y + oy}" width="1" height="1" fill="${AV_PAL[c]}"/>` : '').join('')).join('');
    return `<svg class="${cls || 'av'}" viewBox="0 0 ${S} ${S}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
  }
  const AV_KEYS = Object.keys(AVATARS);
  function avatarHtml(name, key) {
    if (key === 'evangeline') return `<span class="av av-ev">${SEER_SVG}</span>`;
    if (!AVATARS[key]) { // no pick (yet): a steady default from the name
      let h = 0;
      for (const ch of String(name).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      key = AV_KEYS[h % AV_KEYS.length];
    }
    return `<span class="av" title="${esc(AVATARS[key].name)}">${avatarSvg(key)}</span>`;
  }
  $('seer').innerHTML = SEER_SVG;

  // ------------------------------------------------------------ guessing game
  // Guess today's order until 11:30 (Copenhagen time), or the next workday's any time.
  // Only exact matches score. The rules live in the database
  // (supabase/migrations/20261216100000_guesses.sql); demo mode runs a copy of them here.
  const CUTOFF = '11:30';
  const LS_ME = 'ksf.player.v1', LS_GAME = 'ksf.game.v1';
  const api = DEMO ? '' : base.replace(/\/entries$/, '');
  let me = (() => { try { const m = JSON.parse(localStorage.getItem(LS_ME)); return m && m.name && m.pin ? m : null; } catch (_) { return null; } })();
  let board = [];      // { day, name, ord (null while hidden), bot }
  let mine = {};       // day -> my guess, for the open days
  let gameDay = null;  // the day being guessed
  let gameBusy = false, gameMsg = '', gameMsgCls = '', gameSeq = 0;
  let pickAv = AV_KEYS[Math.floor(Math.random() * AV_KEYS.length)]; // avatar chosen in the join form
  let avOpen = false;  // avatar picker open for a logged-in player

  function cph() { // the office clock
    const f = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { day: `${f.year}-${f.month}-${f.day}`, hm: `${f.hour}:${f.minute}` };
  }
  function gameOpenDays() {
    const { day, hm } = cph();
    const out = [];
    if (!isWeekend(day) && hm < CUTOFF && !entries.has(day)) out.push(day);
    const n = nextWorkday(day);
    if (!entries.has(n)) out.push(n);
    return out;
  }
  const isRevealed = d => { const { day, hm } = cph(); return d < day || (d === day && (hm >= CUTOFF || entries.has(d))); };

  async function rpc(fn, args) {
    const res = await check(await fetch(`${api}/rpc/${fn}`, { method: 'POST', headers: headers(), body: JSON.stringify(args || {}), cache: 'no-store' }));
    return res.json();
  }
  const demoGame = () => { try { return JSON.parse(localStorage.getItem(LS_GAME)) || { players: {}, guesses: [] }; } catch (_) { return { players: {}, guesses: [] }; } };
  function demoLogin(g, name, pin, create) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 20 || /[<>]/.test(name)) return { ok: false, error: 'Pick a name of 1 to 20 characters.' };
    if (!/^\d{4}$/.test(pin || '')) return { ok: false, error: 'The PIN is 4 digits.' };
    if (name.toLowerCase() === 'evangeline') return { ok: false, error: 'That name belongs to a psychic vegetable. Pick another.' };
    const p = g.players[name.toLowerCase()];
    if (!p) {
      if (!create) return { ok: false, error: 'Unknown player. Join again.' };
      g.players[name.toLowerCase()] = { name, pin };
      return { ok: true, name };
    }
    return p.pin === pin ? { ok: true, name: p.name, avatar: p.avatar } : { ok: false, error: create ? 'That name is taken, or the PIN is wrong.' : 'Wrong PIN.' };
  }
  function demoPut(g, day, name, ord, bot) {
    const x = g.guesses.find(q => q.day === day && q.name === name);
    if (x) x.ord = ord; else g.guesses.push({ day, name, ord, bot: !!bot });
    localStorage.setItem(LS_GAME, JSON.stringify(g));
  }
  const game = DEMO ? {
    async join(name, pin, avatar) {
      const g = demoGame(), r = demoLogin(g, name, pin, true);
      if (r.ok) { const p = g.players[r.name.toLowerCase()]; p.avatar = p.avatar || avatar; r.avatar = p.avatar; }
      localStorage.setItem(LS_GAME, JSON.stringify(g));
      return r;
    },
    async setAvatar(name, pin, avatar) {
      const g = demoGame(), r = demoLogin(g, name, pin, false);
      if (!r.ok) return r;
      g.players[r.name.toLowerCase()].avatar = avatar;
      localStorage.setItem(LS_GAME, JSON.stringify(g));
      return { ok: true };
    },
    async guess(name, pin, day, ord) {
      const g = demoGame(), r = demoLogin(g, name, pin, false);
      if (!r.ok) return r;
      if (!gameOpenDays().includes(day)) return { ok: false, error: 'Guessing for that day is closed.' };
      demoPut(g, day, r.name, ord);
      return { ok: true };
    },
    async mine(name, pin) {
      const g = demoGame(), r = demoLogin(g, name, pin, false);
      if (!r.ok) return r;
      return { ok: true, name: r.name, avatar: r.avatar, guesses: g.guesses.filter(q => q.name === r.name && q.day >= cph().day) };
    },
    async board() {
      const g = demoGame();
      gameOpenDays().forEach(d => { const pr = prophecy(d); if (pr) demoPut(g, d, 'Evangeline', pr.ranked[0], true); });
      const avOf = n => n === 'Evangeline' ? 'evangeline' : (g.players[n.toLowerCase()] || {}).avatar || null;
      return g.guesses.map(q => ({ ...q, avatar: avOf(q.name), ord: q.bot || isRevealed(q.day) ? q.ord : null }))
        .sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
    },
  } : {
    join: (name, pin, avatar) => rpc('ksf_join', { p_name: name, p_pin: pin, p_avatar: avatar }),
    setAvatar: (name, pin, avatar) => rpc('ksf_set_avatar', { p_name: name, p_pin: pin, p_avatar: avatar }),
    guess: (name, pin, day, ord) => rpc('ksf_guess', { p_name: name, p_pin: pin, p_day: day, p_ord: ord }),
    mine: (name, pin) => rpc('ksf_mine', { p_name: name, p_pin: pin }),
    board: () => rpc('ksf_board'),
  };

  function forget() { me = null; mine = {}; localStorage.removeItem(LS_ME); }
  async function refreshGame() {
    const seq = ++gameSeq;
    try {
      const [b, m] = await Promise.all([game.board(), me ? game.mine(me.name, me.pin) : null]);
      if (seq !== gameSeq) return;
      board = Array.isArray(b) ? b : [];
      if (m && m.ok) { me.name = m.name; me.avatar = m.avatar; mine = Object.fromEntries(m.guesses.map(g => [g.day, g.ord])); }
      else if (m) {
        gameMsg = m.error === 'Wrong PIN.' ? 'The saved PIN doesn\'t work any more. Join again.' : m.error;
        gameMsgCls = 'err';
        if (!/Too many/.test(m.error)) forget();
      }
    } catch (e) {
      if (seq !== gameSeq) return;
      gameMsg = 'The guessing game is out to lunch (' + e.message + ').'; gameMsgCls = 'err';
    }
    renderGame(); renderBoard(); renderOracle(stats());
  }

  const ordName = o => o === 'MIX' ? 'MIXED' : o;
  const TAUNTS = [
    'You think you can beat Evangeline? Make your guess!',
    'Evangeline has already stirred the goo. Your move.',
    'Think you know the cutlery better than a root vegetable? Prove it.',
    'The goo is bubbling. Get your guess in before 11:30.',
    'Knife first? Spoon first? Put your name on it.',
    'Evangeline is feeling smug today. Humble her.',
    'Every exact guess is a point. Evangeline is counting hers.',
    'No goo required. Just gut feeling and a little courage.',
    'Evangeline says nobody can out-guess an artichoke. Is she right?',
    'Fork on the left? Feeling lucky? Lock it in.',
  ];
  function renderGame() {
    const el = $('game');
    $('gameNote').textContent = TAUNTS[Math.floor(dateOf(cph().day) / 864e5) % TAUNTS.length]; // a new one each day
    const msg = gameMsg ? `<p class="gmsg ${gameMsgCls}" role="status">${esc(gameMsg)}</p>` : '';
    if (!me) {
      if (!el.querySelector('#joinForm')) { // don't wipe what someone is typing
        el.innerHTML = `<div class="avpick" role="radiogroup" aria-label="Pick your vegetable">${avPicker(pickAv)}</div>
          <p class="avname">You'll be <b id="avName"></b></p>
          <form class="join" id="joinForm" autocomplete="off">
            <label>NAME<input id="gName" maxlength="20" required autocomplete="nickname" spellcheck="false"></label>
            <label>PIN<input id="gPin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off" title="4 digits"></label>
            <button class="btn primary" type="submit">JOIN</button>
          </form><div id="gMsg"></div>
          <p class="small">New here? Pick a vegetable, a name and any 4 digits. Already playing? Same name and PIN, on any device. This browser will remember you.</p>`;
      }
      el.querySelectorAll('[data-av]').forEach(b => b.setAttribute('aria-checked', b.dataset.av === pickAv));
      $('avName').textContent = AVATARS[pickAv].name;
      el.querySelector('#gMsg').innerHTML = msg;
      el.querySelector('#joinForm button').disabled = gameBusy;
      return;
    }
    const open = gameOpenDays();
    if (!open.includes(gameDay)) gameDay = open[0] || null;
    const today = cph().day;
    const tag = d => d === today ? 'TODAY · ' : d === addDays(today, 1) ? 'TOMORROW · ' : '';
    const tabs = open.map(d => `<button type="button" class="gday" data-gday="${d}" aria-pressed="${d === gameDay}">
        <span>${tag(d)}${short(d)}</span>${mine[d] ? glyph(mine[d]) : '<span class="none">no guess yet</span>'}</button>`).join('');
    const cur = mine[gameDay];
    const opts = ALL.map(o => `<button type="button" class="gopt" data-gord="${o}" aria-pressed="${cur === o}" ${gameBusy ? 'disabled' : ''}
        aria-label="${esc(label(o).toLowerCase())}">${glyph(o)}<span>${ordName(o)}</span></button>`).join('');
    const status = !gameDay ? 'Nothing to guess right now. Come back later.'
      : cur ? `Your guess for ${short(gameDay)} is <b>${ordName(cur)}</b>. You can change it until ${CUTOFF}${gameDay === today ? '' : ' on ' + short(gameDay)}.`
      : `What will ${gameDay === today ? 'today' : short(gameDay)} be? Tap an order.`;
    const ins = board.filter(g => g.day === gameDay);
    const who = ins.length ? `<span class="gwho-l">In for ${short(gameDay)}:</span>` + ins.map(g =>
      `<span class="pl">${avatarHtml(g.name, g.avatar)}${esc(g.name)}${g.bot && g.ord ? ` (${ordName(g.ord)})` : ''}</span>`).join('') : '';
    el.innerHTML = `<div class="gme">
        <button type="button" class="avbtn" data-gact="av" aria-expanded="${avOpen}" title="Change your vegetable">${avatarHtml(me.name, me.avatar)}</button>
        <span class="who">Playing as <b>${esc(me.name)}</b></span>
        <button type="button" class="linkish" data-gact="out">Not you?</button></div>
      ${avOpen ? `<div class="avpick" role="radiogroup" aria-label="Pick your vegetable">${avPicker(AVATARS[me.avatar] ? me.avatar : '')}</div>` : ''}
      ${gameDay ? `<div class="gdays">${tabs}</div><div class="gpick">${opts}</div>` : ''}
      <p class="gstatus">${status}</p>${msg}${who ? `<div class="gwho">${who}</div>` : ''}`;
  }

  const avPicker = cur => AV_KEYS.map(k => `<button type="button" class="avopt" role="radio" data-av="${k}" aria-checked="${k === cur}"
      title="${esc(AVATARS[k].name)}" aria-label="${esc(AVATARS[k].name)}">${avatarSvg(k)}</button>`).join('');

  function renderBoard() {
    const el = $('board');
    const today = cph().day;
    const done = board.filter(g => g.ord && entries.has(g.day) && g.day <= today);
    const P = new Map();
    done.forEach(g => {
      const r = P.get(g.name) || { name: g.name, bot: g.bot, avatar: g.avatar, pts: 0, n: 0 };
      r.n++;
      if (g.ord === entries.get(g.day)) r.pts++;
      P.set(g.name, r);
    });
    if (!P.size) { el.innerHTML = '<p class="dim">No scores yet. Points appear once a guessed day has been logged.</p>'; return; }
    const rows = [...P.values()].sort((a, b) => b.pts - a.pts || a.n - b.n || a.name.localeCompare(b.name));
    const nth = r => ['1ST', '2ND', '3RD'][r - 1] || r + 'TH';
    let h = '<table class="lb"><thead><tr><th></th><th>PLAYER</th><th class="r">PLAYED</th><th class="r">POINTS</th></tr></thead><tbody>';
    rows.forEach(r => {
      const rank = 1 + rows.filter(x => x.pts > r.pts).length;
      const isMe = me && r.name.toLowerCase() === me.name.toLowerCase();
      h += `<tr class="${isMe ? 'me' : ''}${rank === 1 ? ' top' : ''}"><td class="rk">${nth(rank)}</td>
        <td class="nm">${avatarHtml(r.name, r.avatar)}${esc(r.name)}${r.bot ? '<span class="tag">PSYCHIC</span>' : ''}${isMe ? '<span class="tag you">YOU</span>' : ''}</td>
        <td class="r played">${r.n}</td><td class="r pts">${r.pts}</td></tr>`;
    });
    const last = done.reduce((m, g) => g.day > m ? g.day : m, '');
    const ans = entries.get(last);
    h += `</tbody></table><p class="lastround">Last round, ${short(last)}: ${glyph(ans)} ` + done.filter(g => g.day === last).map(g =>
      `<span class="pl ${g.ord === ans ? 'hit' : 'miss'}" data-tip="${esc(esc(g.name))} guessed <span class='code'>${ordName(g.ord)}</span>">${avatarHtml(g.name, g.avatar)}${esc(g.name)} ${g.ord === ans ? '✓' : '✗'}</span>`).join('') + '</p>';
    el.innerHTML = h;
  }

  $('game').addEventListener('submit', async e => {
    e.preventDefault();
    if (gameBusy) return;
    const name = $('gName').value, pin = $('gPin').value;
    gameBusy = true; gameMsg = ''; renderGame();
    try {
      const r = await game.join(name, pin, pickAv);
      if (r.ok) { me = { name: r.name, pin, avatar: r.avatar }; localStorage.setItem(LS_ME, JSON.stringify(me)); gameMsg = ''; }
      else { gameMsg = r.error; gameMsgCls = 'err'; }
    } catch (err) { gameMsg = 'JOIN FAILED: ' + err.message; gameMsgCls = 'err'; }
    gameBusy = false;
    if (me) await refreshGame(); else renderGame();
  });
  $('game').addEventListener('click', async e => {
    const tab = e.target.closest('[data-gday]');
    if (tab) { gameDay = tab.dataset.gday; gameMsg = ''; renderGame(); return; }
    if (e.target.closest('[data-gact="out"]')) { forget(); avOpen = false; gameMsg = ''; renderGame(); renderBoard(); return; }
    if (e.target.closest('[data-gact="av"]')) { avOpen = !avOpen; renderGame(); return; }
    const av = e.target.closest('[data-av]');
    if (av && !me) { pickAv = av.dataset.av; renderGame(); return; }
    if (av && me && !gameBusy) {
      const before = me.avatar;
      me.avatar = av.dataset.av; avOpen = false; gameBusy = true; renderGame(); renderBoard();
      try {
        const r = await game.setAvatar(me.name, me.pin, me.avatar);
        if (!r.ok) { me.avatar = before; gameMsg = r.error; gameMsgCls = 'err'; }
      } catch (err) { me.avatar = before; gameMsg = 'COULD NOT CHANGE AVATAR: ' + err.message; gameMsgCls = 'err'; }
      gameBusy = false;
      await refreshGame();
      return;
    }
    const b = e.target.closest('[data-gord]');
    if (!b || gameBusy || !me || !gameDay) return;
    const ord = b.dataset.gord, day = gameDay, before = mine[day];
    if (before === ord) return;
    gameBusy = true; mine[day] = ord; gameMsg = ''; renderGame();
    const undo = () => { if (before) mine[day] = before; else delete mine[day]; };
    try {
      const r = await game.guess(me.name, me.pin, day, ord);
      if (!r.ok) { undo(); gameMsg = r.error; gameMsgCls = 'err'; }
    } catch (err) { undo(); gameMsg = 'GUESS FAILED: ' + err.message; gameMsgCls = 'err'; }
    gameBusy = false;
    await refreshGame();
  });
  // the 11:30 cutoff and midnight change what can be guessed and what is shown
  let gameClock = '';
  setInterval(() => {
    const k = gameOpenDays().join() + (cph().hm >= CUTOFF);
    if (gameClock && k !== gameClock && !document.hidden) refreshGame();
    gameClock = k;
  }, 20000);

  // ------------------------------------------------------------- weekday matrix
  function renderWeekday(st) {
    const el = $('weekday');
    if (!el) return;
    if (!st.n) { el.innerHTML = '<p class="dim">No data yet.</p>'; return; }
    const days = [0, 1, 2, 3, 4];
    const m = Object.fromEntries(ALL.map(o => [o, Array(7).fill(0)]));
    const colTot = Array(7).fill(0);
    st.rows.forEach(([d, o]) => { m[o][wdOf(d)]++; colTot[wdOf(d)]++; });
    const fav = days.map(w => { const mx = Math.max(...ALL.map(o => m[o][w])); return mx ? ALL.filter(o => m[o][w] === mx) : []; });
    const max = Math.max(1, ...ALL.flatMap(o => days.map(w => m[o][w])));
    let h = `<table class="matrix"><thead><tr><th></th>${days.map(w => `<th>${WD[w]}</th>`).join('')}</tr></thead><tbody>`;
    for (const o of ALL) {
      h += `<tr><th class="rowh">${glyph(o)}</th>`;
      days.forEach((w, j) => {
        const n = m[o][w];
        const a = n ? 0.18 + 0.82 * n / max : 0;
        const bg = n ? `background:${COLOR[o]}${Math.round(a * 255).toString(16).padStart(2, '0')}` : '';
        h += `<td class="${n ? '' : 'zero'}${fav[j].includes(o) ? ' fav' : ''}" style="${bg}"
          data-tip="<span class='code'>${o}</span> on ${WD[w]}s<br>${n} of ${colTot[w]} (${pct(n, colTot[w])}%)">${n || '·'}</td>`;
      });
      h += '</tr>';
    }
    h += `<tr><th class="rowh">TOTAL</th>${days.map(w => `<td class="tot">${colTot[w]}</td>`).join('')}</tr></tbody></table>`;
    el.innerHTML = h;
  }

  // ------------------------------------------------------------- position map
  function renderPosition(st) {
    const el = $('position');
    const clean = st.rows.filter(([, o]) => o !== 'MIX');
    if (!clean.length) { el.innerHTML = '<p class="dim">No clean orders logged yet.</p>'; return; }
    const m = Object.fromEntries(UT.map(u => [u, [0, 0, 0]]));
    clean.forEach(([, o]) => [...o].forEach((u, i) => m[u][i]++));
    const n = clean.length;
    let h = `<table class="matrix pos-matrix"><thead><tr><th></th>${POS.map(p => `<th>${p}</th>`).join('')}</tr></thead><tbody>`;
    for (const u of UT) {
      h += `<tr><th class="rowh"><span class="og" style="color:var(--text)">${uSvg(u)}</span> ${NAME[u]}</th>`;
      m[u].forEach((c, i) => {
        const share = c / n;
        const a = Math.round((0.08 + 0.85 * share) * 255).toString(16).padStart(2, '0');
        const isMax = c === Math.max(...m[u]) && c > 0;
        h += `<td class="${isMax ? 'fav' : ''}" style="background:#3fb8ff${a}" data-tip="${NAME[u]} on the ${POS[i]}<br>${c} of ${n} days (${pct(c, n)}%)">${pct(c, n)}%</td>`;
      });
      h += '</tr>';
    }
    el.innerHTML = h + `</tbody></table><div class="pos-note">Pure chance would be 33% everywhere. Based on ${n} clean day${n === 1 ? '' : 's'}.</div>`;
  }

  // ---------------------------------------------------------- pattern detector
  // Regularized upper incomplete gamma Q(a, x) → χ² survival function.
  function lnGamma(z) {
    const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < 8; i++) x += g[i] / (z + i + 1);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  function gammaQ(a, x) {
    if (x <= 0) return 1;
    if (x < a + 1) { // series for P
      let sum = 1 / a, del = sum, ap = a;
      for (let i = 0; i < 500; i++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
      return 1 - sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
    }
    let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; // continued fraction for Q
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a); b += 2;
      d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-12) break;
    }
    return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
  }
  const chiP = (x, df) => gammaQ(df / 2, x / 2);
  function gof(obs) { // goodness of fit vs uniform
    const n = obs.reduce((a, b) => a + b, 0), e = n / obs.length;
    const x = obs.reduce((s, o) => s + (o - e) ** 2 / e, 0);
    return { x, df: obs.length - 1, p: chiP(x, obs.length - 1), n, e };
  }
  const fmtP = p => p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`;
  function verdict(p, minOk) {
    if (!minOk) return '<span class="verdict na">NEED MORE DATA</span>';
    return p < 0.05 ? '<span class="verdict yes">PATTERN DETECTED</span>' : '<span class="verdict no">LOOKS RANDOM</span>';
  }
  function renderPattern(st) {
    const el = $('pattern');
    const clean = st.rows.filter(([, o]) => o !== 'MIX');
    const out = [];

    // 1. Are the six orders equally likely?
    const g1 = gof(ORDERS.map(o => st.count[o]));
    out.push(`<div class="test"><div class="q">Are all six orders equally likely?</div>
      <div class="stat">χ²(${g1.df}) = ${g1.x.toFixed(2)}, ${fmtP(g1.p)}, n = ${g1.n}</div>${verdict(g1.p, g1.e >= 2)}</div>`);

    // 2. Does any utensil have a favourite position?
    const posTests = UT.map(u => {
      const obs = [0, 0, 0];
      clean.forEach(([, o]) => obs[o.indexOf(u)]++);
      return { u, ...gof(obs), obs };
    });
    const worst = posTests.reduce((a, b) => (b.p < a.p ? b : a));
    const pAdj = Math.min(1, worst.p * 3); // Bonferroni for 3 utensils
    const fav = POS[worst.obs.indexOf(Math.max(...worst.obs))];
    out.push(`<div class="test"><div class="q">Does any utensil have a favourite spot?</div>
      <div class="stat">Strongest: ${NAME[worst.u].toLowerCase()} prefers ${fav.toLowerCase()} · χ²(2) = ${worst.x.toFixed(2)}, ${fmtP(pAdj)} (corrected for 3 tests)</div>
      ${verdict(pAdj, clean.length >= 9)}</div>`);

    // 3. Is the order "sticky" from one logged day to the next?
    let rep = 0, pairs = 0;
    st.rows.forEach(([d, o], i) => { if (i) { pairs++; if (st.rows[i - 1][1] === o) rep++; } });
    const pSame = ALL.reduce((s, o) => s + (st.count[o] / (st.n || 1)) ** 2, 0);
    const expRep = pairs * pSame;
    let pStick = 1;
    if (pairs && pSame > 0 && pSame < 1) { // one-sided binomial tail P(X >= rep)
      let lc = 0, tail = 0;
      for (let k = 0; k <= pairs; k++) {
        if (k) lc += Math.log((pairs - k + 1) / k);
        if (k >= rep) tail += Math.exp(lc + k * Math.log(pSame) + (pairs - k) * Math.log(1 - pSame));
      }
      pStick = Math.min(1, tail);
    }
    out.push(`<div class="test"><div class="q">Does the order stick around day to day?</div>
      <div class="stat">Same as previous day ${rep} of ${pairs} times; chance predicts ${expRep.toFixed(1)} · ${fmtP(pStick)}</div>
      ${verdict(pStick, pairs >= 8)}</div>`);

    // 4. Does the weekday matter?
    const days = [0, 1, 2, 3, 4];
    const wdRows = clean.filter(([d]) => wdOf(d) < 5);
    const tab = ORDERS.map(o => days.map(w => wdRows.filter(([d, x]) => x === o && wdOf(d) === w).length));
    const rT = tab.map(r => r.reduce((a, b) => a + b, 0)), cT = days.map((_, j) => tab.reduce((s, r) => s + r[j], 0));
    const N = rT.reduce((a, b) => a + b, 0);
    const rI = ORDERS.map((_, i) => i).filter(i => rT[i]), cI = days.filter(j => cT[j]);
    let x4 = 0;
    rI.forEach(i => cI.forEach(j => { const e = rT[i] * cT[j] / N; x4 += (tab[i][j] - e) ** 2 / e; }));
    const df4 = (rI.length - 1) * (cI.length - 1);
    const p4 = df4 > 0 ? chiP(x4, df4) : 1;
    out.push(`<div class="test"><div class="q">Does the weekday change the order?</div>
      <div class="stat">χ²(${df4}) = ${x4.toFixed(2)}, ${fmtP(p4)}, n = ${N}${N < 60 ? ' · rough with this little data' : ''}</div>
      ${verdict(p4, df4 > 0 && N >= 30)}</div>`);

    el.innerHTML = out.join('');
  }

  // -------------------------------------------------------------------- history
  function renderHistory() {
    const el = $('history');
    const t = todayKey();
    const st = sorted();
    const first = st.length ? st[0][0] : t;
    // start on the Monday of the earliest week (classic: at least 12 weeks back)
    let start = PIXEL ? first : addDays(t, -7 * 11);
    if (first < start) start = first;
    start = addDays(start, -wdOf(start));
    const end = addDays(t, 6 - wdOf(t));
    const weeks = Math.round(dayDiff(start, end) / 7) + 1;
    const rows = [0, 1, 2, 3, 4]; // no food at the weekend, so no weekend rows

    let h = `<div class="cal" style="grid-template-columns: auto repeat(${weeks}, ${PIXEL ? 'var(--cell-w)' : '22px'})"><div></div>`;
    let lastM = -1;
    for (let w = 0; w < weeks; w++) {
      const d = dateOf(addDays(start, w * 7));
      const m = d.getMonth();
      h += `<div class="mlabel">${m !== lastM ? MON[m] : ''}</div>`;
      lastM = m;
    }
    if (PIXEL) { // "week of" day numbers under the months
      h += '<div class="dlabel"></div>';
      for (let w = 0; w < weeks; w++) h += `<div class="wlabel">${dateOf(addDays(start, w * 7)).getDate()}</div>`;
    }
    for (const r of rows) {
      h += `<div class="dlabel">${PIXEL ? WD[r] : WD[r].slice(0, 2)}</div>`;
      for (let w = 0; w < weeks; w++) {
        const k = addDays(start, w * 7 + r);
        const o = entries.get(k);
        const fut = k > t;
        const cls = ['cell', o ? 'has ' + o : '', fut ? 'future' : '', k === t ? 'today' : '', k === sel ? 'sel' : ''].join(' ');
        const tip = `${esc(pretty(k))}<br>${o ? `<span class='code'>${o}</span> ${esc(label(o))}` : fut ? 'the future' : 'not logged'}`;
        h += `<button type="button" class="${cls}" ${fut ? 'disabled' : `data-day="${k}"`} style="${o ? 'background-color:' + COLOR[o] : ''}"
          data-tip="${tip}" aria-label="${esc(pretty(k))}: ${o ? esc(label(o)) : 'not logged'}"></button>`;
      }
    }
    el.innerHTML = h + '</div>';
    // keep the selected day in view (today, by default → scrolled to the right)
    const c = el.querySelector('.cell.sel') || el.querySelector('.cell.today');
    if (c) el.scrollLeft = Math.max(0, c.offsetLeft - el.clientWidth + 90);
  }
  function renderLegend() {
    if (PIXEL) {
      $('legend').innerHTML = ALL.map(o => `<span class="li"><span class="sw-cell cell has ${o}" style="background-color:${COLOR[o]}">${
        o === 'MIX' ? '<span class="q">?</span>' : [...o].map(miniSvg).join('')}</span>${o === 'MIX' ? 'MIXED' : o}</span>`).join('');
      return;
    }
    $('legend').innerHTML = ALL.map(o =>
      `<span class="li"><span class="sw ${o}" style="background-color:${COLOR[o]}"></span>${o === 'MIX' ? 'MIXED' : o}</span>`).join('');
  }

  // -------------------------------------------------------------------- tooltip
  const tip = $('tip');
  let tipTimer = 0;
  function showTip(target, x, y) {
    tip.innerHTML = target.getAttribute('data-tip');
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > innerWidth - 6) left = x - r.width - 14;
    if (left < 6) left = 6;
    if (top + r.height > innerHeight - 6) top = y - r.height - 14;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY); else tip.hidden = true;
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tip]');
    if (!t || t.dataset.day) return; // history cells edit instead
    const r = t.getBoundingClientRect();
    showTip(t, r.left + r.width / 2, r.top);
    clearTimeout(tipTimer); tipTimer = setTimeout(() => { tip.hidden = true; }, 2500);
  });
  addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  // --------------------------------------------------------------------- wiring
  function renderAll() {
    const st = stats();
    const first = st.rows[0];
    renderEntry(); renderHud(st); renderFreq(st); renderOracle(st); renderGame(); renderBoard();
    renderWeekday(st); renderPosition(st); renderPattern(st); renderHistory();
  }

  $('slots').addEventListener('click', e => {
    if (suppressClick) { suppressClick = false; return; }
    if (e.target.closest('.rack')) { clearSlot(0); return; }
    const b = e.target.closest('.bin');
    if (b) clearSlot(+b.dataset.i);
  });
  $('slots').addEventListener('keydown', e => {
    const b = e.target.closest('.bin, .rack');
    if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); clearSlot(+(b.dataset.i || 0)); }
  });
  $('tray').addEventListener('click', e => {
    if (suppressClick) { suppressClick = false; return; }
    const b = e.target.closest('.utensil');
    if (b && !b.disabled) tapUtensil(b.dataset.u);
  });
  $('prev').addEventListener('click', () => goto(addDays(sel, -1)));
  $('next').addEventListener('click', () => goto(addDays(sel, 1)));
  $('save').addEventListener('click', save);
  $('del').addEventListener('click', del);
  $('reset').addEventListener('click', cancelOrReset);
  $('fix').addEventListener('click', startFix);
  $('history').addEventListener('click', e => {
    const c = e.target.closest('[data-day]');
    if (!c) return;
    goto(c.dataset.day);
    $('entry').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toUpperCase();
    if (UT.includes(k)) { tapUtensil(k); e.preventDefault(); }
    else if (k === 'M' || k === '?') tapUtensil('MIX');
    else if (e.key === 'Backspace') {
      e.preventDefault();
      if (mixed) clearSlot(0);
      else { const i = [2, 1, 0].find(j => draft[j]); if (i !== undefined) clearSlot(i); }
    }
    else if (e.key === 'Enter' && !$('save').disabled && e.target.tagName !== 'BUTTON') save();
    else if (e.key === 'ArrowLeft') goto(addDays(sel, -1));
    else if (e.key === 'ArrowRight') goto(addDays(sel, 1));
  });

  async function load(quiet) {
    try {
      const rows = await store.list();
      entries = new Map(rows.filter(r => ALL.includes(r.ord)).map(r => [r.day, r.ord]));
      // keep an unsaved draft / correction; otherwise show what is stored
      if (!editing && (!quiet || isEmpty() || entries.has(sel))) setDraftFromEntry();
      if (!DEMO) $('banner').hidden = true;
      refreshGame();
    } catch (e) {
      const b = $('banner');
      b.hidden = false; b.className = 'banner error';
      b.textContent = `Could not reach the database (${e.message}). Check config.js and that supabase/migrations/20261211000000_init.sql was run.`;
    }
    renderAll();
  }

  // the day can roll over while the page is open on a phone
  let lastToday = todayKey();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const t = todayKey();
    if (t !== lastToday) { // was on the newest loggable day → follow it
      if (sel === (isWeekend(lastToday) ? prevWorkday(lastToday) : lastToday)) sel = lastWorkday();
      lastToday = t;
    }
    load(true);
  });

  const HINT = $('hint').innerHTML;
  if (DEMO) {
    const b = $('banner');
    b.hidden = false;
    b.innerHTML = 'DEMO MODE: entries are only saved in this browser. Fill in <code>config.js</code> to share them with the office.';
  }
  renderLegend();
  renderAll();
  load();
})();
