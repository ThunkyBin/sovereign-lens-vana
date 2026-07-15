param()

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$NodeRoot = Join-Path $RepoRoot ".tools\node-v22.23.1-win-x64"
$Node = Join-Path $NodeRoot "node.exe"
$Npm = Join-Path $NodeRoot "npm.cmd"
$Vercel = Join-Path $RepoRoot ".tools\vercel-cli\node_modules\.bin\vercel.cmd"
$ProjectFile = Join-Path $RepoRoot ".vercel\project.json"
$AliasHost = "sovereign-lens-moksha-thunkybin.vercel.app"
$CanonicalUrl = "https://$AliasHost"

Set-Location $RepoRoot

function Invoke-Vercel([string[]]$Arguments) {
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $output = & $Vercel @Arguments 2>&1
    $exitCode = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previousPreference
  }
  return @{ Output = @($output); ExitCode = $exitCode }
}

if (-not (Test-Path -LiteralPath $Node)) {
  throw "Verified Node v22.23.1 runtime is missing. Follow docs/githubless-release.md."
}
$nodeVersion = (& $Node --version).Trim()
if ($nodeVersion -ne "v22.23.1") { throw "Release requires Node v22.23.1; found $nodeVersion." }
$env:Path = "$NodeRoot;$env:Path"

if (-not (Test-Path -LiteralPath $Vercel)) {
  throw "Pinned Vercel CLI is missing. Follow docs/githubless-release.md."
}
$versionResult = Invoke-Vercel @("--version")
$vercelVersionOutput = $versionResult.Output -join "`n"
if ($versionResult.ExitCode -ne 0) { throw "Unable to run the pinned Vercel CLI." }
if ($vercelVersionOutput -notmatch '(?m)(?:^|\s)56\.2\.0(?:\s|$)') {
  throw "Release requires Vercel CLI 56.2.0."
}

if (-not (Test-Path -LiteralPath $ProjectFile)) { throw "Vercel project link is missing. Run vercel link first." }
$project = Get-Content -LiteralPath $ProjectFile -Raw | ConvertFrom-Json
if ($project.projectName -ne "sovereign-lens-vana" `
  -or $project.projectId -ne "prj_QvnDd0qaIWRPesPnQ9sAvg4wQsS4" `
  -or $project.orgId -ne "team_Mhks0sITKglfDfPzQluu4Fn9") {
  throw "Refusing release: .vercel/project.json does not match the Moksha project."
}

$dirty = & git status --porcelain --untracked-files=all
if ($LASTEXITCODE -ne 0) { throw "Unable to inspect the Git worktree." }
if ($dirty) { throw "Refusing release from a dirty worktree. Commit the intended local release first." }

$whoResult = Invoke-Vercel @("whoami", "--no-color")
$who = ($whoResult.Output | Where-Object { $_.ToString() -notmatch "^Vercel CLI" } | Select-Object -First 1).ToString().Trim()
if ($whoResult.ExitCode -ne 0 -or $who -ne "thunkybin") { throw "Vercel CLI must be signed in as thunkybin." }

Write-Host "Running local release gates with Node $nodeVersion..." -ForegroundColor Cyan
& $Npm run check
if ($LASTEXITCODE -ne 0) { throw "Static, unit, or build checks failed." }
& $Npm run test:e2e
if ($LASTEXITCODE -ne 0) { throw "Browser/a11y checks failed." }

$staticRoot = Join-Path $RepoRoot ".next\static"
$secretNames = "VANA_APP_PRIVATE_KEY|OPENAI_API_KEY|DATABASE_URL|SESSION_SECRET|USER_ID_PEPPER|CRON_SECRET"
$bundleHits = @(Get-ChildItem -LiteralPath $staticRoot -Recurse -File | Select-String -Pattern $secretNames)
if ($bundleHits.Count -gt 0) { throw "A server-only secret name was found in the client bundle." }

Write-Host "Capturing the current alias target for rollback..." -ForegroundColor Cyan
$oldResult = Invoke-Vercel @("inspect", $CanonicalUrl, "--no-color", "--timeout", "45s")
if ($oldResult.ExitCode -ne 0) { throw "Unable to inspect the current Moksha alias." }
$oldText = $oldResult.Output -join "`n"
$oldMatch = [regex]::Match($oldText, 'Fetched deployment "([^" ]+\.vercel\.app)"')
if (-not $oldMatch.Success) { $oldMatch = [regex]::Match($oldText, 'url\s+(https://[^\s]+\.vercel\.app)') }
if (-not $oldMatch.Success) { throw "Could not capture a rollback deployment before changing the alias." }
$PreviousDeployment = $oldMatch.Groups[1].Value
if (-not $PreviousDeployment.StartsWith("https://")) { $PreviousDeployment = "https://$PreviousDeployment" }

Write-Host "Deploying a new Vercel Preview (production is not allowed by this script)..." -ForegroundColor Cyan
$deployResult = Invoke-Vercel @("deploy", "--yes", "--target=preview", "--no-color")
if ($deployResult.ExitCode -ne 0) { throw ($deployResult.Output -join "`n") }
$deployText = $deployResult.Output -join "`n"
$urlMatches = [regex]::Matches($deployText, 'https://[a-zA-Z0-9.-]+\.vercel\.app')
if ($urlMatches.Count -eq 0) { throw "Vercel did not return a Preview deployment URL." }
$DeploymentUrl = $urlMatches[$urlMatches.Count - 1].Value.TrimEnd("/")

$newResult = Invoke-Vercel @("inspect", $DeploymentUrl, "--no-color", "--wait", "--timeout", "3m")
$newText = $newResult.Output -join "`n"
if ($newResult.ExitCode -ne 0 -or $newText -notmatch 'target\s+preview' -or $newText -notmatch 'status\s+.*Ready') {
  throw "The new deployment is not a Ready Preview target."
}

Write-Host "Verifying the generated Preview before moving the stable alias..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "verify-preview.ps1") -BaseUrl $DeploymentUrl -ExpectedAppUrl $CanonicalUrl -SkipStatefulNegativeChecks

Write-Host "Assigning the stable Moksha alias..." -ForegroundColor Cyan
$aliasResult = Invoke-Vercel @("alias", "set", $DeploymentUrl, $AliasHost, "--no-color")
if ($aliasResult.ExitCode -ne 0) { throw ($aliasResult.Output -join "`n") }

try {
  & (Join-Path $PSScriptRoot "verify-preview.ps1") -BaseUrl $CanonicalUrl -ExpectedAppUrl $CanonicalUrl
} catch {
  Write-Warning "Post-alias verification failed. Restoring $PreviousDeployment."
  $rollback = Invoke-Vercel @("alias", "set", $PreviousDeployment, $AliasHost, "--no-color")
  $rollback.Output | Out-Host
  if ($rollback.ExitCode -ne 0) { Write-Error "Automatic rollback failed; restore $PreviousDeployment manually." }
  throw
}

Write-Host "Moksha Preview released safely." -ForegroundColor Green
Write-Host "Deployment: $DeploymentUrl"
Write-Host "Stable URL: $CanonicalUrl"
Write-Host "Rollback target retained: $PreviousDeployment"
