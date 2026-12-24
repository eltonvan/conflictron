/* @auto-imports */
import { loop } from './loop.js';
import { buildIR, initAudio } from '../audio/engine.js';
import { schedule } from '../audio/events.js';
import { E, base, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { jumpTo } from '../data/feeds.js';
import { $ } from '../ui/dom.js';
import { applyPresetNoAudio, buildPresets } from '../ui/presets.js';
import { buildRack } from '../ui/rack-builder.js';
/* @end-auto-imports */
export async function boot(){
  buildRack();buildPresets();applyPresetNoAudio();
  ['data.start','data.len'].forEach(k=>ui[k].rng.addEventListener('change',()=>{if(state.DATA)jumpTo(base['data.start'])}));
  ui['fx.revSize'].rng.addEventListener('change',buildIR);
  try{const r=await fetch('data.json');const j=await r.json();const sorted=[...j.density].sort((a,b)=>a-b),p90=sorted[Math.floor(sorted.length*0.9)]||1;
    state.DATA={core:j.core,ticks:j.ticks,places:j.places,dens:j.density.map(x=>x/p90),tone:j.tone};
    $('#status').textContent=`${state.DATA.core.length} events + ${state.DATA.ticks.length} texture events loaded${j.date?' (data of '+j.date+')':''}. Press POWER ON.`;$('#status').style.color='var(--ok)';jumpTo(E('data.start'))}
  catch(e){$('#status').textContent='data failed to load';$('#status').style.color='var(--bad)'}
  requestAnimationFrame(loop);
}

$('#power').onclick=async()=>{if(!state.DATA)return;try{if(!state.ctx)initAudio();await state.ctx.resume();state.running=true;$('#power').textContent='POWER OFF';$('#power').classList.add('on');$('#play').disabled=false;
  $('#power').onclick=async()=>{if(state.ctx.state==='running'){await state.ctx.suspend();state.running=false;$('#power').textContent='POWER ON';$('#power').classList.remove('on')}else{await state.ctx.resume();state.running=true;state.nextT=state.ctx.currentTime+0.1;$('#power').textContent='POWER OFF';$('#power').classList.add('on')}};
  }catch(e){$('#status').textContent='audio could not start: '+e.message}};

$('#play').onclick=()=>{state.playing=!state.playing;$('#play').textContent=state.playing?'PAUSE':'PLAY'};

setInterval(()=>{if(state.running&&state.ctx&&state.ctx.state==='running')schedule()},25);
