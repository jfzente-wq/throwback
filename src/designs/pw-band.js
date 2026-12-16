import { tr } from '../core/lang.js';
// Shared middle-band geometry, state/progress bar, and persistent torn-card pile for all six Poster War looks.
// Each look styles the band, edges, cells, and torn pieces with its own ink, typography, and motion.

/**
 * Computes the unified 5-cell middle band and table layout for all Poster War looks.
 * Cells (left -> right, 180-deg symmetric around W/2):
 *   BANK (wide) | PLAY STATE & PROGRESS | DECK (center) | MENU | BIN (wide)
 */
export function pwBandLayout(w, h, safe = {}, opts = {}) {
  const U = Math.min(w / 1180, h / 820);
  const cw = 123 * U, ch = 172.2 * U, tw = 40 * U;
  // Cards stand 12 U from the edge; on a screen with a status bar or home bar they move up just enough to clear it.
  // The names, score and buttons of each seat move by the same amount (--lift0/--lift1 in pw-band.css).
  const lift = (inset, max) => Math.max(0, Math.min((inset || 0) - 10 * U, max * U));
  const safeTop = lift(safe?.top, 28), safeBot = lift(safe?.bottom, 20);
  document.documentElement.style.setProperty('--lift0', safeBot + 'px');
  document.documentElement.style.setProperty('--lift1', safeTop + 'px');
  const rowY0 = h - (ch / 2 + 12 * U + safeBot);
  const rowY1 = ch / 2 + 12 * U + safeTop;
  const tray0 = h - (ch + 34 * U + safeBot);
  const tray1 = ch + 34 * U + safeTop;
  const row = { x0: 16 * U + (safe?.left || 0), x1: w - 16 * U - (safe?.right || 0), h: ch + 24 * U };

  // Middle band dimensions
  const bandH = 128 * U;
  const cellH = 104 * U;
  const cellGap = 12 * U;
  const cy = h / 2;
  const cx = w / 2;
  const totalW = Math.min(w - 32 * U - (safe?.left || 0) - (safe?.right || 0), 1132 * U);
  const deckCellW = 184 * U;
  const midCellW = 172 * U;
  const wingW = Math.max(180 * U, (totalW - deckCellW - 2 * midCellW - 4 * cellGap) / 2);

  const bankX = cx - deckCellW / 2 - cellGap - midCellW - cellGap - wingW / 2;
  const stateX = cx - deckCellW / 2 - cellGap - midCellW / 2;
  const deckX = cx;
  const menuX = cx + deckCellW / 2 + cellGap + midCellW / 2;
  const binX = cx + deckCellW / 2 + cellGap + midCellW + cellGap + wingW / 2;

  // Deck card stack: exact 1 : 1.4 card aspect ratio, rotated 90 deg to lie horizontally inside Cell 3
  const dw = 80 * U, dh = dw * 1.4; // visual on screen: 112*U wide x 80*U tall

  // Menu button centered inside Cell 4, >= 48px tall and well separated from Deck
  const menuW = Math.max(88, midCellW - 28 * U);
  const menuH = Math.max(48, 56 * U);

  // Tidy 1- or 2-row grid for up to 12 tokens inside BANK cell (clear of side labels)
  const bankPos = (i, n) => {
    const innerW = wingW - 76 * U;
    if (n <= 5) {
      const sp = n > 1 ? Math.min(tw * 1.08, innerW / Math.max(1, n - 1)) : 0;
      const x = bankX + (n > 1 ? (i - (n - 1) / 2) * sp : 0);
      return { x, y: cy, r: 0 };
    }
    const topN = Math.ceil(n / 2), botN = n - topN;
    const isTop = i < topN;
    const idx = isTop ? i : i - topN;
    const cnt = isTop ? topN : botN;
    const sp = cnt > 1 ? Math.min(tw * 1.04, innerW / Math.max(1, cnt - 1)) : 0;
    const rowOff = tw * .52;
    return {
      x: bankX + (cnt > 1 ? (idx - (cnt - 1) / 2) * sp : 0),
      y: cy + (isTop ? -rowOff : rowOff),
      r: 0,
    };
  };

  const band = {
    cx, cy, U, bandH, cellH, cellGap, totalW,
    cells: {
      bank: { x: bankX, y: cy, w: wingW, h: cellH },
      state: { x: stateX, y: cy, w: midCellW, h: cellH },
      deck: { x: deckX, y: cy, w: deckCellW, h: cellH },
      menu: { x: menuX, y: cy, w: midCellW, h: cellH },
      bin: { x: binX, y: cy, w: wingW, h: cellH },
    },
  };

  return {
    U, band,
    layout: {
      cw, ch, tw,
      spine: cw * (opts.spine ?? .35),
      gap: cw * .07,
      rows: [{ y: rowY0, ...row }, { y: rowY1, ...row }],
      deck: { x: deckX, y: cy, w: dw, h: dh, r: 90 },
      bin: { x: binX, y: cy, w: wingW, h: cellH },
      bank: { x: bankX, y: cy, w: wingW, h: cellH, r: cellH / 2 },
      menu: { x: menuX, y: cy, w: menuW, h: menuH },
      trays: [
        { x: w - 42 * U - (safe?.right || 0), y: tray0, w: 500 * U, align: 'end' },
        { x: 42 * U + (safe?.left || 0), y: tray1, w: 500 * U, align: 'end' },
      ],
      loose: [{ x: cx, y: cy + 124 * U }, { x: cx, y: cy - 124 * U }],
      bankPos,
    },
  };
}

/**
 * Mounts the shared 5-cell band architecture into #play (at z-index 1, pointer-events: none).
 * Renders the top/bottom living edges, the 5 aligned cell frames, and the dual-sided Play State & Progress cell.
 */
export function createBand(g) {
  const el = document.createElement('div');
  el.className = 'pwb';
  el.innerHTML = `
    <div class="pwb-bg"></div>
    <i class="pwb-edge hi"></i>
    <i class="pwb-edge lo"></i>
    <div class="pwb-grid">
      <div class="pwb-cell c-bank"></div>
      <div class="pwb-cell c-state">
        <span class="pwb-lbl u" data-notr data-bf="state"></span>
        <div class="pwb-mid">
          <i class="pwb-arrow" aria-hidden="true"></i>
          <div class="pwb-meter"><i class="pwb-fill"></i></div>
        </div>
        <span class="pwb-lbl d" data-notr data-bf="state"></span>
      </div>
      <div class="pwb-cell c-deck"></div>
      <div class="pwb-cell c-menu"></div>
      <div class="pwb-cell c-bin"></div>
    </div>`;
  g.play.prepend(el);
  const fill = el.querySelector('.pwb-fill');
  const lbls = [...el.querySelectorAll('[data-bf="state"]')];
  const cells = {
    bank: el.querySelector('.c-bank'),
    state: el.querySelector('.c-state'),
    deck: el.querySelector('.c-deck'),
    menu: el.querySelector('.c-menu'),
    bin: el.querySelector('.c-bin'),
  };
  let lastFill = -1, lastMode = '', lastTxt = '';

  function layout(band) {
    el.style.top = (band.cy - band.bandH / 2) + 'px';
    el.style.height = band.bandH + 'px';
    for (const k in cells) {
      const c = band.cells[k], node = cells[k];
      node.style.left = (c.x - c.w / 2) + 'px';
      node.style.top = ((band.bandH - c.h) / 2) + 'px';
      node.style.width = c.w + 'px';
      node.style.height = c.h + 'px';
    }
  }

  function sync(g) {
    const a = g.active;
    let txt = 'Draw', mode = 'idle';
    if (g.phase === 'over') { txt = 'Done'; mode = 'idle'; }
    else if (!a) { txt = 'Draw'; mode = 'idle'; }
    else if (a.st === 'revealed') { txt = 'Reveal'; mode = 'reveal'; }
    else if (a.st === 'window') { txt = 'window'; mode = 'window'; }
    else if (g.steal) { txt = 'Stolen?'; mode = 'steal'; }
    else if (a.au === 'playing') { txt = 'Playing'; mode = 'play'; }
    else if (a.au === 'paused') { txt = 'Paused'; mode = 'pause'; }
    else if (a.au === 'done') { txt = 'Place'; mode = 'done'; }
    else { txt = 'Listen'; mode = 'idle'; }

    txt = txt === 'window' ? tr('Steal {n}s', { n: Math.ceil(g.windowLeft || 0) }) : tr(txt);
    if (txt !== lastTxt) { lastTxt = txt; lbls.forEach(n => { n.textContent = txt; }); }
    if (mode !== lastMode) { lastMode = mode; el.dataset.mode = mode; }
  }

  function frame(g) {
    const a = g.active;
    let p = 0;
    if (a?.st === 'window') {
      p = Math.max(0, Math.min(1, (g.windowLeft || 0) / (g.set.window || 5)));
      const txt = tr('Steal {n}s', { n: Math.ceil(g.windowLeft || 0) });
      if (txt !== lastTxt) { lastTxt = txt; lbls.forEach(n => { n.textContent = txt; }); }
    } else if (a && (a.au === 'playing' || a.au === 'paused' || a.au === 'done')) {
      p = Math.max(0, Math.min(1, g.progress || 0));
    }
    const q = Math.round(p * 250) / 250;
    if (q !== lastFill) {
      lastFill = q;
      fill.style.transform = `scaleX(${q})`;
    }
  }

  return { el, layout, sync, frame };
}

/**
 * Manages persistent torn card halves inside the bin (max 4 torn cards = 8 DOM nodes).
 * Halves animate from the wrong card's position into the bin and remain torn until reset.
 */
export function createTornPile(maxCards = 4) {
  let entries = [], count = 0; // [{ halves: [el0, el1], spec: [{ ox, oy, rot, sc }, ...] }]

  function placeHalf(el, bin, L, sp) {
    const x = bin.x + sp.ox * bin.w - L.cw / 2;
    const y = bin.y + sp.oy * bin.h - L.ch / 2;
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${sp.rot.toFixed(1)}deg) scale(${sp.sc.toFixed(3)})`;
  }

  function tearIntoBin(g, card, song, team, clipPairFn, faceMarkupFn, reducedMotion) {
    const r = team ? 180 : 0, L = g.L, b = L.bin;
    card.dataset.torn = '1';
    card.classList.add('gone');
    const idx = count++;
    // Spread torn pairs neatly across the wide bin cell so the two halves visibly stay torn apart
    const slotX = ((idx % 3) - 1) * .17 + (Math.random() - .5) * .04;
    const slotY = (Math.random() - .5) * .12;
    const baseRot = (Math.random() - .5) * 28 + (r ? 180 : 0);
    const sc = Math.min(.50, (b.h * .76) / L.ch);
    const clips = clipPairFn(song); // [topClipCSS, botClipCSS]
    const halves = [], specs = [];

    clips.forEach((clip, i) => {
      const up = i === 0;
      const e = document.createElement('div');
      e.className = 'torn-piece abs';
      e.style.zIndex = String(6 + i);
      e.innerHTML = `<div style="clip-path:${clip}">${faceMarkupFn(song)}</div>`;
      g.play.append(e);

      const s = (up ? -1 : 1) * (r ? -1 : 1);
      // Slight separation between the two torn halves in the bin so the tear is clearly visible
      const sp = {
        ox: slotX + (up ? -.055 : .055),
        oy: slotY + (up ? -.045 : .045),
        rot: baseRot + (up ? -14 : 16),
        sc,
      };
      const sx = card._x - L.cw / 2, sy = card._y - L.ch / 2;
      const tx = b.x + sp.ox * b.w - L.cw / 2, ty = b.y + sp.oy * b.h - L.ch / 2;
      const finalT = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) rotate(${sp.rot.toFixed(1)}deg) scale(${sp.sc.toFixed(3)})`;
      e.style.transform = finalT;

      if (!reducedMotion) {
        e.animate([
          { transform: `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) rotate(${r}deg) scale(1)` },
          { transform: `translate(${(sx - s * 16).toFixed(1)}px,${(sy + s * 24).toFixed(1)}px) rotate(${r + s * 10}deg) scale(.92)`, offset: .32, easing: 'cubic-bezier(.5,0,.8,.6)' },
          { transform: finalT },
        ], { duration: 780, easing: 'cubic-bezier(.2,1,.4,1)' });
      }
      halves.push(e);
      specs.push(sp);
    });

    entries.push({ halves, specs });
    while (entries.length > maxCards) {
      const old = entries.shift();
      old.halves.forEach(n => n.remove());
    }
  }

  function relayout(g) {
    if (!g?.L?.bin || !entries.length) return;
    const L = g.L, b = L.bin;
    for (const ent of entries) {
      ent.halves.forEach((el, i) => placeHalf(el, b, L, ent.specs[i]));
    }
  }

  function clear(g) {
    entries.forEach(ent => ent.halves.forEach(n => n.remove()));
    entries = []; count = 0;
    g?.play?.querySelectorAll('.torn-piece,.torn').forEach(n => n.remove());
  }

  return { tearIntoBin, relayout, clear };
}
