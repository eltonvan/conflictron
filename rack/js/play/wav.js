export function wavBytes(ch,sr){
  const n=ch[0].length,nc=ch.length,buf=new ArrayBuffer(44+n*nc*4),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*nc*4,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,3,true);v.setUint16(22,nc,true);v.setUint32(24,sr,true);v.setUint32(28,sr*nc*4,true);v.setUint16(32,nc*4,true);v.setUint16(34,32,true);
  w(36,'data');v.setUint32(40,n*nc*4,true);let o=44;for(let i=0;i<n;i++)for(let c=0;c<nc;c++){v.setFloat32(o,ch[c][i],true);o+=4}return new Uint8Array(buf);
}

export function parseWav(u8){
  const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);if(String.fromCharCode(...u8.slice(0,4))!=='RIFF')throw new Error('not a WAV');
  let o=12,fmt=null,data=null;while(o+8<=u8.length){const id=String.fromCharCode(...u8.slice(o,o+4)),sz=v.getUint32(o+4,true);
    if(id==='fmt ')fmt={tag:v.getUint16(o+8,true),nc:v.getUint16(o+10,true),sr:v.getUint32(o+12,true),bits:v.getUint16(o+22,true)};else if(id==='data'){data=[o+8,sz]}o+=8+sz+(sz&1)}
  if(!fmt||!data)throw new Error('bad WAV');const bps=fmt.bits/8,n=Math.floor(data[1]/(bps*fmt.nc)),ch=[];for(let c=0;c<fmt.nc;c++)ch.push(new Float32Array(n));
  let p=data[0];for(let i=0;i<n;i++)for(let c=0;c<fmt.nc;c++){ch[c][i]=fmt.tag===3?v.getFloat32(p,true):v.getInt16(p,true)/32768;p+=bps}
  return {ch,sr:fmt.sr};
}
