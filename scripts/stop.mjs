// Stops the app, however it was started.
import { stopApp } from './shared.mjs';

console.log(stopApp() ? 'Telemetry is stopped. Everything is saved.' : "Telemetry wasn't running.");
