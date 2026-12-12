// On-screen debug log: the iPad has no browser console, so everything goes here.
const el = () => document.getElementById('log');
const lines = [];

function fmt(v) {
  if (v instanceof Error) {
    const extra = Object.entries(v).map(([k, x]) => `${k}=${safe(x)}`).join(' ');
    return `${v.name}: ${v.message}${extra ? ' ' + extra : ''}${v.cause ? ' cause=' + fmt(v.cause) : ''}`;
  }
  if (typeof v === 'object' && v !== null) return safe(v);
  return String(v);
}
function safe(v) {
  try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); }
}

export function log(level, ...args) {
  const t = new Date().toISOString().slice(11, 23);
  const line = `${t} ${level.padEnd(5)} ${args.map(fmt).join(' ')}`;
  lines.push(line);
  const pre = el();
  if (pre) {
    const span = document.createElement('span');
    span.className = 'l-' + level;
    span.textContent = line + '\n';
    pre.appendChild(span);
    pre.scrollTop = pre.scrollHeight;
  }
}
export const info = (...a) => log('info', ...a);
export const warn = (...a) => log('warn', ...a);
export const error = (...a) => log('error', ...a);

export function installGlobalHandlers() {
  window.addEventListener('error', (e) => error('window.onerror', e.message, e.filename + ':' + e.lineno, e.error ?? ''));
  window.addEventListener('unhandledrejection', (e) => error('unhandled promise rejection', e.reason));
  // Mirror the SDKs' own console warnings/errors into the panel.
  for (const level of ['warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...a) => { orig(...a); log(level, '[console]', ...a); };
  }
  document.getElementById('clearLog').onclick = () => { lines.length = 0; el().textContent = ''; };
  document.getElementById('copyLog').onclick = async () => {
    try { await navigator.clipboard.writeText(lines.join('\n')); info('Log copied to clipboard'); }
    catch (e) { error('Copy failed', e); }
  };
}
