param([string]$Ref,[string]$Out,[switch]$RecoverFocus,[switch]$OnlyV2)
$ErrorActionPreference='Stop'
New-Item -Type Directory -Path $Out -ErrorAction Stop | Out-Null
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class QGDesktop {
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint id);
 [DllImport("dwmapi.dll")] static extern int DwmGetCompositionTimingInfo(IntPtr h,IntPtr p);
 public static uint Foreground(){uint id;GetWindowThreadProcessId(GetForegroundWindow(),out id);return id;}
 public static long[] Clock(){
  var p=Marshal.AllocHGlobal(512);
  try {
   Marshal.WriteInt32(p,292);
   int hr=DwmGetCompositionTimingInfo(IntPtr.Zero,p);
   if(hr!=0)return new long[]{hr};
   return new long[]{0,Marshal.ReadInt32(p,4),Marshal.ReadInt32(p,8),Marshal.ReadInt64(p,12),Marshal.ReadInt64(p,28),Marshal.ReadInt64(p,36),System.Diagnostics.Stopwatch.Frequency};
  } finally {Marshal.FreeHGlobal(p);}
 }
}
"@
$extra=if($OnlyV2){"--only-v2"}elseif($RecoverFocus){"--recover-focus"}else{"--full"}
$trial=Start-Process -FilePath (Get-Command node).Source -WorkingDirectory $Ref -ArgumentList @("`"$PSScriptRoot\reference.mjs`"","`"$Out`"",$extra) -WindowStyle Hidden -PassThru -RedirectStandardOutput "$Out\run.log" -RedirectStandardError "$Out\errors.log"
while(!$trial.HasExited){
 $at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
 $fg=(Get-Process -Id ([QGDesktop]::Foreground()) -ErrorAction SilentlyContinue).ProcessName
 $timing=[QGDesktop]::Clock()
 $proc=Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object Name -notin '_Total','Idle'
 $gpu=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object UtilizationPercentage -gt 0
 $row=[ordered]@{at=$at;fg=$fg;dwm=$timing
 cpuPct=(($proc|Measure-Object PercentProcessorTime -Sum).Sum/[Environment]::ProcessorCount)
 top=@($proc|Sort-Object PercentProcessorTime -Descending|Select-Object -First 6 Name,PercentProcessorTime)
 chromeWS=($proc|Where-Object Name -like 'chrome*'|Measure-Object WorkingSet -Sum).Sum
 gpuEngines=@($gpu|Group-Object {$_.Name -replace '^pid_\d+_',''}|ForEach-Object {@{engine=$_.Name;pct=($_.Group|Measure-Object UtilizationPercentage -Sum).Sum}})
 end=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()}
 $row|ConvertTo-Json -Depth 5 -Compress|Add-Content "$Out\os.jsonl"
 Start-Sleep -Milliseconds 1100
}
Get-Content "$Out\run.log","$Out\errors.log"
exit $trial.ExitCode
