<#
.SYNOPSIS
  Checks Windows prerequisites for building OurTube with Tauri 2 (Rust + MSVC Build Tools)
  and builds the Windows installer / .exe once prerequisites are available.
#>

$ErrorActionPreference = 'Stop'

Write-Host "=== OurTube Windows Tauri 2 Build Helper ===" -ForegroundColor Cyan

# Refresh PATH with default Cargo bin directory if present
$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path $cargoBin) -and ($env:PATH -notlike "*$cargoBin*")) {
    $env:PATH = "$cargoBin;$env:PATH"
}

$hasRust = (Get-Command rustc -ErrorAction SilentlyContinue) -and (Get-Command cargo -ErrorAction SilentlyContinue)
$vsWhere = "C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe"
$hasMsvc = $false
if (Test-Path $vsWhere) {
    $vsPath = & $vsWhere -latest -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($vsPath) { $hasMsvc = $true }
}

if (-not $hasMsvc) {
    Write-Host "[!] Visual Studio C++ Build Tools (Desktop development with C++) not detected." -ForegroundColor Yellow
    Write-Host "    1) Download: https://visualstudio.microsoft.com/visual-cpp-build-tools/" -ForegroundColor White
    Write-Host "    2) Install workload: 'Desktop development with C++'" -ForegroundColor White
}

if (-not $hasRust) {
    Write-Host "[!] Rust (rustc / cargo) not detected." -ForegroundColor Yellow
    Write-Host "    Download & run: https://win.rustup.rs/x86_64" -ForegroundColor White
}

if (-not ($hasRust -and $hasMsvc)) {
    Write-Host ""
    Write-Host "Install the missing tools above, reopen PowerShell, and re-run:" -ForegroundColor Cyan
    Write-Host "  .\scripts\setup-windows-tauri.ps1" -ForegroundColor Green
    exit 1
}

Write-Host "[OK] Rust & MSVC C++ Build Tools detected!" -ForegroundColor Green
rustc --version
cargo --version

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing npm dependencies..." -ForegroundColor Cyan
    npm.cmd install
}

Write-Host "Building OurTube desktop app (.exe & .msi)..." -ForegroundColor Cyan
npm.cmd run tauri build
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "[SUCCESS] Build outputs are located under:" -ForegroundColor Green
Write-Host "  src-tauri\target\release\ourtube.exe"
Write-Host "  src-tauri\target\release\bundle\"
