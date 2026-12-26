// Puts a Telemetry shortcut on the desktop. Run it again if the project folder moves.
import { join } from 'node:path';
import { powershell, root } from './shared.mjs';

const made = powershell(
  `$file = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Telemetry.lnk'
   $s = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
   $s.TargetPath = $env:APP_NODE
   $s.Arguments = '"' + $env:APP_OPEN + '"'
   $s.WorkingDirectory = $env:APP_ROOT
   $s.IconLocation = $env:APP_ICON
   $s.Description = 'Predictions about you, to beat'
   $s.WindowStyle = 7
   $s.Save()
   $file`,
  { APP_NODE: process.execPath, APP_OPEN: join(root, 'scripts', 'open.mjs'), APP_ROOT: root, APP_ICON: join(root, 'scripts', 'telemetry.ico') },
);
console.log(`Shortcut made: ${made}`);
