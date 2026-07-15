param(
  [string]$BaseUrl = "https://sovereign-lens-moksha-thunkybin.vercel.app",
  [string]$ExpectedAppUrl = "https://sovereign-lens-moksha-thunkybin.vercel.app",
  [switch]$SkipStatefulNegativeChecks
)

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")
$ExpectedAppUrl = $ExpectedAppUrl.TrimEnd("/")
$ExpectedCreator = "0x078C759c7ca71F9b402f6A8344a03100341fA188"
$ExpectedBuilder = "0x69009c27C2e3a5B2fc4236120243dD2B1412ca75"

function Assert-Equal([object]$Actual, [object]$Expected, [string]$Label) {
  if ($Actual -ne $Expected) {
    throw "$Label mismatch. Expected '$Expected', received '$Actual'."
  }
}

function Get-Response([string]$Path) {
  $lastError = $null
  for ($attempt = 1; $attempt -le 5; $attempt += 1) {
    try {
      return Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl$Path" -TimeoutSec 25 -Headers @{ "User-Agent" = "Sovereign-Lens-Release-Check/1.0" }
    } catch {
      $lastError = $_
      if ($attempt -lt 5) { Start-Sleep -Seconds (2 * $attempt) }
    }
  }
  throw $lastError
}

function Get-Json([string]$Path) {
  $response = Get-Response $Path
  Assert-Equal $response.StatusCode 200 "$Path HTTP status"
  return @{ Response = $response; Json = ($response.Content | ConvertFrom-Json) }
}

$landing = Get-Response "/"
Assert-Equal $landing.StatusCode 200 "landing HTTP status"
if ($landing.Headers["Content-Security-Policy"] -notmatch "frame-ancestors 'none'") {
  throw "Landing CSP does not deny framing."
}
if (-not $landing.Headers["Strict-Transport-Security"]) {
  throw "Landing HSTS header is missing."
}

$healthResult = Get-Json "/api/health"
Assert-Equal $healthResult.Json.status "ok" "health status"
Assert-Equal $healthResult.Json.mode "vana" "health mode"
Assert-Equal $healthResult.Json.configReady $true "health configReady"
if ($healthResult.Response.Headers["Cache-Control"] -notmatch "no-store") {
  throw "Health response is not marked no-store."
}

$manifestResult = Get-Json "/manifest.json?releaseVerify=$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
Assert-Equal $manifestResult.Json.vana.appUrl $ExpectedAppUrl "manifest appUrl"
Assert-Equal $manifestResult.Json.creator_proof_url "$ExpectedAppUrl/creator-proof.json" "manifest creator proof URL"
Assert-Equal $manifestResult.Json.ownership.creatorAddress $ExpectedCreator "manifest creator address"
Assert-Equal $manifestResult.Json.ownership.operationalBuilderAddress $ExpectedBuilder "manifest builder address"
Assert-Equal $manifestResult.Json.ownership.model "creator-delegation-with-dedicated-operational-signer" "manifest ownership model"
Assert-Equal $manifestResult.Json.ownership.onchainRegistration "pending" "manifest on-chain registration status"
if (-not $manifestResult.Json.vana.signature -or $manifestResult.Json.vana.signature -eq "fixture-mode-not-for-production") {
  throw "Manifest does not contain a real builder signature."
}

$proofResult = Get-Json "/creator-proof.json"
Assert-Equal $proofResult.Json.status "verified" "creator proof status"
Assert-Equal $proofResult.Json.creatorAddress $ExpectedCreator "creator address"
Assert-Equal $proofResult.Json.builderAddress $ExpectedBuilder "builder address"
Assert-Equal $proofResult.Json.appUrl $ExpectedAppUrl "creator proof appUrl"
Assert-Equal $proofResult.Json.vanaNetwork "moksha" "creator proof Vana network"
Assert-Equal $proofResult.Json.ownership.relationship "bilaterally-signed" "creator-builder relationship"
Assert-Equal $proofResult.Json.ownership.onchainRegistration "pending" "creator proof on-chain status"
Assert-Equal $proofResult.Json.ownership.onchainOwnerClaimed $false "creator proof on-chain owner claim"
if (-not $proofResult.Json.builderAcceptance.signature) { throw "Builder countersignature is missing." }

$node = Join-Path (Split-Path -Parent $PSScriptRoot) ".tools\node-v22.23.1-win-x64\node.exe"
if (-not (Test-Path -LiteralPath $node)) { throw "Verified Node 22 runtime is missing." }
& $node (Join-Path $PSScriptRoot "verify-creator-proof.mjs") "$BaseUrl/creator-proof.json"
if ($LASTEXITCODE -ne 0) { throw "Cryptographic creator/builder proof verification failed." }
& $node (Join-Path $PSScriptRoot "verify-vana-identity.mjs") $BaseUrl $ExpectedAppUrl "pending-preview"
if ($LASTEXITCODE -ne 0) { throw "Manifest or official Vana identity verification failed." }

foreach ($path in @("/creator-proof", "/privacy", "/terms", "/support")) {
  $response = Get-Response $path
  Assert-Equal $response.StatusCode 200 "$path HTTP status"
}

if (-not $SkipStatefulNegativeChecks) {
  $curl = Get-Command curl.exe -ErrorAction Stop
  $unauthorized = & $curl.Source -sS -o NUL -w "%{http_code}" --max-time 25 -X POST `
    -H "Origin: $ExpectedAppUrl" -H "Content-Type: application/json" `
    --data '{"sessionId":"unauthorized-check","aiOptIn":false}' "$BaseUrl/api/vana/data"
  Assert-Equal $unauthorized "401" "anonymous paid-read status"

  $demo = & $curl.Source -sS -o NUL -w "%{http_code}" --max-time 25 -X POST `
    -H "Origin: $ExpectedAppUrl" -H "Content-Length: 0" "$BaseUrl/api/auth/demo"
  Assert-Equal $demo "403" "production demo status"
}

Write-Host "Preview verification passed: $BaseUrl" -ForegroundColor Green
