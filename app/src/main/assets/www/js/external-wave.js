import {readWaveFormat,waveFormatError,terminalWavePadCandidate,waveDataLayout} from './wave-format.js';
const tag=(u,p)=>String.fromCharCode(...u.subarray(p,p+4));
const ACTIVE_RMS_THRESH = Math.pow(10, -50 / 20); // -50 dBFS ≈ 0.00316228
// Keep quiet bow noise and breath before the main transient.
const AUTO_TRIM_THRESH = 10 ** (-88 / 20);

function decodeWaveSample(v, off, bitDepth, encoding) {
 if (encoding === 3) {
  if (bitDepth === 32) return v.getFloat32(off, true);
  if (bitDepth === 64) return v.getFloat64(off, true);
  return 0;
 }
 if (bitDepth === 8) return (v.getUint8(off) - 128) / 128;
 if (bitDepth === 16) return v.getInt16(off, true) / 32768;
 if (bitDepth === 24) {
  let x = v.getUint8(off) | (v.getUint8(off + 1) << 8) | (v.getUint8(off + 2) << 16);
  if (x & 0x800000) x |= ~0xffffff;
  return x / 8388608;
 }
 if (bitDepth === 32) return v.getInt32(off, true) / 2147483648;
 return 0;
}

export function detectLeadingSilenceFromChannels(channels, sampleRate) {
 if (!channels?.length || !sampleRate) return 0;
 const len = channels[0].length;
 const minFrames = Math.round(0.003 * sampleRate);
 const maxFrames = Math.min(len, Math.round(0.250 * sampleRate));
 if (maxFrames <= minFrames) return 0;
 let first = -1;
 for (let i = 0; i < maxFrames; i++) {
  let a = 0;
  for (let c = 0; c < channels.length; c++) {
   const s = Math.abs(channels[c][i]);
   if (s > a) a = s;
  }
  if (a > AUTO_TRIM_THRESH) { first = i; break; }
 }
 if (first <= minFrames || first >= maxFrames) return 0;
 const margin = Math.round(0.0015 * sampleRate);
 return Math.max(0, first - margin);
}

export async function detectLeadingSilence(blob, info) {
 if (!info || info.format !== 'wav' || !info.dataSize || !info.align) return 0;
 const sr = info.sampleRate, minFrames = Math.round(0.003 * sr), maxFrames = Math.min(info.frames, Math.round(0.250 * sr));
 if (maxFrames <= minFrames) return 0;
 const bps = info.bitDepth >> 3;
 if (!bps) return 0;
 const bytes = maxFrames * info.align;
 const buf = await blob.slice(info.dataStart, info.dataStart + bytes).arrayBuffer();
 const v = new DataView(buf);
 let first = -1;
 for (let i = 0; i < maxFrames; i++) {
  const base = i * info.align;
  if (base + info.align > buf.byteLength) break;
  let a = 0;
  for (let c = 0; c < info.channels; c++) {
   const s = Math.abs(decodeWaveSample(v, base + c * bps, info.bitDepth, info.encoding));
   if (s > a) a = s;
  }
  if (a > AUTO_TRIM_THRESH) { first = i; break; }
 }
 if (first <= minFrames || first >= maxFrames) return 0;
 const margin = Math.round(0.0015 * sr);
 return Math.max(0, first - margin);
}

export function measureChannelsRmsAndPeak(channels, sampleRate = 44100) {
 if (!channels?.length || !channels[0]?.length) return null;
 const len = channels[0].length, nch = channels.length;
 let start = 0, end = len - 1, peak = 0;
 for (let i = 0; i < len; i++) {
  let a = 0;
  for (let c = 0; c < nch; c++) {
   const s = Math.abs(channels[c][i]);
   if (s > a) a = s;
  }
  if (a > peak) peak = a;
  if (a >= ACTIVE_RMS_THRESH) { start = i; break; }
 }
 if (peak < ACTIVE_RMS_THRESH) {
  // Scan rest for peak if silence threshold was never reached in prefix
  for (let i = 0; i < len; i++) for (let c = 0; c < nch; c++) { const s = Math.abs(channels[c][i]); if (s > peak) peak = s; }
  if (peak < ACTIVE_RMS_THRESH) return null;
 }
 for (let i = len - 1; i >= start; i--) {
  let a = 0;
  for (let c = 0; c < nch; c++) {
   const s = Math.abs(channels[c][i]);
   if (s > a) a = s;
  }
  if (a >= ACTIVE_RMS_THRESH) { end = i; break; }
 }
 const windowFrames = Math.max(1, Math.round(sampleRate * .020));
 const peaks = [];
 let sumSq = 0, shortPeak = 0, previous = 0, differences = 0;
 const count = Math.max(1, end - start + 1);
 for (let i = start; i <= end; i++) {
  for (let c = 0; c < nch; c++) {
   const s = channels[c][i], a = Math.abs(s);
   if (a > peak) peak = a;
   shortPeak = Math.max(shortPeak, a);
   sumSq += s * s;
   if (c === 0) { if (i > start) differences += (s - previous) ** 2; previous = s; }
  }
  if ((i - start + 1) % windowFrames === 0 || i === end) { peaks.push(shortPeak); shortPeak = 0; }
 }
 peaks.sort((a, b) => a - b);
 const peak98Db = 20 * Math.log10(peaks[Math.ceil(peaks.length * .98) - 1]);
 const spectralHz = Math.asin(Math.min(1, Math.sqrt(differences / Math.max(1e-12, sumSq / nch)) / 2)) * sampleRate / Math.PI;
 const rms = Math.sqrt(sumSq / (count * nch));
 if (!(rms > 1e-9) || !(peak > 1e-9)) return null;
 return { rmsDb: 20 * Math.log10(rms), peakDb: 20 * Math.log10(peak), peak98Db, spectralHz, activeStart: start, activeEnd: end };
}

export function measureBufferRmsAndPeak(audioBuffer,limit=audioBuffer?.length) {
 if (!audioBuffer || !audioBuffer.numberOfChannels || !audioBuffer.length) return null;
 const chs = [];
 for (let c = 0; c < audioBuffer.numberOfChannels; c++) chs.push(audioBuffer.getChannelData(c).subarray(0,limit));
 return measureChannelsRmsAndPeak(chs, audioBuffer.sampleRate);
}

export async function measureWaveRmsAndPeak(blob, info) {
 if (!info || info.format !== 'wav' || !info.dataSize || !info.align) return null;
 const bps = info.bitDepth >> 3;
 if (!bps) return null;
 // Cap analysis window to first 12 seconds to stay fast on long drones while capturing full attack/sustain
 const maxFrames = Math.min(info.frames, Math.round(info.sampleRate * 12));
 const stride = maxFrames > info.sampleRate * 4 ? 2 : 1;
 const bytes = maxFrames * info.align;
 const buf = await blob.slice(info.dataStart, info.dataStart + bytes).arrayBuffer();
 const v = new DataView(buf);
 const nch = info.channels, n = Math.floor(maxFrames / stride);
 const chs = Array.from({ length: nch }, () => new Float32Array(n));
 for (let i = 0, out = 0; out < n; i += stride, out++) {
  const base = i * info.align;
  if (base + info.align > buf.byteLength) break;
  for (let c = 0; c < nch; c++) chs[c][out] = decodeWaveSample(v, base + c * bps, info.bitDepth, info.encoding);
 }
 return measureChannelsRmsAndPeak(chs, info.sampleRate / stride);
}

export function computeAutoMakeupGainDb(measurements, targetRmsDb = -15.0, allowAttenuation = false) {
 const valid = (measurements || []).filter(m => m && Number.isFinite(m.rmsDb) && Number.isFinite(m.peakDb));
 if (!valid.length) return 0;
 const avgRmsDb = valid.reduce((a, m) => a + m.rmsDb, 0) / valid.length;
 const peaks = valid.map(m => m.peakDb).sort((a, b) => a - b);
 const maxPeakDb = peaks[peaks.length - 1];
 const peak90Db = peaks[Math.min(peaks.length - 1, Math.floor((peaks.length - 1) * 0.9))];
 const effectivePeakDb = valid.length >= 4 ? Math.min(maxPeakDb, peak90Db + 3) : maxPeakDb;
 const rawGainDb = targetRmsDb - avgRmsDb;
 const peakCeilingDb = -1.0 - effectivePeakDb;
 const clamped = Math.max(allowAttenuation ? -12 : 0, Math.min(12, rawGainDb, peakCeilingDb));
 return Math.round(clamped * 10) / 10;
}

export async function externalWaveInfo(blob){
 if(blob.size<12)throw Error('Fichier audio tronqué');const head=new Uint8Array(await blob.slice(0,42).arrayBuffer()),hv=new DataView(head.buffer);
 if(tag(head,0)==='fLaC'&&head.length>=42){if((head[4]&127)!==0||head[5]!==0||head[6]!==0||head[7]!==34)throw Error('FLAC sans STREAMINFO valide');const a=hv.getUint32(18,false),info={format:'flac',sampleRate:a>>>12,channels:((a>>>9)&7)+1,bitDepth:((a>>>4)&31)+1,frames:(a&15)*4294967296+hv.getUint32(22,false)};if(![8,16,24,32].includes(info.bitDepth))throw Error('FLAC 8/16/24/32 bits requis');if(!info.frames){if(blob.size>128*1048576||typeof OfflineAudioContext==='undefined')throw Error('Durée FLAC non déclarée : décodeur audio requis');const ctx=new OfflineAudioContext(info.channels,128,info.sampleRate),decoded=await ctx.decodeAudioData(await blob.arrayBuffer());if(decoded.sampleRate!==info.sampleRate||decoded.numberOfChannels!==info.channels)throw Error('Métadonnées FLAC incohérentes');info.frames=decoded.length;}return check(info);}
 if(tag(head,0)!=='RIFF'||tag(head,8)!=='WAVE')throw Error('WAV RIFF PCM/float ou FLAC requis ; les fichiers Kontakt ne sont pas des WAV');
 const riffEnd=hv.getUint32(4,true)+8;if(riffEnd>blob.size)throw Error('WAV tronqué');let p=12,fmt=null,data=null,root=null,pitchFractionCents=0,loop=null,count=0;
 while(p+8<=riffEnd){if(++count>1024)throw Error('Trop de blocs WAV');const h=new Uint8Array(await blob.slice(p,p+8).arrayBuffer()),v=new DataView(h.buffer),name=tag(h,0),size=v.getUint32(4,true),at=p+8;if(at+size>riffEnd)throw Error('Bloc WAV tronqué');
  if(name==='fmt '){if(size<16||size>4096)throw Error('Format WAV invalide');const raw=await blob.slice(at,at+size).arrayBuffer();fmt={...readWaveFormat(raw),fmtBytes:raw};
  }else if(name==='data'){if(data)throw Error('WAV avec plusieurs blocs audio non pris en charge');data={dataStart:at,dataSize:size};}
  else if(name==='smpl'&&size>=36){const sv=new DataView(await blob.slice(at,at+Math.min(size,60)).arrayBuffer()),n=sv.getUint32(12,true),frac=sv.getUint32(16,true);if(n<=127)root=n;if(frac>0)pitchFractionCents=(frac/4294967296)*100;if(size>=60&&sv.getUint32(28,true)){const ls=sv.getUint32(44,true),le=sv.getUint32(48,true)+1,lt=sv.getUint32(40,true);if(le>ls)loop={loopStart:ls,loopEnd:le,loopType:lt};}}
  p=at+size+(size&1);
 }
 if(!fmt||!data)throw waveFormatError('WAV : en-tête ou bloc audio absent',fmt);
 let tailIsZero=false;if(terminalWavePadCandidate(fmt,data.dataStart,data.dataSize,riffEnd,blob.size)){const tail=new Uint8Array(await blob.slice(data.dataStart+data.dataSize-1,data.dataStart+data.dataSize).arrayBuffer());tailIsZero=tail.length===1&&tail[0]===0;}
 data=waveDataLayout(fmt,data.dataStart,data.dataSize,riffEnd,blob.size,tailIsZero);
 const frames=data.dataSize/fmt.align;
 if(loop&&(loop.loopEnd>frames||loop.loopStart>=frames))loop=null;
 const info=check({...fmt,...data,format:'wav',frames,root,...(pitchFractionCents?{pitchFractionCents}:{}),...loop});
 info.autoTrimStartSamples=await detectLeadingSilence(blob,info);
 return info;
}
function check(info){if(![1,2].includes(info.channels)||!Number.isInteger(info.sampleRate)||info.sampleRate<8000||info.sampleRate>192000||!Number.isSafeInteger(info.frames)||info.frames<1)throw Error('Audio mono/stéréo, 8–192 kHz et durée non nulle requis');return info;}
export function sliceExternalWave(blob,info,start,end,root){
 if(info.format!=='wav'||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>info.frames)throw Error('Découpe WAV hors limites');
 const fmt=info.fmtBytes,bytes=(end-start)*info.align,float=info.encoding===3,fact=float?12:0,size=12+8+fmt.byteLength+(fmt.byteLength&1)+fact+44+8+bytes+(bytes&1);if(size-8>0xffffffff)throw Error('Découpe WAV trop longue');
 const h=new DataView(new ArrayBuffer(size-bytes-(bytes&1))),u=new Uint8Array(h.buffer);const text=(p,s)=>{for(let i=0;i<s.length;i++)u[p+i]=s.charCodeAt(i);};text(0,'RIFF');h.setUint32(4,size-8,true);text(8,'WAVE');text(12,'fmt ');h.setUint32(16,fmt.byteLength,true);u.set(new Uint8Array(fmt),20);let p=20+fmt.byteLength+(fmt.byteLength&1);
 if(float){text(p,'fact');h.setUint32(p+4,4,true);h.setUint32(p+8,end-start,true);p+=12;}
 text(p,'smpl');h.setUint32(p+4,36,true);h.setUint32(p+8+8,Math.round(1e9/info.sampleRate),true);h.setUint32(p+8+12,root,true);p+=44;text(p,'data');h.setUint32(p+4,bytes,true);
 return new Blob([h.buffer,blob.slice(info.dataStart+start*info.align,info.dataStart+end*info.align),...(bytes&1?[new Uint8Array(1)]:[])],{type:'audio/wav'});
}
