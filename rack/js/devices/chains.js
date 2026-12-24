/* Gives every sound the same row of effects (see audio/chain.js). Runs after all devices have registered. */
import { FXP } from '../audio/chain-math.js';
import { extend } from '../core/registry.js';

export const VOICES = ['drone', 'pulse', 'shaker', 'strings', 'wood', 'weapons', 'bass', 'sev'];
VOICES.concat(['keys', 'pad', 'war']).forEach(id => extend(id, FXP));
