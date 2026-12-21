@echo off
title VR timer 1 ms - keep this window open while playing
reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v GlobalTimerResolutionRequests 2>nul | find "0x1" >nul
if errorlevel 1 echo WARNING: GlobalTimerResolutionRequests is not set to 1, see README-windows.md
powershell -NoProfile -Command "$t = Add-Type -Name T -PassThru -MemberDefinition '[DllImport(\"winmm.dll\")] public static extern uint timeBeginPeriod(uint p);'; if ($t::timeBeginPeriod(1) -eq 0) { 'Timer 1 ms: ON' } else { 'Timer 1 ms: FAILED' }; Read-Host 'Press Enter to stop'"
