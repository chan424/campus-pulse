# Saves the Campus Pulse signing key and its password as GitHub secrets, using GitHub CLI.
# Run new-signing-key.ps1 first. Neither value is shown on screen or put on a command line.
param(
  [string]$Folder = (Join-Path $HOME 'campus-pulse-signing'),
  [string]$Repo = 'chan424/campus-pulse',
  [string]$Gh = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$file = Join-Path $Folder 'campuspulse-release.jks'
$saved = Join-Path $Folder 'password.dpapi'
if (-not (Test-Path -LiteralPath $file) -or -not (Test-Path -LiteralPath $saved)) { throw "No key found in $Folder. Run new-signing-key.ps1 first." }

if (-not $Gh) {
  $cmd = Get-Command gh.exe -ErrorAction SilentlyContinue
  $Gh = if ($cmd) { $cmd.Source } else { Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe' }
}
if (-not (Test-Path -LiteralPath $Gh)) { throw 'GitHub CLI was not found. Install it from https://cli.github.com, then run this again.' }

# Windows PowerShell treats anything a program writes to its error output as a failure,
# so check exit codes instead.
$ErrorActionPreference = 'Continue'
$OutputEncoding = [Text.Encoding]::ASCII
$owner = $Repo.Split('/')[0]

& $Gh auth status --hostname github.com *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nSign in to GitHub as $owner. A one-time code appears below."
  Write-Host "Open https://github.com/login/device in your browser, type the code and approve.`n"
  $env:GH_PROMPT_DISABLED = '1'
  & $Gh auth login --hostname github.com --git-protocol https --web
  $code = $LASTEXITCODE
  Remove-Item Env:GH_PROMPT_DISABLED -ErrorAction SilentlyContinue
  if ($code -ne 0) { Write-Host "`nThe sign-in did not finish. Nothing was saved. Run this again to retry."; exit 1 }
}
$who = & $Gh api user --jq .login
if ($who -ne $owner) { Write-Host "`nYou are signed in as '$who', but this needs $owner. Run  gh auth logout  and then this again."; exit 1 }

$password = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($saved), $null, 'CurrentUser'))
$values = [ordered]@{ CP_KEYSTORE_BASE64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($file)); CP_STORE_PASS = $password }
foreach ($name in $values.Keys) {
  $values[$name] | & $Gh secret set $name --repo $Repo
  if ($LASTEXITCODE -ne 0) { Write-Host "`nGitHub did not accept $name. Run this again to retry."; exit 1 }
}

$listed = @(& $Gh secret list --repo $Repo --json name --jq '.[].name')
$missing = @($values.Keys | Where-Object { $listed -notcontains $_ })
if ($missing.Count) { Write-Host "`nGitHub does not list: $($missing -join ', '). Run this again to retry."; exit 1 }
Write-Host "`nDone. GitHub now has both secrets: $($values.Keys -join ' and ')."
Write-Host "Back up $file somewhere offline."
