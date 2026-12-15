// Small drawn parts
const P = (r, a) => `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
// the toothed drive hub that sits in every reel (and in every token)
export const hub = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#fffdf4"/><circle cx="50" cy="50" r="47" fill="none" stroke="#0003" stroke-width="3"/><circle cx="50" cy="50" r="31" fill="#2b2320"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="44.5" y="17" width="11" height="17" rx="3" fill="#fffdf4" transform="rotate(${i * 60} 50 50)"/>`).join('')}<rect x="45" y="3" width="10" height="9" rx="3" fill="#ff5a3c"/></svg>`;
export const gear = n => {
  let d = ''; const s = Math.PI * 2 / n; for (let i = 0; i < n; i++) { const a = i * s; d += `${i ? 'L' : 'M'}${P(40, a)}L${P(49, a + s * .16)}L${P(49, a + s * .42)}L${P(40, a + s * .58)}`; }
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" fill="currentColor" d="${d}ZM50 41a9 9 0 1 0 .01 0ZM50 16a8 8 0 1 0 .01 0ZM50 68a8 8 0 1 0 .01 0ZM24 42a8 8 0 1 0 .01 0ZM76 42a8 8 0 1 0 .01 0Z"/></svg>`;
};
export const screw = c => `<i class="screw ${c}"></i>`;
const ic = (d, x = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${d}${x}</svg>`;
export const ICON = {
  play: ic('<path d="M6 4.6c0-1.6 1.7-2.5 3-1.7l11 7.1c1.3.9 1.3 2.9 0 3.8l-11 7.3c-1.3.8-3-.1-3-1.7z"/>'),
  pause: ic('<rect x="4" y="3" width="6" height="18" rx="2"/><rect x="14" y="3" width="6" height="18" rx="2"/>'),
  skip: ic('<path d="M3 5.2c0-1.4 1.5-2.2 2.700-1.500l9 6.500c1 .8 1 2.400 0 3.200l-9 6.900C4.500 21 3 20.200 3 18.800z"/><rect x="17" y="3.500" width="4.500" height="17" rx="1.800"/>'),
  eject: ic('<path d="M10.400 3.700c.8-.9 2.300-.9 3.100 0l7.200 8.200c1.100 1.300.2 3.100-1.500 3.100H4.700c-1.700 0-2.600-1.800-1.500-3.100z"/><rect x="3" y="17" width="18" height="4.500" rx="1.800"/>'),
  flip: ic('<path d="M3 11a9 8 0 0 1 15-5l2-2c.7-.7 1.800-.2 1.800.7v6c0 .6-.5 1-1 1h-6c-1 0-1.400-1.100-.8-1.800l1.700-1.700A5.500 5 0 0 0 6.600 11.300 1.800 1.800 0 0 1 3 11zM21 13.500a9 8 0 0 1-15 4.600l-2 2c-.7.7-1.800.2-1.800-.7v-6c0-.6.500-1 1-1h6c1 0 1.400 1.100.8 1.800l-1.700 1.700a5.500 5 0 0 0 9.100-2.700 1.800 1.800 0 0 1 3.600.3z"/>'),
  steal: ic('<path d="M4 2h6v5.500H7.800v9H10V22H4c-1 0-1.800-.8-1.800-1.800V3.800C2.200 2.800 3 2 4 2zM20 2h-6v5.500h2.200v9H14V22h6c1 0 1.800-.8 1.800-1.800V3.800c0-1-.8-1.800-1.800-1.800z"/>'),
  down: ic('<path d="M9.500 3h5v9h3.700c1.500 0 2.200 1.800 1.200 2.800l-6.200 6.300c-.7.700-1.700.700-2.400 0l-6.200-6.300c-1-1-.300-2.800 1.200-2.800h3.700z"/>'),
  left: ic('<path d="M21 9.500v5h-9v3.700c0 1.500-1.800 2.200-2.800 1.200l-6.300-6.200a1.700 1.700 0 0 1 0-2.400l6.300-6.200c1-1 2.800-.3 2.800 1.200v3.700z"/>'),
  right: ic('<path d="M3 9.500v5h9v3.700c0 1.500 1.800 2.200 2.800 1.200l6.300-6.200a1.700 1.700 0 0 0 0-2.400l-6.300-6.200c-1-1-2.800-.3-2.800 1.200v3.700z"/>'),
};
const loop = 'M96 150C40 190 8 120 52 96S150 60 168 112 92 196 66 150 120 34 196 70 246 170 190 186 112 120 160 84 284 60 262 128 196 150 214 108';
export const scribble = `<svg viewBox="0 0 300 220" aria-hidden="true" fill="none" stroke-linecap="round"><path d="${loop}" stroke="#2a130a" stroke-width="13"/><path d="${loop}" stroke="#7a4426" stroke-width="9"/><path d="${loop}" stroke="#c98a5c" stroke-width="2"/></svg>`;
// circuit board seen through the coloured plastic
export const traces = `<svg viewBox="0 0 1100 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linejoin="round"><path d="M0 24h150l22 22h170l20-20h130l26 26h150M0 38h142l22 22h190l20-20h108l26 26h168M0 100h260l18-18h200l20 20h190l22-22h390M0 114h270l18-18h180l20 20h210l22-22h380M1100 26H900l-20 20H760l-16-16H640"/><g fill="currentColor" stroke="none"><rect x="300" y="64" width="64" height="30" rx="4"/><rect x="820" y="54" width="92" height="36" rx="4"/><rect x="560" y="14" width="44" height="22" rx="4"/><circle cx="640" cy="30" r="8"/><circle cx="668" cy="66" r="8"/><circle cx="196" cy="88" r="13"/><circle cx="226" cy="88" r="13"/><circle cx="980" cy="64" r="17"/></g></svg>`;
