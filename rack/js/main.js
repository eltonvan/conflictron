/* Entry point. Import order matters: devices register themselves in rack order (DEV order = DOM order),
   then the rack is built (start.js), then the Play modules attach to it. */
import './devices/index.js';
import './start.js';
import './legacy/play.js';
import './app/debug.js';
