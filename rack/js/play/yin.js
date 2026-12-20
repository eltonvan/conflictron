/* YIN pitch detector (pure function: also used inside the worklet and by the tests)
   x: Float32Array window, sr: its sample rate, d: scratch Float32Array(>= tauMax+2)
   returns {f (Hz, 0 if unvoiced), clarity (0..1)} */
export function yinDetect(x,sr,fmin,fmax,thr,d){
  const tauMax=Math.min(Math.floor(sr/fmin),x.length>>1),tauMin=Math.max(2,Math.floor(sr/fmax)),W=x.length-tauMax;
  d[0]=1;
  for(let t=1;t<=tauMax;t++){let s=0;for(let j=0;j<W;j++){const v=x[j]-x[j+t];s+=v*v}d[t]=s}
  let run=0;for(let t=1;t<=tauMax;t++){run+=d[t];d[t]=run>0?d[t]*t/run:1}
  let tau=-1;
  for(let t=tauMin;t<tauMax;t++){if(d[t]<thr){while(t+1<tauMax&&d[t+1]<d[t])t++;tau=t;break}}
  if(tau<0){let m=1e9,mi=-1;for(let t=tauMin;t<tauMax;t++)if(d[t]<m){m=d[t];mi=t}if(mi<0||m>0.45)return {f:0,clarity:Math.max(0,1-m)};tau=mi}
  /* fine search: the squared difference at fractional lags (linear interpolation), +-1 sample in 0.05 steps */
  let tr=tau,bv=1e99;const Wf=W-2;
  for(let q=-1;q<=1.0001;q+=0.05){const tt=tau+q;if(tt<tauMin||tt>=tauMax)continue;const ti=Math.floor(tt),fr=tt-ti;let sum=0;
    for(let j=0;j<Wf;j++){const v=x[j]-(x[j+ti]*(1-fr)+x[j+ti+1]*fr);sum+=v*v}if(sum<bv){bv=sum;tr=tt}}
  return {f:sr/tr,clarity:Math.max(0,1-d[tau])};
}

/* decimation target ~12 kHz: bass fundamentals stay far below Nyquist, the work stays small */
export const trackerSpec=sr=>{const dec=Math.max(1,Math.round(sr/12000)),sd=sr/dec,tauMax=Math.floor(sd/30),W=Math.ceil(tauMax*1.3);return {dec,sd,tauMax,W,N:W+tauMax}};
