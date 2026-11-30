# Publishes IdeaVault to GitHub as a public repository and cuts the first release.
# Run from the repository root:  powershell -ExecutionPolicy Bypass -File .\scripts\publish.ps1
$ErrorActionPreference = "Stop"

$gh = Join-Path $env:LOCALAPPDATA "Programs\gh\bin\gh.exe"
if (-not (Test-Path $gh)) { $gh = "C:\Users\14041144\toolchain\ghcli\bin\gh.exe" }
if (-not (Test-Path $gh)) { $gh = (Get-Command gh.exe -ErrorAction SilentlyContinue).Source }
if (-not $gh) { throw "GitHub CLI not found. Install it with: winget install --id GitHub.cli --scope user" }

Write-Host "Using $gh" -ForegroundColor Cyan

# 1. Authenticate (opens the browser once)
& $gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Signing in to GitHub — complete the browser step, then return here." -ForegroundColor Yellow
  & $gh auth login --hostname github.com --git-protocol https --web
  if ($LASTEXITCODE -ne 0) { throw "GitHub sign-in did not complete." }
}

$owner = (& $gh api user --jq .login).Trim()
Write-Host "Signed in as $owner" -ForegroundColor Green

# 2. Create the repository (public) and push
$exists = $true
& $gh repo view "$owner/IdeaVault" --json name 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { $exists = $false }

if (-not $exists) {
  & $gh repo create IdeaVault --public --source=. --remote=origin --push `
    --description "Capture ideas. Build possibilities. A local-first idea vault for Windows with Persian, Arabic and English UI."
  if ($LASTEXITCODE -ne 0) { throw "Repository creation failed." }
} else {
  & $gh repo set-default "$owner/IdeaVault"
  if (-not (& git remote get-url origin 2>$null)) {
    & git remote add origin "https://github.com/$owner/IdeaVault.git"
  }
  & git push -u origin main
  if ($LASTEXITCODE -ne 0) { throw "Push failed." }
}

# 3. Publish the release with the installer and the demo videos
$notes = Get-Content ".\docs\RELEASE_NOTES_v1.0.0.md" -Raw
$assets = @(
  ".\installer\IdeaVault_1.0.0_x64-setup.exe",
  ".\installer\SHA256SUMS.txt"
) + (Get-ChildItem ".\docs\media\*.mp4" | ForEach-Object { $_.FullName }) `
  + (Get-ChildItem ".\docs\media\thumbs\*.png" | ForEach-Object { $_.FullName })

& $gh release view "v1.0.0" --repo "$owner/IdeaVault" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  & $gh release create "v1.0.0" @assets --repo "$owner/IdeaVault" `
    --title "IdeaVault 1.0.0" --notes $notes
} else {
  & $gh release upload "v1.0.0" @assets --repo "$owner/IdeaVault" --clobber
}

Write-Host ""
Write-Host "Repository: https://github.com/$owner/IdeaVault" -ForegroundColor Green
Write-Host "Release:    https://github.com/$owner/IdeaVault/releases/tag/v1.0.0" -ForegroundColor Green
