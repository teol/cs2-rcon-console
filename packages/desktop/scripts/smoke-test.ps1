# Installs the app from the installer, starts it, and checks that its window logs in.
# Meant for CI: it leaves the app installed.
$ErrorActionPreference = "Stop"

$appName = "CS2 RCON Console"
$installer = Get-Item "$PSScriptRoot/../release/*-setup.exe"
$setup = Start-Process $installer -ArgumentList "/S" -PassThru -Wait
if ($setup.ExitCode -ne 0) { throw "The installer failed with exit code $($setup.ExitCode)" }

$entry = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" |
  Where-Object { $_.DisplayName -like "$appName*" }
if (-not $entry) { throw "The app is not listed among the installed programs" }
$uninstaller = [regex]::Match($entry.UninstallString, '"([^"]+)"').Groups[1].Value
$executable = Join-Path (Split-Path $uninstaller) "$appName.exe"
Write-Host "Installed $($entry.DisplayName) in $(Split-Path $executable)"

$output = New-TemporaryFile
$errors = New-TemporaryFile
$process = Start-Process $executable -PassThru -RedirectStandardOutput $output -RedirectStandardError $errors

function Wait-Until([scriptblock] $condition, [string] $failure) {
  $deadline = (Get-Date).AddSeconds(60)
  while (-not (& $condition)) {
    if ($process.HasExited -or (Get-Date) -gt $deadline) {
      Get-Content $output, $errors | Write-Host
      if ($process.HasExited) { throw "The app stopped with exit code $($process.ExitCode)" }
      throw $failure
    }
    Start-Sleep -Milliseconds 500
  }
}

$portFile = Join-Path $env:APPDATA "$appName/backend.json"
Wait-Until { Test-Path $portFile } "The app did not start in time"

# The window shows the page title once it has loaded the interface, which opens
# a WebSocket only after checking that it is logged in
Wait-Until { $process.Refresh(); $process.MainWindowTitle -eq "CS2 Web RCON Console" } "The interface did not load"
Wait-Until { Select-String -Path $output -SimpleMatch "[WS] New client connected" -Quiet } "The interface did not log in"

$url = "http://127.0.0.1:$((Get-Content $portFile | ConvertFrom-Json).ports[0])"
$page = Invoke-WebRequest "$url/" -UseBasicParsing
if ($page.Content -notmatch "<title>") { throw "Unexpected page: $($page.Content)" }
$session = Invoke-RestMethod "$url/auth/session"
if ($session.authenticated) { throw "The backend accepts requests without its token" }

# Closing the window has to stop everything
$process.Refresh()
if (-not $process.CloseMainWindow()) { throw "The app has no window" }
if (-not $process.WaitForExit(15000)) {
  $process.Refresh()
  Get-Content $output, $errors | Write-Host
  throw "The app did not stop, its window is now: $($process.MainWindowTitle)"
}
if ($process.ExitCode -ne 0) { throw "The app stopped with exit code $($process.ExitCode)" }
Write-Host "The app starts, logs in to its backend and stops"
