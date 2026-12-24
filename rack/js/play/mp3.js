/* MP3 of a mixdown. The encoder (LAME in JavaScript, LGPL-3.0, js/vendor/) is loaded on first use. */
const toInt16 = a => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; return o; };

export async function mp3Bytes(ch, sr, kbps = 192) {
  const { Mp3Encoder } = await import('../vendor/lamejs.js');
  const enc = new Mp3Encoder(2, sr, kbps), l = toInt16(ch[0]), r = toInt16(ch[1]), parts = [], N = 1152;
  for (let i = 0; i < l.length; i += N) {
    const b = enc.encodeBuffer(l.subarray(i, i + N), r.subarray(i, i + N));
    if (b.length) parts.push(new Uint8Array(b));
    if (i % (N * 200) === 0) await new Promise(res => setTimeout(res));      // let the page draw during a long take
  }
  const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: 'audio/mpeg' });
}
