// Keep a Windows PC from sleeping while a run is on (the screen may still turn off). Nothing is changed permanently:
// 1. Windows' own "system required" request, held by a hidden PowerShell child that ends with this process.
// 2. If the owner's Sleepguard (SatisfyingShorts) is installed, a hold file it respects: Sleepguard suspends the PC
//    itself (SetSuspendState ignores request 1), so it must know a run is on. The file is refreshed every 5 min and
//    removed on exit; Sleepguard drops it on its own if this process dies or stops refreshing (15 min).
// No-op on other systems (GitHub Actions).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const SLEEPGUARD_DIR = process.env.SLEEPGUARD_DIR || 'E:\\SatisfyingShorts\\data\\sleepguard';

export function stayAwake(name = 'throwback song database run') {
  if (process.platform !== 'win32') return () => {};
  const ps = `
$sig = '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
$k = Add-Type -MemberDefinition $sig -Name SleepBlock -Namespace Throwback -PassThru
[void]$k::SetThreadExecutionState([uint32]'0x80000001')  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }
`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], { stdio: 'ignore', windowsHide: true });
  child.on('error', (e) => console.log('[stayawake] could not start:', e.message));
  child.unref(); // must not keep Node alive (the child waits for Node to exit)

  let hold = null, timer = null;
  if (existsSync(SLEEPGUARD_DIR)) {
    const dir = join(SLEEPGUARD_DIR, 'holds');
    hold = join(dir, `throwback-${process.pid}.json`);
    const write = () => { try { mkdirSync(dir, { recursive: true }); writeFileSync(hold, JSON.stringify({ pid: process.pid, name, since: started })); } catch (e) { console.log('[stayawake] hold file:', e.message); } };
    const started = new Date().toISOString();
    write();
    timer = setInterval(write, 5 * 60000); timer.unref();
  }
  let done = false;
  const stop = () => {
    if (done) return; done = true;
    try { child.kill(); } catch {}
    if (timer) clearInterval(timer);
    if (hold) try { unlinkSync(hold); } catch {}
  };
  process.on('exit', stop);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { stop(); process.exit(130); });
  return stop;
}
