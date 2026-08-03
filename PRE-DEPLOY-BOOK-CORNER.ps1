param(
    [string]$EnvironmentFile = ".env.local"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath "package.json")) {
    throw "Run this script from the Book Corner project folder beside package.json."
}

Write-Host "`nBOOK CORNER - PRE-DEPLOYMENT CHECK" -ForegroundColor Cyan

$requiredVariables = @(
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_STORE_DOMAIN",
    "NEXT_PUBLIC_CONTACT_EMAIL",
    "SUPABASE_SERVICE_ROLE_KEY"
)

if (-not (Test-Path -LiteralPath $EnvironmentFile)) {
    throw "$EnvironmentFile was not found. No values were displayed or changed."
}

$envLines = Get-Content -LiteralPath $EnvironmentFile
$missing = @()

foreach ($name in $requiredVariables) {
    $pattern = "^$([regex]::Escape($name))=(.+)$"
    $match = $envLines |
        Where-Object { $_ -match $pattern } |
        Select-Object -First 1

    if (-not $match -or $match -match "=$") {
        $missing += $name
    }
}

if ($missing.Count -gt 0) {
    Write-Host "Missing required environment variables:" -ForegroundColor Red
    $missing |
        ForEach-Object {
            Write-Host " - $_" -ForegroundColor Red
        }

    throw "Environment validation failed."
}

Write-Host "Required local environment variables: PASS" -ForegroundColor Green

# A normal git ls-files command returns exit code 0 even when no files match.
# Therefore, check the actual returned file list rather than LASTEXITCODE.
$trackedEnv = @(
    git ls-files -- $EnvironmentFile 2>$null |
        Where-Object {
            -not [string]::IsNullOrWhiteSpace($_)
        }
)

if ($trackedEnv.Count -gt 0) {
    Write-Host "$EnvironmentFile is tracked at:" -ForegroundColor Red
    $trackedEnv |
        ForEach-Object {
            Write-Host " - $_" -ForegroundColor Red
        }

    throw "$EnvironmentFile is tracked by Git. Remove it from Git before deployment."
}

git check-ignore -q -- $EnvironmentFile

if ($LASTEXITCODE -ne 0) {
    throw "$EnvironmentFile is not protected by .gitignore."
}

Write-Host "Private environment file is ignored and untracked: PASS" -ForegroundColor Green

$secretMatches = @(
    git grep -n -I -E `
        'sb_secret_[A-Za-z0-9_-]{10,}|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{10,}' `
        -- . 2>$null
)

$secretScanExitCode = $LASTEXITCODE

if ($secretScanExitCode -eq 0 -and $secretMatches.Count -gt 0) {
    Write-Host "Possible committed secret values were detected:" -ForegroundColor Red
    $secretMatches
    throw "Secret scan failed."
}

if ($secretScanExitCode -notin @(0, 1)) {
    throw "Git secret scan could not be completed."
}

Write-Host "Tracked-file secret scan: PASS" -ForegroundColor Green

Write-Host "`nRunning TypeScript check..." -ForegroundColor Cyan
npx tsc --noEmit

if ($LASTEXITCODE -ne 0) {
    throw "TypeScript check failed."
}

Write-Host "`nRunning lint check..." -ForegroundColor Cyan
npm run lint

if ($LASTEXITCODE -ne 0) {
    throw "Lint check failed."
}

Write-Host "`nRunning production build..." -ForegroundColor Cyan
npm run build

if ($LASTEXITCODE -ne 0) {
    throw "Production build failed."
}

Write-Host "`nPre-deployment checks passed." -ForegroundColor Green
Write-Host "The next step is to configure the same variables in Vercel and deploy a Preview build." -ForegroundColor Yellow
