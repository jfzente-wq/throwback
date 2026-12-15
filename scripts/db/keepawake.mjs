// Holds the PC awake (Sleepguard hold + Windows request) until this process is stopped. Used by orchestrate.ps1.
import { stayAwake } from '../probe/stayawake.mjs';
stayAwake(process.argv[2] || 'throwback DB orchestrator');
setInterval(() => {}, 1 << 30);
