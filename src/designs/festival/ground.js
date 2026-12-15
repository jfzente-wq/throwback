// The festival ground seen straight from above, as one SVG. Point-symmetric around the stage so it reads the same from both sides.
// Colours are CSS variables (the time of day); shadows fall away from the stage, where the light is.
const { cos, sin, PI } = Math, TAU = PI * 2, f = n => n.toFixed(1);
const star = (x, y, R, r, n = 5, a0 = -PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const q = i % 2 ? r : R, a = a0 + i * PI / n; return `${f(x + cos(a) * q)},${f(y + sin(a) * q)}`; }).join(' ');
export { star };

/** round striped tent roof from above */
function tent(x, y, r, a, b, n = 12) {
  let s = ''; for (let i = 0; i < n; i++) { const p = i * TAU / n + .13, q = (i + 1) * TAU / n + .13, m = (p + q) / 2; s += `<path d="M${f(x)} ${f(y)}L${f(x + cos(p) * r)} ${f(y + sin(p) * r)}Q${f(x + cos(m) * r * 1.16)} ${f(y + sin(m) * r * 1.16)} ${f(x + cos(q) * r)} ${f(y + sin(q) * r)}Z" fill="${i % 2 ? a : b}"/>`; }
  return s + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .17)}" fill="#1B1A3B"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .1)}" fill="#FFC929"/>`;
}
function tree(x, y, r, dx) { let s = `<ellipse class="sh" cx="${f(x + dx)}" cy="${f(y)}" rx="${f(r * 1.1)}" ry="${f(r * 1.02)}"/>`; const blob = (R, q, n, c) => { for (let i = 0; i < n; i++) { const a = i * TAU / n + r; s += `<circle class="${c}" cx="${f(x + cos(a) * q)}" cy="${f(y + sin(a) * q)}" r="${f(R)}"/>`; } }; blob(r * .46, r * .62, 8, 't1'); blob(r * .4, r * .3, 6, 't2'); s += `<circle class="t3" cx="${f(x)}" cy="${f(y)}" r="${f(r * .34)}"/>`; return s; }

export function ground(W, H, u, rowTop) {
  const X = W / 2, Y = H / 2, o = []; const R = 104 * u;
  o.push(`<rect class="g1" width="${W}" height="${H}"/>`);
  // mown rings around the stage
  for (let r = 860; r > 150; r -= 92) o.push(`<circle class="${(r - 860) / 92 % 2 ? 'g1' : 'g2'}" cx="${X}" cy="${Y}" r="${f(r * u)}"/>`);
  // path: a lane to both sides and a round plaza
  o.push(`<g class="pa"><rect x="0" y="${f(Y - 47 * u)}" width="${W}" height="${f(94 * u)}"/><circle cx="${X}" cy="${Y}" r="${f(158 * u)}"/></g>`);
  o.push(`<g class="pb">`); for (let i = 0; i < 46; i++) { const x = ((i * 137.5) % 1180) * u + (W - 1180 * u) / 2, y = Y + (((i * 53) % 80) - 40) * u; if (Math.abs(x - X) < 160 * u) continue; o.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((3 + i % 4) * u)}" ry="${f((2 + i % 3) * u)}"/>`); } o.push('</g>');
  // grass tufts and daisies
  for (let i = 0; i < 60; i++) { const a = i * 2.399, q = (190 + i * 7.4) * u, x = X + cos(a) * q * 1.25, y = Y + sin(a) * q * .62; if (Math.abs(y - Y) < 60 * u || Math.abs(y - Y) > rowTop - Y) continue; o.push(i % 3 ? `<path class="tu" d="M${f(x - 5 * u)} ${f(y)}q${f(3 * u)} ${f(-9 * u)} ${f(5 * u)} 0q${f(2 * u)} ${f(-9 * u)} ${f(5 * u)} 0z"/>` : `<g><circle cx="${f(x)}" cy="${f(y)}" r="${f(4.2 * u)}" fill="#FFFBF2"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(1.9 * u)}" fill="#FFC929"/></g>`); }
  // tents and trees at both ends, mirrored through the centre
  for (const s of [-1, 1]) {
    const x = X + s * 548 * u; if (s > 0) o.push(`<circle class="sh" cx="${f(x + s * 9 * u)}" cy="${f(Y)}" r="${f(50 * u)}"/>`); if (s > 0) o.push(tent(x, Y, 46 * u, '#FFFBF2', '#FFC929'));
    o.push(tree(X + s * 478 * u, Y - s * 56 * u, 25 * u, s * 6 * u), tree(X + s * 502 * u, Y + s * 62 * u, 20 * u, s * 6 * u), tree(X + s * 296 * u, Y - s * 70 * u, 22 * u, s * 5 * u));
  }
  // strings of lights from the stage to the far ends
  for (const s of [-1, 1]) for (const v of [-1, 1]) { const x0 = X + s * 96 * u, y0 = Y + v * 60 * u, x1 = X + s * 590 * u, y1 = Y + v * 96 * u, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + v * 24 * u, pt = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1]; o.push(`<path class="wire" d="M${f(x0)} ${f(y0)}Q${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" stroke-width="${f(2 * u)}"/>`); for (let i = 1; i < 14; i++) { const [x, y] = pt(i / 14); o.push(`<circle class="halo" cx="${f(x)}" cy="${f(y)}" r="${f(13 * u)}"/><circle class="bulb" cx="${f(x)}" cy="${f(y)}" r="${f(4.4 * u)}"/>`); } }
  // calm strips for the timelines
  for (const t of [0, 1]) o.push(`<g${t ? ` transform="rotate(180 ${X} ${Y})"` : ''}><rect class="rw" x="0" y="${f(rowTop - 18 * u)}" width="${W}" height="${f(H - rowTop + 18 * u)}"/><rect class="rb" x="0" y="${f(H - 77 * u)}" width="${W}" height="${f(77 * u)}"/></g>`);
  // stage
  o.push(`<circle class="sh" cx="${X}" cy="${Y}" r="${f(R + 11 * u)}"/><circle cx="${X}" cy="${Y}" r="${f(R + 4 * u)}" fill="#1B1A3B"/><circle cx="${X}" cy="${Y}" r="${f(R - 9 * u)}" fill="#E5533D"/>`);
  for (let i = 0; i < 16; i += 2) { const a = i * TAU / 16 + PI / 16, b = a + TAU / 16, q = R - 9 * u; o.push(`<path d="M${X} ${Y}L${f(X + cos(a) * q)} ${f(Y + sin(a) * q)}A${f(q)} ${f(q)} 0 0 1 ${f(X + cos(b) * q)} ${f(Y + sin(b) * q)}Z" fill="#FF8A3D"/>`); }
  o.push(`<circle cx="${X}" cy="${Y}" r="${f(R - 9 * u)}" fill="none" stroke="#1B1A3B" stroke-opacity=".22" stroke-width="${f(6 * u)}"/>`);
  return `<svg class="ground" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${o.join('')}</svg>`;
}

/** light beams: two per team, from the stage out over the crowd */
export function beams(W, H, u, rowTop) {
  const X = W / 2, Y = H / 2, B = (a, w, t) => { const L = 620 * u, p = a - w, q = a + w; return `<path class="beam b${t}" d="M${X} ${Y}L${f(X + cos(p) * L)} ${f(Y + sin(p) * L)}L${f(X + cos(q) * L)} ${f(Y + sin(q) * L)}Z" fill="url(#lb)"/>`; };
  return `<svg class="beams" style="top:${H - rowTop}px" width="${W}" height="${2 * rowTop - H}" viewBox="0 ${H - rowTop} ${W} ${2 * rowTop - H}"><defs><radialGradient id="lb" gradientUnits="userSpaceOnUse" cx="${X}" cy="${Y}" r="${f(600 * u)}"><stop offset=".15" stop-color="#FFE9A0" stop-opacity=".85"/><stop offset="1" stop-color="#FFE9A0" stop-opacity="0"/></radialGradient></defs>${[.62, 1.2, 1.94, 2.52].map(a => B(a, .13, 0) + B(a + PI, .13, 1)).join('')}</svg>`;
}

/** the barrier in front of a crowd with a garland in the team colours; the rope the flags hang from is its lower rail */
export function fence(W, u, t, T) {
  const n = Math.ceil(W / (40 * u)), w = W / n, h = 34 * u, c = [T.m, '#FFFBF2', T.m, '#FFC929']; let s = `<rect class="fs" x="0" y="${f(8 * u)}" width="${W}" height="${f(26 * u)}"/><rect x="0" y="${f(3 * u)}" width="${W}" height="${f(9 * u)}" fill="${T.d}"/><rect x="0" y="${f(1 * u)}" width="${W}" height="${f(7 * u)}" fill="${T.m}"/>`;
  for (let i = 0; i < n; i++) s += `<path d="M${f(i * w + 3 * u)} ${f(8 * u)}h${f(w - 6 * u)}l${f(-w / 2 + 3 * u)} ${f(19 * u)}z" fill="${c[i % 4]}"/>`;
  return `<div class="fence" data-team="${t}"><svg width="${W}" height="${f(h)}" viewBox="0 0 ${W} ${f(h)}">${s}<rect x="0" y="${f(30 * u)}" width="${W}" height="${f(4 * u)}" fill="#FFC929"/></svg></div>`;
}
/** menu: poster view of the entrance */
export function gate(W, H, u) {
  const X = W / 2, o = [], sun = H * .44; o.push(`<rect class="sky" width="${W}" height="${H}"/>`);
  for (let i = 0; i < 24; i++) { const a = PI + i * PI / 24 * 1.0, b = a + PI / 48, L = 1100 * u; o.push(`<path class="ray" d="M${X} ${f(sun)}L${f(X + cos(a) * L)} ${f(sun + sin(a) * L)}L${f(X + cos(b) * L)} ${f(sun + sin(b) * L)}Z"/>`); }
  
  const hill = (c, y, a, p) => { let d = `M0 ${H}L0 ${f(y)}`; for (let i = 0; i <= 40; i++) d += `L${f(i * W / 40)} ${f(y + sin(i / 40 * PI * a + p) * 30 * u)}`; o.push(`<path d="${d}L${W} ${H}Z" fill="${c}"/>`); };
  hill('#2FA38B', H * .47, 3, .4);
  const top = (x, y, w, h, a, b) => { for (let i = 0; i < 6; i++) o.push(`<path d="M${f(x)} ${f(y - h)}L${f(x - w + i * w / 3)} ${f(y)}h${f(w / 3)}Z" fill="${i % 2 ? a : b}"/>`); o.push(`<rect x="${f(x - w)}" y="${f(y)}" width="${f(w * 2)}" height="${f(26 * u)}" fill="${b}"/><path d="M${f(x)} ${f(y - h - 26 * u)}v${f(26 * u)}" stroke="#1B1A3B" stroke-width="${f(4 * u)}"/><path d="M${f(x)} ${f(y - h - 27 * u)}l${f(24 * u)} ${f(8 * u)}l${f(-24 * u)} ${f(8 * u)}z" fill="#FFFBF2"/>`); };
  { const x = X - 466 * u, y = H * .43 - 96 * u, r = 84 * u, n = 10; o.push(`<path d="M${f(x - 60 * u)} ${f(y + 190 * u)}L${f(x)} ${f(y)}L${f(x + 60 * u)} ${f(y + 190 * u)}" fill="none" stroke="#1B1A3B" stroke-width="${f(9 * u)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="#1B1A3B" stroke-width="${f(7 * u)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * .62)}" fill="none" stroke="#1B1A3B" stroke-width="${f(3 * u)}"/>`); for (let i = 0; i < n; i++) { const a = i * TAU / n, px = x + cos(a) * r, py = y + sin(a) * r, c = ['#FF3F5E', '#FFC929', '#FFFBF2', '#2478F4', '#FF8A3D'][i % 5]; o.push(`<path d="M${f(x)} ${f(y)}L${f(px)} ${f(py)}" stroke="#1B1A3B" stroke-width="${f(3 * u)}"/><path d="M${f(px - 14 * u)} ${f(py)}h${f(28 * u)}a${f(14 * u)} ${f(14 * u)} 0 0 1 ${f(-28 * u)} 0z" fill="${c}"/><path d="M${f(px - 16 * u)} ${f(py - 3 * u)}a${f(16 * u)} ${f(12 * u)} 0 0 1 ${f(32 * u)} 0z" fill="#1B1A3B"/>`); } o.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(12 * u)}" fill="#FFC929"/>`); }
  top(X + 466 * u, H * .45, 104 * u, 150 * u, '#FFFBF2', '#2478F4');
  hill('#1F7F6B', H * .58, 2, 2.2); hill('#14604F', H * .78, 2.6, .2);
  for (const x of [-582, -342, 342, 582]) o.push(`<rect x="${f(X + (x - 5) * u)}" y="${f(H / 2 - 56 * u)}" width="${f(10 * u)}" height="${f(H / 2 + 60 * u)}" rx="${f(5 * u)}" fill="#8A5A3A"/>`);
  return `<svg class="gatebg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${o.join('')}</svg>`;
}
