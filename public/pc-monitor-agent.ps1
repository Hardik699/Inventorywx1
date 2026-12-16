param(
  [string]$ApiBase,
  [string]$PcId,
  [string]$Token,
  [string]$ApiBaseEncoded,
  [string]$TokenEncoded,
  [switch]$Install
)

$ErrorActionPreference = 'Stop'
if ($ApiBaseEncoded) { $ApiBase = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ApiBaseEncoded)) }
if ($TokenEncoded) { $Token = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($TokenEncoded)) }
if (-not $PcId -or $PcId -notmatch '^PC-(0[1-9]|1[0-9]|2[0-4])$') { throw 'Invalid PC ID.' }
$ApiBase = $ApiBase.TrimEnd('/')
$stateDir = Join-Path $env:LOCALAPPDATA 'PCMonitor'
$agentPath = Join-Path $stateDir 'agent.ps1'
$logPath = Join-Path $stateDir 'agent.log'

if ($Install) {
  if (-not $ApiBase -or -not $Token) { throw 'Missing PC Monitor server settings.' }
  $server = [uri]$ApiBase
  if (-not $server.IsAbsoluteUri -or ($server.Scheme -ne 'https' -and $server.Host -notin @('localhost', '127.0.0.1', '::1'))) {
    throw 'Use HTTPS for the PC Monitor server.'
  }
  New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
  if (Get-ScheduledTask -TaskName 'PC Monitor Agent' -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName 'PC Monitor Agent' -ErrorAction SilentlyContinue
  }
  Copy-Item -LiteralPath $PSCommandPath -Destination $agentPath -Force
  $encodedApi = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($ApiBase))
  $encodedToken = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Token))
  $arguments = "-NoProfile -WindowStyle Hidden -NonInteractive -ExecutionPolicy Bypass -File `"$agentPath`" -ApiBaseEncoded $encodedApi -PcId $PcId -TokenEncoded $encodedToken"
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments
  $trigger = New-ScheduledTaskTrigger -AtLogOn
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
  $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName 'PC Monitor Agent' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Sends PC status summaries to the configured PC Monitor server.' -Force | Out-Null
  Start-ScheduledTask -TaskName 'PC Monitor Agent'
  Write-Output "Installed PC Monitor agent for $PcId."
  exit 0
}

if (-not $ApiBase -or -not $Token) { throw 'Missing PC Monitor server settings.' }

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Diagnostics;
public static class PCMonitorNative {
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  public static int GetIdleSeconds() { LASTINPUTINFO info = new LASTINPUTINFO(); info.cbSize = (uint)Marshal.SizeOf(info); GetLastInputInfo(ref info); return (int)((uint)Environment.TickCount - info.dwTime) / 1000; }
  public static string GetForegroundProcess() { uint id; GetWindowThreadProcessId(GetForegroundWindow(), out id); try { return Process.GetProcessById((int)id).ProcessName; } catch { return ""; } }
}
'@

function Get-Bytes([string]$direction) {
  $sum = (Get-NetAdapterStatistics -ErrorAction SilentlyContinue | Measure-Object -Property "${direction}Bytes" -Sum).Sum
  if ($null -eq $sum) { return 0.0 }
  return [math]::Round($sum / 1MB, 2)
}

$previousTick = Get-Date
$activeSec = 0
$idleSec = 0
$appsToday = @{}
$lastSent = Get-Bytes 'Sent'
$lastReceived = Get-Bytes 'Received'
$dayKey = (Get-Date).ToString('yyyy-MM-dd')
$dailySent = 0.0
$dailyReceived = 0.0

while ($true) {
  try {
    $now = Get-Date
    $elapsed = [math]::Max(0, [int]($now - $previousTick).TotalSeconds)
    $previousTick = $now
    if ($dayKey -ne $now.ToString('yyyy-MM-dd')) {
      $dayKey = $now.ToString('yyyy-MM-dd')
      $activeSec = 0; $idleSec = 0; $appsToday = @{}
      $dailySent = 0.0; $dailyReceived = 0.0
    }

    $foreground = [PCMonitorNative]::GetForegroundProcess()
    $idle = [PCMonitorNative]::GetIdleSeconds()
    $activeInterval = [math]::Max(0, $elapsed - [math]::Min($elapsed, $idle))
    $activeSec += $activeInterval
    $idleSec += $elapsed - $activeInterval
    if ($foreground -and $activeInterval -gt 0) {
      if (-not $appsToday.ContainsKey($foreground)) { $appsToday[$foreground] = 0 }
      $appsToday[$foreground] += $activeInterval
    }

    $sent = Get-Bytes 'Sent'
    $received = Get-Bytes 'Received'
    if ($sent -ge $lastSent) { $dailySent += $sent - $lastSent }
    if ($received -ge $lastReceived) { $dailyReceived += $received - $lastReceived }
    $lastSent = $sent; $lastReceived = $received

    $cpu = (Get-Counter '\Processor(_Total)\% Processor Time' -ErrorAction SilentlyContinue).CounterSamples.CookedValue
    $os = Get-CimInstance Win32_OperatingSystem
    $computer = Get-CimInstance Win32_ComputerSystem
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
    $memoryTotal = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
    $memoryFree = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
    $ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '169.254*' -and $_.IPAddress -ne '127.0.0.1' } | Select-Object -First 1 -ExpandProperty IPAddress)
    $payload = @{
      pcId = $PcId; hostname = $env:COMPUTERNAME; ip = [string]$ip; user = [string]$computer.UserName; os = [string]$os.Caption
      cpu = [math]::Round([math]::Max(0, [math]::Min(100, $cpu)), 1)
      ramUsed = [math]::Round($memoryTotal - $memoryFree, 2); ramTotal = $memoryTotal
      diskFree = [math]::Round($disk.FreeSpace / 1GB, 2); diskTotal = [math]::Round($disk.Size / 1GB, 2)
      uptimeH = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 2)
      appsToday = $appsToday; netSentMB = [math]::Round($dailySent, 2); netRecvMB = [math]::Round($dailyReceived, 2)
      activeSec = $activeSec; idleSec = $idleSec; date = $now.ToString('yyyy-MM-dd')
    }
    Invoke-RestMethod -Method Post -Uri "$ApiBase/api/pc-monitor/heartbeat" -Headers @{ 'x-token' = $Token } -ContentType 'application/json' -Body ($payload | ConvertTo-Json -Depth 4) -TimeoutSec 20 | Out-Null
  } catch {
    Add-Content -LiteralPath $logPath -Value "$(Get-Date -Format o) $($_.Exception.Message)"
  }
  Start-Sleep -Seconds 300
}
