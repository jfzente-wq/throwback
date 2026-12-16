# Unattended full run, so it does not depend on a Claude session: waits for the collect run, starts the GitHub
# lookups (enrich parts 1..N-1 of N, each its own runner and MusicBrainz limit; TIDAL pass for part 0) and the PC worker
# (part 0/N), waits for all of them, then builds
# and commits the database. Keeps the PC awake (Sleepguard hold) until it ends. Log: probe-out\orchestrate.log
#   powershell -ExecutionPolicy Bypass -File scripts\db\orchestrate.ps1 -CollectRuns <id>,<id> [-Parts 4] [-NoBuild]
param([string]$CollectRuns, [int]$Parts = 4, [switch]$NoBuild)
# -File passes "a,b,c" as one string (a [long[]] parameter made the script die at start on 15 Dec: no hold, PC slept)
$runIds = @($CollectRuns -split '[,\s]+' | Where-Object { $_ })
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
$keeper = Start-Process node -ArgumentList 'scripts/db/keepawake.mjs' -PassThru -WindowStyle Hidden
L "start (collect runs $($runIds -join ', '), $Parts parts)"
try {
  foreach ($id in $runIds) {
    do { Start-Sleep 60; $r = GH GET "actions/runs/$id" } while ($r.status -ne 'completed')
    L "collect $id : $($r.conclusion)"   # a failed batch only means its genres are missing; the rest goes on
  }
  git pull --rebase -q 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs status 2>&1 | Out-File -Append -Encoding utf8 $log
  $jobs = @(1..($Parts - 1) | ForEach-Object { @{ step = 'enrich'; part = "$_/$Parts" } }) + @(@{ step = 'tidal'; part = "0/$Parts" })
  foreach ($in in $jobs) {
    GH POST 'actions/workflows/db.yml/dispatches' (@{ ref = 'main'; inputs = @{ step = $in.step; part = $in.part; hours = '5'; chain = 'yes' } } | ConvertTo-Json -Compress) | Out-Null
    L "dispatched $($in.step) $($in.part)"; Start-Sleep 20
  }
  & powershell -ExecutionPolicy Bypass -File scripts\db\pc-worker.ps1 -Part "0/$Parts"
  L 'PC worker finished; waiting for GitHub lookups'
  do {
    Start-Sleep 300
    $runs = (GH GET 'actions/workflows/db.yml/runs?per_page=20').workflow_runs | Where-Object { $_.status -ne 'completed' }
  } while (@($runs).Count -gt 0)
  git pull --rebase -q 2>&1 | Out-File -Append -Encoding utf8 $log
  node scripts/db/run.mjs status 2>&1 | Out-File -Append -Encoding utf8 $log
  if ($NoBuild) { L 'done: lookups finished, build left to the review'; return }
  # no Select-Object -First here: it stops the pipeline early and kills node before its commit (15 Dec)
  node scripts/db/run.mjs build --commit 2>&1 | Out-File -Append -Encoding utf8 $log
  L 'done: database built and committed'
} finally { Stop-Process -Id $keeper.Id -Force -ErrorAction SilentlyContinue; L 'orchestrator exit' }
