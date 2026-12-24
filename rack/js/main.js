/* Entry point. Import order matters: devices register themselves in rack order (DEV order = DOM order),
   then the rack is built (start.js), then the Play modules attach to it. */
import './devices/index.js';
import './start.js';
import { initHope } from './play/hope.js';
import { initTakes } from './play/takes.js';
import { initTimeline } from './play/timeline.js';
import { initUi } from './play/ui.js';
import { initPads } from './play/pads.js';
import { initApi } from './play/api.js';
import { initSynthUi } from './play/synth-ui.js';
import { initWar } from './play/war-ui.js';
import { initBleed } from './play/bleed.js';
import './app/debug.js';

/* The Play modules attach to the finished rack in this order. */
initHope(); initTakes(); initTimeline(); initUi(); initPads(); initSynthUi(); initWar(); initBleed(); initApi();
