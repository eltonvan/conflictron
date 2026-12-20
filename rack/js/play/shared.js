/* @auto-imports */
import { $ } from '../core/util.js';
/* @end-auto-imports */
export const A={ready:false,wk:null,nch:0,stream:null,split:null,hwLabel:'',trackerMode:'none'};

export const ST={};

export const RP={on:false,idx:0,H:0,root:null,lvl:0,pitch:0,onset:0};

// control replay
export const testLog=[];

export const say=(m)=>{const e=$('#seqMsg');if(e)e.textContent=m};

export const stat=(m,warn)=>{const e=$('#pr-stat');if(e){e.textContent=m;e.className=warn?'pr-warn':'pr-stat'}};
