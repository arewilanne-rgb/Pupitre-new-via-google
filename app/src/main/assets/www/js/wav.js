export function measure(b){let peak=0,sum=0,bad=0;for(let c=0;c<b.numberOfChannels;c++)for(const x of b.getChannelData(c)){if(!Number.isFinite(x)){bad++;continue;}peak=Math.max(peak,Math.abs(x));sum+=x*x;}return{peak,rms:Math.sqrt(sum/(b.length*b.numberOfChannels)),nonFinite:bad,sampleRate:b.sampleRate,frames:b.length};}
export function encodeWav(b,{normalize=false,bitDepth=24,float=false,dither=undefined,noiseShaping=false,attribution=b.pupitreAttribution||''}={}){
 if(float)bitDepth=32;if(![16,24,32].includes(bitDepth)||bitDepth===32&&!float)throw Error('PCM16, PCM24 ou Float32 requis');const useDither=dither===undefined?bitDepth===16&&!float:!!dither;const useShape=!float&&bitDepth===16&&useDither&&!!noiseShaping;const m=measure(b);if(m.nonFinite)throw Error('Valeurs audio non finies');const gain=normalize&&m.peak?Math.min(4,.89125/m.peak):1;if(!float&&m.peak*gain>=1)throw Error('Crête ≥ 0 dBFS : réduire le mixage ou choisir Float32');const text=attribution?new TextEncoder().encode(String(attribution).slice(0,65535)+'\0'):null,extra=text?20+text.length+(text.length&1):0;const ch=b.numberOfChannels,n=b.length,size=bitDepth/8,h=float?56:44,v=new DataView(new ArrayBuffer(h+n*ch*size+extra));const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};w(0,'RIFF');v.setUint32(4,v.byteLength-8,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,float?3:1,true);v.setUint16(22,ch,true);v.setUint32(24,b.sampleRate,true);v.setUint32(28,b.sampleRate*ch*size,true);v.setUint16(32,ch*size,true);v.setUint16(34,bitDepth,true);if(float){w(36,'fact');v.setUint32(40,4,true);v.setUint32(44,n,true);}w(h-8,'data');v.setUint32(h-4,n*ch*size,true);const data=Array.from({length:ch},(_,c)=>b.getChannelData(c)),err=useShape?new Float64Array(ch):null;let o=h;
 for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const x=data[c][i]*gain;if(float)v.setFloat32(o,x,true);else{const scale=2**(bitDepth-1),target=useShape?x*scale-0.5*err[c]:x*scale,q=Math.max(-scale,Math.min(scale-1,Math.round(target+(useDither?Math.random()-Math.random():0))));if(useShape)err[c]=q-target;if(size===2)v.setInt16(o,q,true);else{v.setUint8(o,q&255);v.setUint8(o+1,(q>>8)&255);v.setUint8(o+2,(q>>16)&255);}}o+=size;}if(text){const at=h+n*ch*size;w(at,'LIST');v.setUint32(at+4,12+text.length+(text.length&1),true);w(at+8,'INFO');w(at+12,'ICMT');v.setUint32(at+16,text.length,true);new Uint8Array(v.buffer,at+20,text.length).set(text);}return new Uint8Array(v.buffer);
}
// 3.29.40 : même fichier qu'encodeWav, écrit par tranches de 65 536 trames dans un Blob : un long export n'a plus besoin
// d'un seul tableau de la taille du fichier (puis d'une seconde copie dans le Blob). Octets identiques (sans dither).
export function encodeWavBlob(b,{normalize=false,bitDepth=24,float=false,dither=undefined,noiseShaping=false,attribution=b.pupitreAttribution||''}={}){
 if(float)bitDepth=32;if(![16,24,32].includes(bitDepth)||bitDepth===32&&!float)throw Error('PCM16, PCM24 ou Float32 requis');const useDither=dither===undefined?bitDepth===16&&!float:!!dither;const useShape=!float&&bitDepth===16&&useDither&&!!noiseShaping;const m=measure(b);if(m.nonFinite)throw Error('Valeurs audio non finies');const gain=normalize&&m.peak?Math.min(4,.89125/m.peak):1;if(!float&&m.peak*gain>=1)throw Error('Crête ≥ 0 dBFS : réduire le mixage ou choisir Float32');
 const text=attribution?new TextEncoder().encode(String(attribution).slice(0,65535)+'\0'):null,extra=text?20+text.length+(text.length&1):0,ch=b.numberOfChannels,n=b.length,size=bitDepth/8,h=float?56:44,total=h+n*ch*size+extra;
 const head=new DataView(new ArrayBuffer(h)),w=(v,o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
 w(head,0,'RIFF');head.setUint32(4,total-8,true);w(head,8,'WAVE');w(head,12,'fmt ');head.setUint32(16,16,true);head.setUint16(20,float?3:1,true);head.setUint16(22,ch,true);head.setUint32(24,b.sampleRate,true);head.setUint32(28,b.sampleRate*ch*size,true);head.setUint16(32,ch*size,true);head.setUint16(34,bitDepth,true);if(float){w(head,36,'fact');head.setUint32(40,4,true);head.setUint32(44,n,true);}w(head,h-8,'data');head.setUint32(h-4,n*ch*size,true);
 const parts=[new Uint8Array(head.buffer)],data=Array.from({length:ch},(_,c)=>b.getChannelData(c)),scale=2**(bitDepth-1),err=useShape?new Float64Array(ch):null;
 for(let s=0;s<n;s+=65536){const e=Math.min(n,s+65536),v=new DataView(new ArrayBuffer((e-s)*ch*size));let o=0;
  for(let i=s;i<e;i++)for(let c=0;c<ch;c++){const x=data[c][i]*gain;if(float)v.setFloat32(o,x,true);else{const target=useShape?x*scale-0.5*err[c]:x*scale,q=Math.max(-scale,Math.min(scale-1,Math.round(target+(useDither?Math.random()-Math.random():0))));if(useShape)err[c]=q-target;if(size===2)v.setInt16(o,q,true);else{v.setUint8(o,q&255);v.setUint8(o+1,(q>>8)&255);v.setUint8(o+2,(q>>16)&255);}}o+=size;}
  parts.push(new Uint8Array(v.buffer));}
 if(text){const t=new DataView(new ArrayBuffer(extra));w(t,0,'LIST');t.setUint32(4,12+text.length+(text.length&1),true);w(t,8,'INFO');w(t,12,'ICMT');t.setUint32(16,text.length,true);new Uint8Array(t.buffer,20,text.length).set(text);parts.push(new Uint8Array(t.buffer));}
 const blob=new Blob(parts,{type:'audio/wav'});blob.wavBytes=total;return blob;
}

export function encodeWav24TPDF(b, opts = {}) {
  return encodeWav(b, { ...opts, bitDepth: 24, dither: true });
}

export async function exportStems(song, renderTrack, opts = {}) {
  const stems = [];
  const masterBuf = await renderTrack(null, song);
  stems.push({ name: '00-Master.wav', bytes: encodeWav24TPDF(masterBuf, opts) });
  const tracks = (song?.tracks || []).filter(t => !t.mute);
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    const idx = i + 1;
    const buf = await renderTrack(t, song);
    const raw = String(t.name || t.id || `Track-${idx}`).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    const safeName = raw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || `Track-${idx}`;
    stems.push({ name: `${String(idx).padStart(2, '0')}-${safeName}.wav`, bytes: encodeWav24TPDF(buf, opts) });
  }
  return stems;
}

function biquadFilter(x, [b0, b1, b2, a1, a2]) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o;
    y[i] = o;
  }
  return y;
}

function kWeightCoeffs(sr) {
  const Vh = Math.pow(10, 3.99984385397 / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  const f1 = 1681.974450955533, Q1 = 0.7071752369554196;
  const K1 = Math.tan(Math.PI * f1 / sr), a01 = 1 + K1 / Q1 + K1 * K1;
  const s1 = [
    (Vh + Vb * K1 / Q1 + K1 * K1) / a01,
    2 * (K1 * K1 - Vh) / a01,
    (Vh - Vb * K1 / Q1 + K1 * K1) / a01,
    2 * (K1 * K1 - 1) / a01,
    (1 - K1 / Q1 + K1 * K1) / a01,
  ];
  const f2 = 38.13547087602444, Q2 = 0.5003270373238773;
  const K2 = Math.tan(Math.PI * f2 / sr), a02 = 1 + K2 / Q2 + K2 * K2;
  const s2 = [1, -2, 1, 2 * (K2 * K2 - 1) / a02, (1 - K2 / Q2 + K2 * K2) / a02];
  return [s1, s2];
}

// ITU-R BS.1770-4 integrated loudness with K-weighting and 400 ms / 75% overlap gating
export function measureLufs(buf) {
  const sr = buf.sampleRate;
  const ch = buf.numberOfChannels;
  const n = buf.length;
  let peak = 0;
  const weighted = [];
  const [s1, s2] = kWeightCoeffs(sr);
  for (let c = 0; c < ch; c++) {
    const raw = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const a = Math.abs(raw[i]);
      if (a > peak) peak = a;
    }
    weighted.push(biquadFilter(biquadFilter(raw, s1), s2));
  }
  const peakDb = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
  const hop = Math.max(1, Math.round(0.1 * sr));
  const hops = Math.floor(n / hop);
  const chanWeight = c => (ch >= 5 ? (c === 3 ? 0 : c === 4 || c === 5 ? 1.41 : 1) : 1);
  const L = e => -0.691 + 10 * Math.log10(e);
  if (hops < 4) {
    let e = 0;
    if (n > 0) {
      for (let c = 0; c < ch; c++) {
        const w = chanWeight(c), d = weighted[c];
        if (!w) continue;
        let a = 0;
        for (let i = 0; i < n; i++) a += d[i] * d[i];
        e += w * (a / n);
      }
    }
    const lufs = e > 0 ? L(e) : -Infinity;
    return { lufs: lufs > -70 ? lufs : -Infinity, peakDb, peak };
  }
  const he = new Float64Array(hops);
  for (let c = 0; c < ch; c++) {
    const w = chanWeight(c), d = weighted[c];
    if (!w) continue;
    for (let h = 0; h < hops; h++) {
      let a = 0;
      for (let i = h * hop, end = i + hop; i < end; i++) a += d[i] * d[i];
      he[h] += w * a;
    }
  }
  const blocks = [];
  for (let h = 0; h + 4 <= hops; h++) {
    blocks.push((he[h] + he[h + 1] + he[h + 2] + he[h + 3]) / (4 * hop));
  }
  const abs = blocks.filter(e => e > 0 && L(e) > -70);
  if (!abs.length) return { lufs: -Infinity, peakDb, peak };
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const kept = abs.filter(e => L(e) > rel);
  const lufs = kept.length ? L(kept.reduce((a, b) => a + b, 0) / kept.length) : -Infinity;
  return { lufs, peakDb, peak };
}

export function normalizeBufferLufs(buf, { targetLufs = -14, ceilingDb = -1.0 } = {}) {
  const { lufs: inputLufs, peak, peakDb: inPeakDb } = measureLufs(buf);
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const sr = buf.sampleRate;
  const outChans = Array.from({ length: ch }, (_, c) => new Float32Array(buf.getChannelData(c)));
  const buffer = {
    numberOfChannels: ch,
    length: n,
    sampleRate: sr,
    duration: sr > 0 ? n / sr : 0,
    getChannelData: c => outChans[c],
    copyToChannel: (src, c, off = 0) => outChans[c].set(src, off),
  };
  if (!Number.isFinite(inputLufs) || peak <= 0) {
    return { buffer, inputLufs, outputLufs: inputLufs, gainDb: 0, peakDb: inPeakDb };
  }
  const ceilingLin = Math.pow(10, ceilingDb / 20);
  let gainLin = Math.pow(10, (targetLufs - inputLufs) / 20);
  if (peak * gainLin > ceilingLin) gainLin = ceilingLin / peak;
  for (let c = 0; c < ch; c++) {
    const d = outChans[c];
    for (let i = 0; i < n; i++) d[i] *= gainLin;
  }
  const after = measureLufs(buffer);
  return {
    buffer,
    inputLufs,
    outputLufs: after.lufs,
    gainDb: 20 * Math.log10(gainLin),
    peakDb: after.peakDb,
  };
}
