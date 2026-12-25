# Makes the private key that signs the Campus Pulse Android app, then helps you store it as
# two GitHub secrets. Run it on your own computer. The password is never shown on screen.
# If it stops halfway, run it again: it carries on with the same key.
param([string]$Folder = (Join-Path $HOME 'campus-pulse-signing'))
$ErrorActionPreference = 'Stop'
$file = Join-Path $Folder 'campuspulse-release.jks'
$secrets = 'https://github.com/chan424/campus-pulse/settings/secrets/actions'

# The password, encrypted so that only your Windows account on this computer can read it
$saved = Join-Path $Folder 'password.dpapi'
Add-Type -AssemblyName System.Security
$resume = Test-Path -LiteralPath $file
if ($resume -and -not (Test-Path -LiteralPath $saved)) {
  throw "A key already exists at $file, but its password is not saved here. If you have published with it, keep it: without it you cannot update the app. If you never saved its password and never published, move that file away and run this again."
}

# keytool comes with Java and with Android Studio
$places = @()
$cmd = Get-Command keytool.exe -ErrorAction SilentlyContinue
if ($cmd) { $places += $cmd.Source }
if ($env:JAVA_HOME) { $places += Join-Path $env:JAVA_HOME 'bin\keytool.exe' }
$places += Join-Path $env:ProgramFiles 'Android\Android Studio\jbr\bin\keytool.exe'
foreach ($dir in 'Java', 'Eclipse Adoptium', 'Microsoft') {
  $root = Join-Path $env:ProgramFiles $dir
  if (Test-Path $root) { $places += Get-ChildItem $root -Directory | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'bin\keytool.exe' } }
}
$keytool = $places | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $keytool) { throw 'Java was not found. Install Java 17 from https://adoptium.net, then run this again.' }

if ($resume) {
  $password = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($saved), $null, 'CurrentUser'))
} else {
  $bytes = New-Object byte[] 24
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  $random.GetBytes($bytes); $random.Dispose()
  $password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

New-Item -ItemType Directory -Force -Path $Folder | Out-Null
$env:CP_NEW_PASS = $password
try {
  if (-not $resume) {
    [IO.File]::WriteAllBytes($saved, [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($password), $null, 'CurrentUser'))
    & $keytool -genkeypair -keystore $file -storetype PKCS12 -alias campuspulse -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=Campus Pulse, O=RGUKT Ongole, C=IN' '-storepass:env' CP_NEW_PASS '-keypass:env' CP_NEW_PASS
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $file)) { throw 'keytool could not make the key.' }
  }
  $prints = & $keytool '-J-Duser.language=en' -list -v -keystore $file -alias campuspulse '-storepass:env' CP_NEW_PASS | Select-String '^\s*SHA(1|256):'
  if (@($prints).Count -lt 2) { throw "The key was made, but its fingerprints could not be read. Delete $file and run this again." }
} finally { Remove-Item Env:CP_NEW_PASS -ErrorAction SilentlyContinue }

if ($resume) { Write-Host "`nCarrying on with the key you already made: $file" } else { Write-Host "`nKey made: $file" }
Write-Host "`nFingerprints for Firebase (these are not secret):"
$prints | ForEach-Object { Write-Host "  $($_.Line.Trim())" }
Write-Host "`nNow open this page and add two secrets:`n  $secrets"
Write-Host "`nThis window copies for you. Do not press Ctrl+C here: it stops the script."

try {
  Read-Host "`nPress Enter to copy the first value" | Out-Null
  Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes($file)))
  Write-Host 'Copied. New repository secret, name it  CP_KEYSTORE_BASE64  and paste.'
  Read-Host "`nSaved it? Press Enter to copy the password" | Out-Null
  Set-Clipboard -Value $password
  Write-Host 'Copied. New repository secret, name it  CP_STORE_PASS  and paste.'
  Write-Host 'Paste it into your password manager too.'
  Read-Host "`nSaved in both places? Press Enter to clear the clipboard" | Out-Null
} finally { Set-Clipboard -Value ' ' }
Write-Host "`nDone. Back up the file $file somewhere offline."
