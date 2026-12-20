export const SRC=['none','density','darkness','latitude','attention','rate','casualties','lfo1','lfo2','bassLevel','bassPitch','bassOnset','hope','padX','padY'];

export const DEV=[];

export const PD={};

export const base={};

export const mod={};

export const eff={};

export function dev(id,title,color,params,note){DEV.push({id,title,color,params,note});
  params.forEach(p=>{const [k,name,min,max,def,o]=p; const key=id+'.'+k; PD[key]={key,dev:id,name,min,max,def,o:o||{}}; base[key]=def; mod[key]={src:'none',amt:0}; eff[key]=def;});}

export const E=k=>eff[k];

export const L=(o)=>Object.assign({log:true},o||{});

export const muted={};

export const ui={};
