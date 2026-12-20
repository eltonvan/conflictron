export const $=(s,r=document)=>r.querySelector(s);

export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;

export function hhmm(v){v=Math.round(v);return String(Math.floor(v/60)%24).padStart(2,'0')+':'+String(v%60).padStart(2,'0')}

export const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

export function hash(x){x=Math.imul(x^(x>>>15),2246822507);x=Math.imul(x^(x>>>13),3266489909);return((x^(x>>>16))>>>0)/4294967296}

export const dh=id=>$('#dev-'+id);
