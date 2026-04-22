# Build and package the app for Windows distribution.
# Run from the repo root: .\scripts\package-windows.ps1
#
# Prerequisites:
#   - Node.js 22+ (https://nodejs.org)
#   - Rust + Cargo (https://rustup.rs)
#   - pnpm: npm install -g pnpm
#   - Tauri CLI deps: pnpm install (already done)
#
# For real icons (replace placeholder):
#   pnpm --filter @lol-coach/desktop tauri icon <source-512x512.png>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ROOT = Split-Path $PSScriptRoot -Parent
Set-Location $ROOT

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

Step "Installing dependencies"
pnpm install --frozen-lockfile
if (-not $?) { throw "pnpm install failed" }

Step "Generating placeholder icons (skip if you have real icons)"
if (-not (Test-Path "apps/desktop/src-tauri/icons/32x32.png")) {
    node scripts/generate-icons.mjs
}

Step "Building workspace packages"
pnpm --filter @lol-coach/config build 2>$null
pnpm --filter @lol-coach/domain build
pnpm --filter @lol-coach/analyzer build
pnpm --filter @lol-coach/llm build
pnpm --filter @lol-coach/riot-client build

Step "Bundling service into single JS file"
pnpm --filter @lol-coach/service bundle
if (-not $?) { throw "Service bundle failed" }

Step "Building frontend"
pnpm --filter @lol-coach/desktop build
if (-not $?) { throw "Frontend build failed" }

Step "Packaging with Tauri"
pnpm --filter @lol-coach/desktop tauri build
if (-not $?) { throw "Tauri build failed" }

$installer = Get-ChildItem "apps/desktop/src-tauri/target/release/bundle" -Recurse -Filter "*.msi","*.exe" |
             Where-Object { $_.Name -notlike "*debug*" } |
             Select-Object -First 1

if ($installer) {
    Step "Done! Installer: $($installer.FullName)"
} else {
    Step "Done! Check apps/desktop/src-tauri/target/release/bundle/"
}
