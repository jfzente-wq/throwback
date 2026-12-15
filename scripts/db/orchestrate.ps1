# Unattended full run, so it does not depend on a Claude session: waits for the collect run, starts the GitHub
# lookups (enrich part 1/2, TIDAL pass for part 0/2) and the PC worker (part 0/2), waits for all of them, then builds
# and commits the database. Keeps the PC awake (Sleepguard hold) until it ends. Log: probe-out\orchestrate.log
#   powershell -ExecutionPolicy Bypass -File scripts\db\orchestrate.ps1 -CollectRun <run id>
param([long]$CollectRun)
Set-Location (Join-Path $PSScriptRoot '..\..')
$env:PATH = "$env:LOCALAPPDATA\Programs\PortableGit\cmd;$env:PATH"
New-Item -ItemType Directory -Force probe-out | Out-Null
$log = 'probe-out\orchestrate.log'
function L($m) { "$(Get-Date -Format s) $m" | Out-File -Append -Encoding utf8 $log }
function Tok { $f = [IO.Path]::GetTempFileName(); [IO.File]::WriteAllText($f, "protocol=https`nhost=github.com`n`n", (New-Object Text.UTF8Encoding $false)); $c = cmd /c "git credential fill < `"$f`""; Remove-Item $f; ($c | Where-Object { $_ -like 'password=*' }) -replace '^password=', '' }
function GH($m, $p, $b) {
  $h = @{ Authorization = "Bearer $(Tok)"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'throwback-db' }
  $u = "https://api.github.com/repos/jfzente-wq/throwback/$p"
  for ($i = 0; $i -lt 5; $i++) { try { if ($b) { return Invoke-RestMethod -Method $m -Headers $h -Uri $u -Body $b -ContentType 'application/json' } else { return Invoke-RestMethod -Method $m -Headers $h -Uri $u } } catch { L "GitHub API error: $($_.Exception.Message)"; Start-Sleep 60 } }
}
$keeper = Start-Process node -ArgumentList '-e', "import('./scripts/probe/stayawake.mjs').then(m=>{m.stayAwake('throwback DB orchestrator');setInterval(()=>{},1e9)})" -PassThru -WindowStyle Hidden
L "start (collect run $CollectRun)"
try {
  do { Start-Sleep 120; $r = GH GET "actions/runs/$CollectRun" } while ($r.status -ne 'completed')
  L "collect: $($r.conclusion)"
  if ($r.conclusion -ne 'success') { L 'collect failed: stopping'; return }
  git pull --rebase -q 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs status 2>&1 | Out-File -Append -Encoding utf8 $log
  foreach ($in in @(@{ step = 'enrich'; part = '1/2' }, @{ step = 'tidal'; part = '0/2' })) {
    GH POST 'actions/workflows/db.yml/dispatches' (@{ ref = 'main'; inputs = @{ step = $in.step; part = $in.part; hours = '5'; chain = 'yes' } } | ConvertTo-Json -Compress) | Out-Null
    L "dispatched $($in.step) $($in.part)"; Start-Sleep 20
  }
  & powershell -ExecutionPolicy Bypass -File scripts\db\pc-worker.ps1 -Part '0/2'
  L 'PC worker finished; waiting for GitHub lookups'
  do {
    Start-Sleep 300
    $runs = (GH GET 'actions/workflows/db.yml/runs?per_page=20').workflow_runs | Where-Object { $_.status -ne 'completed' }
  } while (@($runs).Count -gt 0)
  git pull --rebase -q 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs status 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs build --commit 2>&1 | Select-Object -First 30 | Out-File -Append -Encoding utf8 $log
  L 'done: database built and committed'
} finally { Stop-Process -Id $keeper.Id -Force -ErrorAction SilentlyContinue; L 'orchestrator exit' }
