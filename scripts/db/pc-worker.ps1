# PC worker for the full song database run: looks up the PC's share of the songs (part 0/2, sources without keys),
# commits progress every 20 min, restarts after a crash (max 5 times). Safe to start again after a reboot: it skips
# every song already saved. The PC stays awake while it runs (Sleepguard hold + Windows request, see stayawake.mjs).
#   powershell -ExecutionPolicy Bypass -File scripts\db\pc-worker.ps1
param([string]$Part = '0/2')
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $PSScriptRoot '..\..')
$env:PATH = "$env:LOCALAPPDATA\Programs\PortableGit\cmd;$env:PATH"
New-Item -ItemType Directory -Force probe-out | Out-Null
$log = 'probe-out\pc-worker.log'
for ($i = 1; $i -le 5; $i++) {
  "$(Get-Date -Format s) start (attempt $i)" | Out-File -Append -Encoding utf8 $log
  git pull --rebase -q 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs enrich --worker pc --part $Part --commit 2>&1 | Out-File -Append -Encoding utf8 $log
  $code = $LASTEXITCODE
  "$(Get-Date -Format s) node exited with $code" | Out-File -Append -Encoding utf8 $log
  if ($code -eq 0) { break }
  Start-Sleep 60
}
"$(Get-Date -Format s) pc worker done" | Out-File -Append -Encoding utf8 $log
