/* Native custom elements for the rack faceplate. They use the light DOM (no shadow root), so the page's CSS,
   the hidden <input type=range data-k> of every knob and the `ui[key]` registry keep working unchanged.
   <rack-device>  one device section (id dev-<id>), built by buildRack()
   <rack-knob>    a rotary control, <rack-fader> a level fader with meter; .key is the parameter key, .ui its handles */
import { ui } from '../core/registry.js';

export class RackControl extends HTMLElement {
  get key() { return this.dataset.key || ''; }
  set key(k) { this.dataset.key = k; }
  get ui() { return ui[this.key]; }
  /** the hidden range input that is the single source of truth for this control (0..1000) */
  get input() { return this.querySelector('input[data-k]'); }
}
export class RackKnob extends RackControl {}
export class RackFader extends RackControl {}
export class RackDevice extends HTMLElement {
  get deviceId() { return this.id.replace(/^dev-/, ''); }
}

export function defineRackElements() {
  for (const [name, cls] of [['rack-device', RackDevice], ['rack-knob', RackKnob], ['rack-fader', RackFader]])
    if (!customElements.get(name)) customElements.define(name, cls);
}
defineRackElements();
