// 5.7.0 : Import et stockage local (IndexedDB) de réponses impulsionnelles (IR) personnalisées (.wav / .flac).
import { kvGet, kvSet } from './store.js';
import { encodeWav } from './wav.js';

const STORE_KEY = 'custom-irs-v1';
const MAX_FILE_BYTES = 16 * 1024 * 1024;
const MAX_IRS = 16;
const MAX_DURATION_S = 12;
const MAX_TRIM_S = 0.04;
const SILENCE_THRESH = 1e-4;
const FADE_OUT_S = 0.06;
// Même échelle d'énergie par canal que studio-ir-data.js (norme L2 = 0.8 => gain ≈ 0.8 / sqrt(sum(x^2))).
const TARGET_IR_ENERGY = 0.8;
const MAX_PEAK = 0.95;

const bufferCache = new WeakMap();
const deletedIds = new Set();

function cleanName(raw) {
  const base = String(raw || '').replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim();
  return (base || 'IR personnalisée').slice(0, 60);
}

function metaOf(entry) {
  return {
    id: entry.id,
    name: entry.name,
    duration: entry.duration,
    sampleRate: entry.sampleRate,
    channels: entry.channels,
    addedAt: entry.addedAt,
  };
}

async function readAll() {
  try {
    const raw = await kvGet(STORE_KEY);
    return Array.isArray(raw) ? raw.filter(e => e && typeof e.id === 'string' && e.wav) : [];
  } catch (_) {
    return [];
  }
}

export function getCachedCustomIRBuffer(ctx, id) {
  if (!ctx || !id || deletedIds.has(id)) return null;
  return bufferCache.get(ctx)?.get(id) || null;
}

export async function listCustomIRs() {
  const entries = await readAll();
  return entries.map(metaOf);
}

export async function importCustomIR(file, ctx) {
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw Error('Fichier IR invalide.');
  }
  if (!file.size) {
    throw Error('Fichier IR vide.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw Error('Fichier IR trop volumineux (max 16 Mo).');
  }
  if (!ctx || typeof ctx.decodeAudioData !== 'function') {
    throw Error('Décodeur audio indisponible.');
  }

  const ab = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(ab.slice(0));
  const sr = decoded.sampleRate || ctx.sampleRate || 48000;
  const ch = Math.min(2, Math.max(1, decoded.numberOfChannels || 1));
  const totalLen = decoded.length || 0;
  if (!totalLen) throw Error('Réponse impulsionnelle vide.');

  const rawChans = [];
  for (let c = 0; c < ch; c++) rawChans.push(decoded.getChannelData(c));

  // Suppression du silence initial (jusqu'à 40 ms où |sample| < 1e-4 sur tous les canaux).
  const maxTrim = Math.min(totalLen, Math.round(sr * MAX_TRIM_S));
  let start = 0;
  while (start < maxTrim) {
    let loud = false;
    for (let c = 0; c < ch; c++) {
      const s = rawChans[c][start];
      if (Number.isFinite(s) && Math.abs(s) >= SILENCE_THRESH) { loud = true; break; }
    }
    if (loud) break;
    start++;
  }

  const maxLen = Math.round(sr * MAX_DURATION_S);
  const avail = totalLen - start;
  if (avail <= 0) throw Error('Réponse impulsionnelle silencieuse.');
  const truncated = avail > maxLen;
  const n = Math.min(avail, maxLen);

  const outChans = [];
  let sumEnergy = 0;
  let peak = 0;
  const fadeFrames = truncated ? Math.min(n, Math.round(sr * FADE_OUT_S)) : 0;

  for (let c = 0; c < ch; c++) {
    const src = rawChans[c];
    const dst = new Float32Array(n);
    let e = 0;
    for (let i = 0; i < n; i++) {
      const raw = src[start + i];
      let v = Number.isFinite(raw) ? raw : 0;
      if (fadeFrames && i >= n - fadeFrames) {
        v *= (n - i) / fadeFrames;
      }
      dst[i] = v;
      e += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    sumEnergy += e;
    outChans.push(dst);
  }

  const meanEnergy = sumEnergy / ch;
  if (meanEnergy < 1e-12 || peak < 1e-6) {
    throw Error('Réponse impulsionnelle silencieuse.');
  }

  // Normalisation énergétique alignée sur studio-ir-data.js, avec plafond crête pour WAV PCM16.
  let gain = TARGET_IR_ENERGY / Math.sqrt(meanEnergy);
  if (peak * gain > MAX_PEAK) gain = MAX_PEAK / peak;
  for (let c = 0; c < ch; c++) {
    const d = outChans[c];
    for (let i = 0; i < n; i++) d[i] *= gain;
  }

  const wavBytes = encodeWav(
    { numberOfChannels: ch, length: n, sampleRate: sr, getChannelData: c => outChans[c] },
    { bitDepth: 16, dither: false }
  );

  const entry = {
    id: 'ir-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
    name: cleanName(file.name),
    duration: +(n / sr).toFixed(3),
    sampleRate: sr,
    channels: ch,
    addedAt: Date.now(),
    wav: wavBytes,
  };

  const list = await readAll();
  list.push(entry);
  while (list.length > MAX_IRS) {
    const dropped = list.shift();
    if (dropped?.id) deletedIds.add(dropped.id);
  }
  await kvSet(STORE_KEY, list);

  // Pré-remplir le cache pour le contexte courant afin que l'activation soit immédiate.
  if (typeof ctx.createBuffer === 'function') {
    try {
      const audioBuf = ctx.createBuffer(ch, n, sr);
      for (let c = 0; c < ch; c++) audioBuf.copyToChannel(outChans[c], c);
      let map = bufferCache.get(ctx);
      if (!map) { map = new Map(); bufferCache.set(ctx, map); }
      map.set(entry.id, audioBuf);
    } catch (_) { /* sera décodé à la demande */ }
  }

  return metaOf(entry);
}

export async function loadCustomIRBuffer(ctx, id) {
  if (!ctx || !id || deletedIds.has(id)) return null;
  let map = bufferCache.get(ctx);
  if (map?.has(id)) return map.get(id);

  try {
    const list = await readAll();
    const entry = list.find(e => e.id === id);
    if (!entry || !entry.wav || typeof ctx.decodeAudioData !== 'function') return null;
    const raw = entry.wav instanceof Uint8Array
      ? entry.wav.buffer.slice(entry.wav.byteOffset, entry.wav.byteOffset + entry.wav.byteLength)
      : entry.wav instanceof ArrayBuffer
        ? entry.wav.slice(0)
        : new Uint8Array(entry.wav).buffer;
    const decoded = await ctx.decodeAudioData(raw);
    if (deletedIds.has(id)) return null;
    if (!map) { map = new Map(); bufferCache.set(ctx, map); }
    map.set(id, decoded);
    return decoded;
  } catch (_) {
    return null;
  }
}

export async function deleteCustomIR(id) {
  if (!id) return false;
  deletedIds.add(id);
  const list = await readAll();
  const next = list.filter(e => e.id !== id);
  if (next.length === list.length) return false;
  await kvSet(STORE_KEY, next);
  return true;
}
