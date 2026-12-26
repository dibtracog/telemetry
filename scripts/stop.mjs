import { stopApp } from './shared.mjs';

console.log((await stopApp()) ? 'Telemetry is stopped.' : "Telemetry wasn't running.");
