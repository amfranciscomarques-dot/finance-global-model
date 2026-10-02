# Launches the finance-global-model app.
#   .\launch.ps1          -> dev server with hot reload (default)
#   .\launch.ps1 -Prod    -> production build + start
param(
    [switch]$Prod
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "npm not found. Install Node.js first: https://nodejs.org"
}

# First-run setup: dependencies
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
}

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing dependencies..." -ForegroundColor Cyan
    npm ci
    if ($LASTEXITCODE -ne 0) { Write-Error "npm ci failed." }
}

# Prisma client (lives in node_modules, so regenerate if missing)
if (-not (Test-Path "node_modules\.prisma\client")) {
    Write-Host "Generating Prisma client..." -ForegroundColor Cyan
    npm run db:generate
    if ($LASTEXITCODE -ne 0) { Write-Error "prisma generate failed." }
}

# Apply pending migrations on every launch, including existing databases.
Write-Host "Applying database migrations..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "db" | Out-Null
npm run db:deploy
if ($LASTEXITCODE -ne 0) { Write-Error "prisma migrate deploy failed." }

if ($Prod) {
    Write-Host "Building for production..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) { Write-Error "Build failed." }
    Write-Host "Starting production server at http://localhost:3000" -ForegroundColor Green
    npm run start
} else {
    Write-Host "Starting dev server at http://localhost:3000" -ForegroundColor Green
    npm run dev
}
