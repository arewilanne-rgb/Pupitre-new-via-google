import {audioEvents} from './audioclip.js';
// Mixage automatique (3.8) : rôle de chaque piste, mesure de son volume réel (rendu court, hors ligne),
// puis volumes, panoramiques et espace proposés pour que la mélodie passe devant et que l'orchestre reste lisible.
import { inst } from '../instruments.js';
import { sampleMeta } from '../samples.js';
import { renderOffline, OFFLINE_LEAD_SECONDS } from '../audio.js';
import { songTimeMap } from './engine.js';
import { uid } from './song.js';
import { defaultParams } from '../fxrack.js';
import { STAGE_ZONE_DEPTHS, hasAuthorReverb } from '../spaces.js';
import { bankReverbMode } from '../bank-config.js';
import { roomRecorded } from '../musical-phrasing.js';
import { songEvents, autoEvents, BEATS_PER_BAR } from './song.js';
import { analyzeBuffer } from './automaster.js';
import { instrumentKind } from './rhythm.js';
import { melodyMaskPoints } from './melody-focus.js';

const isImportedTrack = (t, I) => /^(pk_|ext_)/.test(String(t?.inst || '')) || !!I?.external || !!sampleMeta(I?.sample)?.mapped;
function trackHasAuthorAmbience(t, I) {
  if (t?.hasAuthorReverb === true) return true;
  if (!I?.sample) return false;
  const meta = sampleMeta(I.sample);
  return !!(meta && ((hasAuthorReverb(meta) && bankReverbMode(I.sample) === 'bank') || roomRecorded(meta)));
}
const pickPresenceBand = rp => {
  const candidates = [1, 2, 3].map(i => ({ f: Number(rp['f' + i]), g: Number(rp['g' + i]), q: Number(rp['q' + i]) }))
    .filter(b => Number.isFinite(b.f) && b.f > 0 && Number.isFinite(b.g) && b.g > 0);
  if (!candidates.length) return null;
  candidates.sort((a, b) => (b.f >= 1500 ? 1 : 0) - (a.f >= 1500 ? 1 : 0) || b.g - a.g || b.f - a.f);
  const best = candidates[0];
  return { f: best.f, g: best.g, q: Number.isFinite(best.q) && best.q > 0 ? best.q : 1.0 };
};

// écart de volume visé par rapport à la mélodie principale (LU)
export const ROLES = [
  { id: 'lead', nom: 'Mélodie', aide: 'La ligne principale : devant tout le reste', offset: 0, rev: 0.16 },
  { id: 'counter', nom: 'Contrechant', aide: 'Une deuxième ligne qui répond : juste derrière', offset: -3, rev: 0.22 },
  { id: 'harmony', nom: 'Harmonie', aide: 'Accords, nappes, tenues : le fond', offset: -6, rev: 0.3 },
  { id: 'bass', nom: 'Basse', aide: 'Le grave : présent mais sans masquer', offset: -4, rev: 0.1 },
  { id: 'rhythm', nom: 'Rythme', aide: 'Percussions : nettes, un peu en retrait', offset: -4, rev: 0.16 },
  { id: 'fx', nom: 'Couleur', aide: 'Effets, sons rares, impacts ponctuels', offset: -7, rev: 0.3 },
];
const ROLE_LUFS = { lead:-14, rhythm:-15, bass:-16, counter:-18, harmony:-18, fx:-21 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function trackStats(t) {
  const ns = t.clips.flatMap(c => (c.audio ? [] : c.notes.filter(n => n.t < c.len).map(n => ({ ...n, at: c.start + n.t }))));
  if (!ns.length) return null;
  ns.sort((a, b) => a.at - b.at);
  let over = 0, pitch = 0, dur = 0;
  ns.forEach((n, i) => { pitch += n.m; dur += n.d; if (i && ns[i - 1].at + ns[i - 1].d > n.at + 0.05) over++; });
  return { count: ns.length, pitch: pitch / ns.length, dur: dur / ns.length, poly: over / ns.length };
}

// Rôle proposé pour chaque piste (l'utilisateur peut le changer)
export function guessRoles(song) {
  const roles = {}, melodic = [];
  song.tracks.forEach(t => {
    if (t.type === 'audio') { roles[t.id] = !t.clips.length?null:/kick|grosse.caisse/i.test(t.name)?'rhythm':/bass|basse/i.test(t.name)?'bass':/vocal|voix|lead/i.test(t.name)?'lead':'harmony'; return; }
    const st = trackStats(t), I = inst(t.inst);
    if (!st) { roles[t.id] = null; return; }
    const kind = instrumentKind(t.inst);
    if (kind !== 'pitched' || I.fam === 'percu' && st.pitch < 60 && !/celesta|glock|vibra|marimba|xylo|cloches/.test(t.inst)) roles[t.id] = 'rhythm';
    else if (['rares', 'synthe'].includes(I.fam) && st.count < 12) roles[t.id] = 'fx';
    else if (st.pitch < 50 && st.poly < 0.3) roles[t.id] = 'bass';
    else if (st.poly > 0.45 || st.dur > 2.5) roles[t.id] = 'harmony';
    else { roles[t.id] = 'counter'; melodic.push({ id: t.id, score: st.count * Math.max(1, st.pitch - 48) * (1 - st.poly) }); }
  });
  melodic.sort((a, b) => b.score - a.score);
  if (melodic.length) roles[melodic[0].id] = 'lead';
  else if(!Object.values(roles).includes('lead')) { // pas de ligne mélodique claire : l'harmonie la plus aiguë mène
    const h = song.tracks.filter(t => roles[t.id] === 'harmony').map(t => ({ id: t.id, p: trackStats(t)?.pitch ?? 60 })).sort((a, b) => b.p - a.p)[0];
    if (h) roles[h.id] = 'lead';
  }
  return roles;
}

// Les 4 mesures où la piste joue le plus (son volume réel quand elle joue vraiment)
// ---------- 3.29.34 : analyse de tout le morceau (point 11) ----------
// Chaque piste est rendue seule sur tout le morceau (22,05 kHz, sans mastering), puis découpée en fenêtres d'une mesure :
// énergie par bande d'octave (63 Hz → 4 kHz), sonie approchée (pondération K par bande, calée sur la mesure BS.1770
// de la piste entière). Rien n'est gardé en mémoire que ces chiffres (7 bandes × fenêtres).
export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
const KW = [-3, -1, 0, 0, 0, 2, 4, 4].map(db => 10 ** (db / 10));
const SR = 22050;
function biquadBand(f0, sr) { const w = 2 * Math.PI * f0 / sr, a = Math.sin(w) / (2 * (f0===7000?2.33:0.7071)), c = Math.cos(w), a0 = 1 + a; return [a / a0, 0, -a / a0, -2 * c / a0, (1 - a) / a0]; }
export function bandEnergies(buf, boundaries) {
  const channels = Math.min(2, buf.numberOfChannels);
  const edges = boundaries.map(sec => Math.min(buf.length, Math.round(sec * buf.sampleRate)));
  const out = Array.from({ length: edges.length - 1 }, () => new Float64Array(BANDS.length));
  for(let ch=0;ch<channels;ch++){
    const data = buf.getChannelData(ch);
    BANDS.forEach((frequency,k)=>{
      const [b0,,b2,a1,a2] = biquadBand(k===7?7000:frequency,buf.sampleRate);
      let x1=0,x2=0,y1=0,y2=0;
      for(let w=0;w<out.length;w++){
        let energy=0;
        for(let i=edges[w];i<edges[w+1];i++){
          const x=data[i], y=b0*x+b2*x2-a1*y1-a2*y2;
          x2=x1;x1=x;y2=y1;y1=y;
          energy+=y*y;
        }
        out[w][k]+=energy/(channels*Math.max(1,edges[w+1]-edges[w]));
      }
    });
  }
  return out;
}
const loudOf = (bands, cal = 0) => { let e = 0; for (let k = 0; k < bands.length; k++) e += KW[k] * bands[k]; return e > 1e-14 ? 10 * Math.log10(e) + cal : -120; };
function activeWindows(song, t, winBeats, W) {
  const on = new Array(W).fill(false);
  for(const c of t.clips)if(c.audio)for(let w=0;w<W;w++)if(w*winBeats<c.start+c.len&&(w+1)*winBeats>c.start)on[w]=true;
  for (const c of t.clips) if (!c.audio) for (const n of c.notes || []) { if (n.t >= c.len) continue; const a = c.start + n.t, b = Math.min(c.start + c.len, a + n.d); for (let w = Math.floor(a / winBeats); w <= Math.floor((b - 1e-6) / winBeats) && w < W; w++) if (w >= 0) on[w] = true; }
  return on;
}
// 5.5 (Lot 2 item 6) : rejoue les gestes artistiques (autoEvents) sans réappliquer les anciennes corrections AutoMix.
export function trackAnalysisEvents(song, t, bpm, end) {
  const clean = { ...t, mixRide: null, mixMelodyCut: null, fx: (t.fx || []).filter(f => !isAutoMixFx(f)) };
  const single = { ...song, tracks: [clean] };
  const base = t.type === 'audio' ? audioEvents(single, bpm, { to: end }) : songEvents(single);
  const artistic = autoEvents(single, 0, end).filter(e => e.param !== 'mixRide' && e.param !== 'mixMelodyCut');
  return base.concat(artistic);
}
// Fenêtres courtes (150 ms) pour repérer les masquages d'attaque (cors vs violoncelle, etc.).
function attackWindowBands(buf, startSec, endSec, winSec = 0.15) {
  const span = Math.max(winSec, endSec - startSec);
  const steps = Math.min(256, Math.max(1, Math.floor(span / winSec)));
  const step = span / steps;
  const edges = Array.from({ length: steps + 1 }, (_, i) => startSec + i * step);
  return bandEnergies(buf, edges);
}
export function findAttackMasking(roles, meas, gainsDb = {}, { minDb = 1.5, maxDb = 3 } = {}) {
  const leads = Object.keys(meas.tracks).filter(id => roles[id] === 'lead' && meas.tracks[id].attackBands?.length);
  if (!leads.length) return [];
  const out = [];
  for (const lid of leads) {
    const L = meas.tracks[lid], gl = gainsDb[lid] || 0;
    for (const [id, M] of Object.entries(meas.tracks)) {
      if (id === lid || !roles[id] || roles[id] === 'lead' || !M.attackBands?.length) continue;
      const gm = gainsDb[id] || 0;
      const n = Math.min(L.attackBands.length, M.attackBands.length);
      let conflicts = 0, activeLead = 0;
      const bandHits = new Array(BANDS.length).fill(0);
      for (let w = 0; w < n; w++) {
        const lb = L.attackBands[w], mb = M.attackBands[w];
        let lSum = 0, mSum = 0;
        for (let k = 0; k < BANDS.length; k++) { lSum += lb[k]; mSum += mb[k]; }
        if (lSum < 1e-9) continue;
        activeLead++;
        if (mSum < 1e-9) continue;
        let hit = false;
        for (let k = 2; k <= 6; k++) {
          const la = 10 * Math.log10(lb[k] + 1e-14) + gl;
          const ma = 10 * Math.log10(mb[k] + 1e-14) + gm;
          if (la > -58 && ma > la - 3) { bandHits[k]++; hit = true; }
        }
        if (hit) conflicts++;
      }
      if (!activeLead || conflicts / activeLead < 0.25) continue;
      const topBand = bandHits.reduce((best, v, k) => v > bandHits[best] ? k : best, 4);
      const share = conflicts / activeLead;
      const depthDb = Math.round(clamp(minDb + share * (maxDb - minDb), minDb, maxDb) * 10) / 10;
      out.push({ victim: id, keeper: lid, band: topBand, frequency: BANDS[topBand], share, depthDb });
    }
  }
  return out.sort((a, b) => b.share - a.share);
}
// meas = { winBeats, W, tracks: { id: { lufs, peak, win: [{ bands, loud }], active: bool[] } } }
export async function analyzeSong(song, bpm, { onStep = () => {}, shouldStop = () => false } = {}) {
  const map = songTimeMap(song, bpm), winBeats = BEATS_PER_BAR;
  const list = song.tracks.filter(t => !t.mute&&t.clips.some(c => c.audio||c.notes?.length));
  let end = winBeats;
  for(const t of list)for(const c of t.clips)if(c.audio)end=Math.max(end,c.start+c.len);
  for(const t of list)for(const c of t.clips)for(const n of c.notes||[]){
    if(n.t<c.len)end=Math.max(end,c.start+Math.min(n.t+n.d,c.len));
  }
  const W = Math.ceil(end / winBeats), sec = b => map ? map.bt(b) : b * 60 / bpm;
  const boundaries = Array.from({length:W+1}, (_,i)=>OFFLINE_LEAD_SECONDS+sec(i*winBeats));
  const out = { winBeats, W, tracks: {}, skipped:[] };
  for (let i = 0; i < list.length; i++) {
    if (shouldStop()) { out.stopped = true; break; }
    const t = list[i]; onStep({ text: `Écoute de ${t.name}`, p: i / list.length, i, n: list.length });
    const ev = trackAnalysisEvents(song, t, bpm, end);
    if (!ev.length) continue;
    try {
      const buf = await renderOffline(ev, bpm, W * winBeats, SR, map, { mastering: [], raw: true, console:false, tailSeconds: .3, unityBus: t.id });
      const a = analyzeBuffer(buf, boundaries), active = activeWindows(song, t, winBeats, W);
      // fenêtres : découpe en temps réel (tempo variable compris)
      const bandsAll = bandEnergies(buf, boundaries), win = [];
      const attackBands = attackWindowBands(buf, boundaries[0], boundaries[W], 0.15);
      const tot = new Float64Array(BANDS.length), duration=boundaries[W]-boundaries[0];
      bandsAll.forEach((bands,w)=>{
        const weight=(boundaries[w+1]-boundaries[w])/duration;
        for(let k=0;k<bands.length;k++)tot[k]+=bands[k]*weight;
      });
      const cal = Number.isFinite(a.lufs) ? a.lufs - loudOf(tot) : 0;
      for (let w = 0; w < W; w++) { const bands = bandsAll[w] || new Float64Array(BANDS.length); win.push({ bands: Array.from(bands, x => x * 10 ** (cal / 10)), loud: loudOf(bands, cal) }); }
      // sonie de la piste : moyenne d'énergie sur les mesures où elle joue (et pas sur le seul passage le plus chargé)
      let e = 0, k = 0; win.forEach((x, w) => { if (active[w] && a.shortTerm[w] > -70) { e += 10 ** (a.shortTerm[w] / 10); k++; } });
      out.tracks[t.id] = { lufs: k ? 10 * Math.log10(e / k) : a.lufs, levels:a.shortTerm, peak: a.truePeak, crest: a.crest, win, active, attackBands };
    } catch (e) { out.skipped.push(t.name); }
    await new Promise(r => setTimeout(r, 0));
  }
  if(shouldStop())out.stopped=true;
  onStep({ text: out.stopped ? 'Analyse arrêtée' : 'Analyse terminée', p: 1, i: list.length, n: list.length });
  return out;
}

// ---------- placement sur la scène (point 8) ----------
// Plans d'orchestre : panoramique par instrument (−1 gauche … +1 droite) ; la profondeur suit la famille
export const SEATINGS = [
  { id: 'americaine', nom: 'Américaine', aide: 'Violons 1 et 2 à gauche, altos et violoncelles à droite, contrebasses au fond à droite : le plan le plus courant au cinéma' },
  { id: 'europeenne', nom: 'Européenne', aide: 'Violons 1 à gauche et 2 à droite qui se répondent, violoncelles au centre gauche, contrebasses derrière à gauche' },
  { id: 'cinema', nom: 'Cinéma large', aide: 'Plan américain élargi : sections très écartées, mélodie et basses au centre, chœur sur toute la largeur' },
];
const SEAT = {
  americaine: { vln1: -0.6, vln2: -0.3, vla: 0.2, vc: 0.45, cb: 0.6, fl: -0.12, picc: -0.18, hb: 0.1, ca: 0.14, cl: -0.08, clb: -0.06, bn: 0.12, cbn: 0.16, cor: -0.32, tp: 0.15, tb: 0.32, tu: 0.42, timp: -0.15, hp: -0.55, piano: -0.4, celesta: -0.45, choeur: 0, epicchoir: 0 },
  europeenne: { vln1: -0.6, vln2: 0.6, vla: 0.25, vc: -0.2, cb: -0.45, fl: -0.12, picc: -0.18, hb: 0.1, ca: 0.14, cl: -0.08, clb: -0.06, bn: 0.12, cbn: 0.16, cor: -0.32, tp: 0.15, tb: 0.32, tu: 0.42, timp: 0.15, hp: -0.55, piano: -0.4, celesta: -0.45, choeur: 0, epicchoir: 0 },
};
SEAT.cinema = Object.fromEntries(Object.entries(SEAT.americaine).map(([k, v]) => [k, Math.max(-0.9, Math.min(0.9, v * 1.4))]));
const FAM_PAN = { cordes: null, bois: 0, cuivres: 0.25, percu: 0.1, voix: 0, claviers: -0.35, pincees: -0.4, monde: -0.2, rares: 0.25, synthe: 0, epique: 0 };
function seatPan(t, I, seating, st) {
  const S = SEAT[seating] || SEAT.americaine, base = t.inst in S ? S[t.inst] : null;
  if (base !== null && base !== undefined) return base;
  // instrument importé ou rare : d'après sa famille, et pour une corde, d'après son registre (aigu à gauche)
  if (I?.fam === 'cordes') { const m = st?.pitch ?? 60, x = Math.max(0, Math.min(1, (m - 36) / 48)); return seating === 'europeenne' ? (m < 50 ? -0.3 : x > 0.5 ? -0.55 : 0.25) : (0.6 - 1.2 * x) * (seating === 'cinema' ? 1.3 : 1); }
  const f = FAM_PAN[I?.fam]; return f == null ? (I?.pan || 0) : f;
}


// ---------- masquages (point 7) ----------
// Deux pistes se masquent dans une bande quand elles y jouent en même temps, toutes deux à moins de 6 dB de leur
// bande la plus forte, et à moins de 4 dB l'une de l'autre, sur au moins 40 % des mesures communes.
const PRIORITY = { lead: 5, counter: 4, bass: 3, rhythm: 2, harmony: 1, fx: 0 };
export const BAND_NAMES = ['63 Hz', '125 Hz', '250 Hz', '500 Hz', '1 kHz', '2 kHz', '4 kHz','Air · 8 kHz'];
export function findMasking(song, roles, meas, gainsDb = {}) {
  const ids = Object.keys(meas.tracks).filter(id => roles[id]), out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const A = meas.tracks[ids[i]], B = meas.tracks[ids[j]], ga = gainsDb[ids[i]] || 0, gb = gainsDb[ids[j]] || 0;
    const both = []; for (let w = 0; w < meas.W; w++) if (A.active[w] && B.active[w]) both.push(w);
    if (!both.length || both.length < Math.min(2, meas.W)) continue;
    const hits = new Array(BANDS.length).fill(0);
    for (const w of both) {
      const a = A.win[w].bands.map(x => 10 * Math.log10(x + 1e-14) + ga), b = B.win[w].bands.map(x => 10 * Math.log10(x + 1e-14) + gb), ma = Math.max(...a), mb = Math.max(...b);
      for (let k = 0; k < BANDS.length; k++) if (a[k] > ma - 6 && b[k] > mb - 6 && Math.abs(a[k] - b[k]) <= 4 && a[k] > -70) hits[k]++;
    }
    const bands = hits.map((h, k) => ({ k, share: h / both.length })).filter(x => x.share >= 0.4).sort((x, y) => y.share - x.share || KW[y.k] - KW[x.k]).slice(0, 2);
    if (!bands.length) continue;
    const ra = roles[ids[i]], rb = roles[ids[j]], keepA = (PRIORITY[ra] ?? 0) >= (PRIORITY[rb] ?? 0);
    const victim = keepA ? ids[j] : ids[i], keeper = keepA ? ids[i] : ids[j];
    out.push({ id: victim + ':' + keeper, victim, keeper, bands: bands.map(x => x.k), share: Math.max(...bands.map(x => x.share)), bars: both.length });
  }
  return out.sort((a, b) => b.share - a.share);
}

// ---------- suivi par passage (point 5) ----------
// Mesure par mesure : là où la mélodie joue, les pistes qui couvrent ses bandes principales reculent juste ce qu'il faut
// (jusqu'à 6 dB) pour qu'elle garde l'avance voulue ; ailleurs rien ne bouge (tes nuances restent entières).
function rides(song, roles, meas, gainsDb, { lead = 1.5, maxCut = 2.5 } = {}) {
  const leads = Object.keys(meas.tracks).filter(id => roles[id] === 'lead'), others = Object.keys(meas.tracks).filter(id => roles[id] && roles[id] !== 'lead');
  const cut = Object.fromEntries(others.map(id => [id, new Array(meas.W).fill(0)]));
  if (!leads.length) return cut;
  const dB = x => 10 * Math.log10(x + 1e-14);
  for (let w = 0; w < meas.W; w++) {
    const L = leads.filter(id => meas.tracks[id].active[w]); if (!L.length) continue;
    const lb = BANDS.map((_, k) => L.reduce((s, id) => s + meas.tracks[id].win[w].bands[k] * 10 ** ((gainsDb[id] || 0) / 10), 0));
    const lmax = Math.max(...lb.map(dB)), core = lb.map((x, k) => dB(x) > lmax - 6 ? k : -1).filter(k => k >= 0);
    const leadCore = core.reduce((s, k) => s + KW[k] * lb[k], 0);
    const contrib = others.filter(id => meas.tracks[id].active[w]).map(id => ({ id, e: core.reduce((s, k) => s + KW[k] * meas.tracks[id].win[w].bands[k] * 10 ** ((gainsDb[id] || 0) / 10), 0) }));
    const comp = contrib.reduce((s, x) => s + x.e, 0); if (comp <= 0) continue;
    const gap = dB(leadCore) - dB(comp); if (gap >= lead) continue;
    const need = Math.min(maxCut, lead - gap);
    for (const x of contrib) if (x.e / comp >= 0.12) cut[x.id][w] = Math.max(cut[x.id][w], need);
  }
  // lissage : on recule un peu avant et on revient doucement (pas de pompage d'une mesure à l'autre)
  // (les rampes entre mesures font la transition ; là où la mélodie se tait, l'accompagnement retrouve tout son volume)
  const leadOn = w => leads.some(id => meas.tracks[id].active[w]);
  for (const id of others) { const c = cut[id], s = c.map((v, w) => v === 0 && leadOn(w) && c[w - 1] > 0 && c[w + 1] > 0 ? Math.min(c[w - 1], c[w + 1]) : v); cut[id] = s.map(v => v < 1 ? 0 : Math.round(v * 2) / 2); }
  return cut;
}
function ridePoints(cuts, winBeats) {
  if (!cuts.some(v => v > 0)) return null;
  const pts = [{ b: 0, v: 10 ** (-cuts[0] / 20) }];
  for (let w = 1; w < cuts.length; w++) if (cuts[w] !== cuts[w - 1]) { const b = w * winBeats; pts.push({ b: Math.max(0, b - 0.75), v: +(10 ** (-cuts[w - 1] / 20)).toFixed(4) }, { b: b + 0.25, v: +(10 ** (-cuts[w] / 20)).toFixed(4) }); }
  return pts.filter((p, i) => !i || p.b > pts[i - 1].b - 1e-9);
}

function musicalLowcut(r, I, st, kick, manualEq) {
  if (manualEq || r === 'bass' || kick) return 0;
  const fam = I?.fam;
  if (['claviers', 'cuivres', 'epique'].includes(fam) || (['cordes', 'voix'].includes(fam) && (st?.pitch ?? 60) < 56)) return 40;
  if (['cordes', 'voix', 'pincees', 'monde'].includes(fam)) return 65;
  return 90;
}

// ---------- proposition ----------
// Proposition : { per: { [trackId]: { vol, pan, rev, depth, ride, rideMax, eq, bank } }, masks, tips }
export function proposeMix(song, roles, meas, { pans = true, space = true, seating = 'americaine', depth = true, follow = true, masking = true, localLift = true, locked = null } = {}) {
  const isLocked = id => locked instanceof Set ? locked.has(id) : !!(locked && locked[id]);
  const per = {}, tips = [], byInst = {}, gains = {};
  if(meas.skipped?.length)tips.push('Analyse impossible, pistes conservées sans modification — '+meas.skipped.join(', '));
  song.tracks.forEach(t => {
    const r = roles[t.id], m = meas.tracks[t.id];
    if (!r || !m || !Number.isFinite(m.lufs) || !Number.isFinite(m.peak) || m.lufs < -65 || t.vol===0 || t.mute) return;
    if (isLocked(t.id)) {
      gains[t.id] = 20 * Math.log10(Math.max(0.001, t.vol || 1));
      return;
    }
    const I = inst(t.inst), st = trackStats(t);
    const background = r === 'fx' || (r === 'harmony' && (['cordes','voix','synthe'].includes(I?.fam) || st?.dur > 2.5));
    const zone = r === 'lead' || r === 'bass' ? 0 : background ? 2 : 1;
    const target = background ? -21 : ROLE_LUFS[r];
    // Limit both the hottest active passage and the reconstructed peak.
    let loudest=m.lufs;
    for(const level of m.levels||[])if(Number.isFinite(level))loudest=Math.max(loudest,level);
    const imported=isImportedTrack(t,I);
    const authorAmb=imported&&trackHasAuthorAmbience(t,I);
    const lufsShortfall=target-m.lufs;
    const peakCap=(imported?-1.5:-1)-m.peak;
    const requested=(imported&&lufsShortfall>4)
      ?Math.min(lufsShortfall,target+3-loudest)
      :Math.min(lufsShortfall,target+3-loudest,peakCap);
    const lift=localLift?(imported?16:m.lufs<-40?4:10):0;
    const gain=Math.min(requested,lift);
    const makeup=gain>0&&(t.fx||[]).filter(f=>!isAutoMixFx(f)).length<32?Math.floor(gain*10)/10:0;
    const vol=Math.max(.001,Math.min(1,10**((gain-makeup)/20)));
    gains[t.id]=20*Math.log10(vol)+makeup;
    let pan = t.pan || 0;
    if (pans) {
      pan = r === 'lead' ? clamp(seatPan(t, I, seating, st) * 0.25, -0.16, 0.16) : r === 'bass' ? clamp(seatPan(t, I, seating, st) * 0.5, -0.3, 0.3) : seatPan(t, I, seating, st);
      byInst[t.inst] = (byInst[t.inst] || 0) + 1;
      if (byInst[t.inst] > 1 && r !== 'bass') pan = clamp(pan + (byInst[t.inst] % 2 ? 0.2 : -0.2) * Math.ceil((byInst[t.inst] - 1) / 2), -0.9, 0.9);
    }
    const baseRev = r === 'lead' ? 0.09 : r === 'bass' ? 0.06 : [0.09, 0.19, 0.33][zone];
    const rev = space ? (authorAmb ? Math.min(baseRev, 0.03) : baseRev) : (t.tone?.rev || 0);
    const stageD = depth && t.type !== 'audio' ? (authorAmb ? Math.min(STAGE_ZONE_DEPTHS[zone], 0.18) : STAGE_ZONE_DEPTHS[zone]) : undefined;
    const kick = r === 'rhythm' && (/kick|grosse.caisse/i.test(t.name+' '+t.inst) ||
      Object.keys(I?.drumNames||{}).length && t.clips.some(c=>c.notes?.some(n=>n.m===35||n.m===36)));
    const manualEq=(t.fx||[]).some(f=>f.on!==false&&!isAutoMixFx(f)&&['peq','eq','meq'].includes(f.type));
    per[t.id] = { vol, pan: Math.round(pan * 100) / 100, rev, target, lufs: m.lufs, capped: requested>gains[t.id]+.5, bank:null, makeup,
      depth: stageD, kick, lowcut: musicalLowcut(r, I, st, kick, manualEq), ride: null, rideMax: 0, rideBars: 0, eq: [] };
  });
  // Windowed energy estimate. Preserve the relative balance with one common trim.
  let highest=0;
  const ids=Object.keys(per);
  // Compare only passages shared with the lead. A quiet melody cannot
  // always reach its target without excessive gain or clipping.
  const leads=ids.filter(id=>roles[id]==='lead');
  const levelAt=(id,w)=>meas.tracks[id].levels?.[w]??meas.tracks[id].lufs;
  if(leads.length)for(const id of ids){
    if(roles[id]==='lead')continue;
    const gaps=[];
    for(let w=0;w<meas.W;w++){
      if(!meas.tracks[id].active?.[w])continue;
      let leadLevel=-Infinity;
      for(const lid of leads)if(meas.tracks[lid].active?.[w]&&levelAt(lid,w)>-55)
        leadLevel=Math.max(leadLevel,levelAt(lid,w)+gains[lid]);
      if(Number.isFinite(leadLevel)&&levelAt(id,w)>-60)
        gaps.push(levelAt(id,w)+gains[id]-leadLevel);
    }
    if(!gaps.length)continue;
    gaps.sort((a,b)=>a-b);
    const gap=gaps[Math.floor((gaps.length-1)*.5)];
    const margin={counter:2,harmony:4,bass:2,rhythm:2,fx:5}[roles[id]]??2;
    const trk=song.tracks.find(t=>t.id===id);
    const maxRed=isImportedTrack(trk,inst(trk?.inst))?4.5:9;
    const reduction=clamp(gap+margin,0,maxRed);
    gains[id]-=reduction;
    per[id].leadReduction=reduction;
    if(gap>9)tips.push((trk?.name||id)+' reste au-dessus de la mélodie. Vérifie le rôle et la vélocité.');
  }
  for(let w=0;w<meas.W;w++){
    let power=0;
    for(const id of ids){
      const m=meas.tracks[id],level=m.levels?.[w]??(m.active?.[w]?m.lufs:-Infinity);
      if(Number.isFinite(level))power+=10**((level+gains[id])/10);
    }
    highest=Math.max(highest,power);
  }
  const trim=Math.max(0,10*Math.log10(highest||1e-12)+(ids.length===1?14:15));
  for(const id of ids){
    const p=per[id];
    gains[id]-=trim;
    p.makeup=Math.max(0,Math.floor(Math.min(p.makeup,gains[id])*10)/10);
    p.vol=Math.max(.001,Math.min(1,10**((gains[id]-p.makeup)/20)));
    gains[id]=20*Math.log10(p.vol)+p.makeup;
  }
  if(trim>.1)tips.push('Marge commune de '+trim.toFixed(1)+' dB pour les passages les plus chargés.');
  meas={...meas,tracks:Object.fromEntries(ids.map(id=>[id,meas.tracks[id]]))};
  if (follow) { const cut = rides(song, roles, meas, gains); for (const [id, c] of Object.entries(cut)) if (per[id]) { per[id].ride = ridePoints(c, meas.winBeats); per[id].rideMax = Math.max(0, ...c); per[id].rideBars = c.filter(v => v > 0).length; } }
  const masks = masking ? findMasking(song, roles, meas, gains) : [];
  for (const mk of masks.slice(0, 12)) { const p = per[mk.victim]; if (!p || p.eq.length >= 3) continue; for (const k of mk.bands) if (p.eq.length < 3 && !p.eq.some(e => e.k === k)) p.eq.push({ k, f: BANDS[k], g: -(mk.share > 0.75 ? 3 : 2.5), q: 1.1, keeper: mk.keeper }); }
  // conseils
  const lead = song.tracks.find(t => per[t.id] && roles[t.id] === 'lead');
  if (masking && lead) {
    const points = melodyMaskPoints(lead);
    for (const mk of masks) if (mk.keeper===lead.id && mk.bands.some(k=>BANDS[k]>=1000&&BANDS[k]<=4000)) {
      const p=per[mk.victim];
      if (p && ['harmony','counter','fx'].includes(roles[mk.victim])) {
        p.dynamicKey={sourceId:lead.id,frequency:2200,depth:2.5};
        p.melodyCut=points;
        p.melodyKeeper=lead.id;
        p.eq=p.eq.filter(e=>e.keeper!==lead.id||e.f<1000||e.f>4000).slice(0,2).map(e=>({...e,g:Math.max(-2.5,e.g)}));
      }
    }
  }
  if(masking) for(const mk of masks) {
    const a=per[mk.victim],b=per[mk.keeper];
    if(!a||!b||!mk.bands.some(k=>BANDS[k]<=125))continue;
    const bass=roles[mk.victim]==='bass'?a:roles[mk.keeper]==='bass'?b:null;
    const kick=a.kick?a:b.kick?b:null;
    if(!bass||!kick||bass.eq.some(e=>e.f===60)||kick.eq.some(e=>e.f===95))continue;
    const p=bass===a?bass:kick;
    p.eq.unshift({f:p===bass?60:95,g:-2,q:1.3,keeper:p===a?mk.keeper:mk.victim});
  }
  if (!lead) tips.push('Aucune mélodie repérée : choisis la piste qui doit passer devant (rôle « Mélodie »). Le suivi par passage en a besoin.');
  Object.entries(per).forEach(([id, p]) => { const t = song.tracks.find(x => x.id === id); if (p.capped) tips.push(`${t.name} reste sous la cible pour éviter un renfort excessif.`); });
  for (const mk of masks) { const a = song.tracks.find(t => t.id === mk.victim), b = song.tracks.find(t => t.id === mk.keeper), sa = a && trackStats(a), sb = b && trackStats(b);
    if (sa && sb && Math.abs(sa.pitch - sb.pitch) < 5 && roles[a.id] === 'harmony' && roles[b.id] !== 'bass') { tips.push(`${a.name} et ${b.name} jouent dans le même registre (${BAND_NAMES[mk.bands[0]]}) : une octave plus haut ou plus bas pour ${a.name} les séparerait mieux qu'un égaliseur.`); break; } }
  const peaks = Object.entries(meas.tracks).filter(([, m]) => m.peak > -1);
  if (peaks.length) tips.push('Certaines pistes saturent presque seules : baisse leurs vélocités les plus fortes, le limiteur aura moins de travail.');
  const kickId=ids.find(id=>per[id].kick);
  for(const id of ids){
    const p=per[id];
    p.protect=p.makeup>0||(meas.tracks[id].peak+gains[id]>-1.5);
    p.keyReverb=roles[id]==='lead'||/voix|vocal/i.test(song.tracks.find(t=>t.id===id)?.name||'');
    if(masking&&roles[id]==='bass'&&kickId){
      p.dynamicKey={sourceId:kickId,frequency:70,depth:3};
      p.eq=p.eq.filter(e=>e.keeper!==kickId||e.f>100);
    }
    if(roles[id]==='bass'&&kickId)p.duck={sourceId:kickId,depthDb:3,release:.12,automatic:true};
  }
  const attackMasks = masking ? findAttackMasking(roles, meas, gains) : [];
  for (const am of attackMasks) {
    const p = per[am.victim];
    if (!p || p.dynamicKey) continue;
    p.dynamicKey = { sourceId: am.keeper, frequency: am.frequency, depth: am.depthDb };
    p.eq = (p.eq || []).slice(0, 2).map(e => ({ ...e, g: Math.max(-2.5, e.g) }));
  }
  return { per, masks, attackMasks, tips, bandNames: BAND_NAMES };
}

export const isAutoMixFx = f => typeof f?.id === 'string' && f.id.startsWith('am_');
export function applyMix(song, per, { eq = true } = {}) {
  const keys=Object.keys(per).filter(id=>per[id].keyReverb);
  if(keys.length&&(!song.reverbDuckDb||song.reverbKeys)){song.reverbKeys=keys;song.reverbDuckDb=2.5;}
  else if(!keys.length&&song.reverbKeys){delete song.reverbKeys;song.reverbDuckDb=0;}
  song.tracks.forEach(t => {
    const p = per[t.id]; if (!p) return;
    t.mixProtect=!!p.protect;
    if(eq&&p.dynamicKey&&(!t.duck||t.duck.automatic))t.dynamicKey={...p.dynamicKey};else delete t.dynamicKey;
    if(!t.duck||t.duck.automatic){if(p.duck)t.duck=p.duck;else delete t.duck;}
    t.vol = p.vol; t.pan = p.pan;
    t.tone = { ...(t.tone || {}), rev: p.rev };
    if (p.depth !== undefined) t.stageDepth = p.depth;
    if (p.ride?.length) t.mixRide = p.ride; else delete t.mixRide;
    if (eq && p.melodyCut?.length) t.mixMelodyCut = p.melodyCut; else delete t.mixMelodyCut;
    // égaliseur du mixage automatique : remplacé à chaque passage, tes effets manuels restent à leur place.
    // 5.5.1 : fusionne avec l'EQ automatique « ip_relief » (Relief & Présence) pour éviter deux PEQ dynamiques empilés.
    const keep = (t.fx || []).filter(f => !isAutoMixFx(f));
    const needsAmEq = p.makeup || (eq && (p.lowcut || p.eq?.length));
    if (needsAmEq && keep.length < 32) {
      const reliefIdx = keep.findIndex(f => f && f.id === 'ip_relief' && f.type === 'peq' && f.on !== false);
      const bands = eq ? (p.eq || []).slice(0, 3) : [];
      const prm = { ...defaultParams('peq'), lowcut: eq ? p.lowcut || 0 : 0, output: p.makeup || 0 };
      if (reliefIdx >= 0 && bands.length <= 1) {
        const rp = keep[reliefIdx].params || {};
        for (const k of ['f1', 'g1', 'q1', 'f2', 'g2', 'q2', 'f3', 'g3', 'q3']) if (rp[k] != null) prm[k] = rp[k];
        if (bands[0]) { prm.f4 = bands[0].f; prm.g4 = bands[0].g; prm.q4 = bands[0].q; }
        keep.splice(reliefIdx, 1);
      } else {
        bands.forEach((e, i) => { prm['f' + (i + 1)] = e.f; prm['g' + (i + 1)] = e.g; prm['q' + (i + 1)] = e.q; });
        if (reliefIdx >= 0) {
          const best = pickPresenceBand(keep[reliefIdx].params || {});
          if (best && !bands.some(e => Math.abs(e.f - best.f) / best.f < 0.25)) {
            prm.f4 = best.f; prm.g4 = best.g; prm.q4 = best.q;
          }
          keep.splice(reliefIdx, 1);
        }
      }
      t.fx = [...keep, { id: uid('am_'), type: 'peq', on: true, params: prm }];
    }
    else t.fx = keep;
  });
}
