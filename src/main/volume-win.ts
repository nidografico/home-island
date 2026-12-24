import { app } from 'electron'
import { type ChildProcess, spawn } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { createInterface } from 'readline'

// Vigila el volumen del sistema en Windows con un proceso de PowerShell que usa
// Core Audio (IAudioEndpointVolume). Imprime una línea JSON solo cuando cambia,
// igual que la versión de macOS, para mostrar el volumen en la isla (HUD).
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevel(float v, Guid ctx);
  int SetMasterVolumeLevelScalar(float v, Guid ctx);
  int GetMasterVolumeLevel(out float v);
  int GetMasterVolumeLevelScalar(out float v);
  int j(); int k(); int l(); int m();
  int SetMute(bool mute, Guid ctx);
  int GetMute(out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int f();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ep);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public class Audio {
  static IAudioEndpointVolume Vol() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev; e.GetDefaultAudioEndpoint(0, 1, out dev);
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object o; dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    return (IAudioEndpointVolume)o;
  }
  public static float Level() { float v; Vol().GetMasterVolumeLevelScalar(out v); return v; }
  public static bool Muted() { bool m; Vol().GetMute(out m); return m; }
}
"@
$lastV = -1; $lastM = $null; $first = $true
while ($true) {
  try {
    $v = [int][Math]::Round([Audio]::Level() * 100)
    $m = [Audio]::Muted()
    if ($v -ne $lastV -or $m -ne $lastM) {
      if (-not $first) { [Console]::Out.WriteLine((@{ v = $v; m = $m } | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
      $lastV = $v; $lastM = $m; $first = $false
    }
  } catch {}
  Start-Sleep -Milliseconds 300
}
`

export class WindowsVolumeWatcher {
  private proc: ChildProcess | null = null

  constructor(private onChange: (level: number, muted: boolean) => void) {}

  start(): void {
    if (this.proc || process.platform !== 'win32') return
    const file = join(app.getPath('userData'), 'volume-watch.ps1')
    writeFileSync(file, '\uFEFF' + SCRIPT, 'utf8')
    this.proc = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
      windowsHide: true
    })
    if (this.proc.stdout) {
      createInterface({ input: this.proc.stdout }).on('line', (line) => {
        try {
          const o = JSON.parse(line)
          this.onChange(Math.max(0, Math.min(100, o.v)) / 100, !!o.m)
        } catch {
          /* línea incompleta o ajena */
        }
      })
    }
    this.proc.on('exit', () => {
      this.proc = null
    })
  }

  stop(): void {
    this.proc?.kill()
    this.proc = null
  }
}
