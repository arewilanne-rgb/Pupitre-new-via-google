import {matchLevels,monoCheck} from '../mix-check.js';
// 3.28.3 : « Banque seule ou dans le morceau ? » : la piste est rendue deux fois sur ses 4 mesures les plus chargées,
//  A = l'instrument tel que la banque le joue (notes, nuances, boutons et réverbération de la banque ; sans ambiance,
//      effets de piste, réglages fins, scène, console ni mastering) ;
//  B = la même piste avec tout son traitement, comme à l'export.
// Les deux rendus sont mis au même volume (BS.1770) : sinon le plus fort paraît toujours le meilleur. Ils jouent
// ensemble, on bascule de l'un à l'autre sans coupure. Rien n'est modifié dans le projet.
import { h, sheet, toast, haptic } from '../ui.js';
import { state } from '../state.js';
import { inst } from '../instruments.js';
import { sampleMeta } from '../samples.js';
import { renderOffline, setBusParams, setTrackControls, setTrackExternal, ensureAudio, transport } from '../audio.js';
import { songEvents, autoEvents, BEATS_PER_BAR } from './song.js';
import { analyzeBuffer } from './automaster.js';
import { trackPlan } from './ambiances.js';
import { normalizeFx } from '../fx.js';
import { syncBuses, songTimeMap } from './engine.js';

const RAW = 'ab_raw';
const NAMES = { reverb: 'réverbération', spaceverb: 'réverbération Studio', shimmer: 'réverbération scintillante', abyss: 'espace infini', delay: 'delay', echo: 'écho à bande', studiodelay: 'delay Studio', comp: 'compresseur', studiocomp: 'compresseur Studio', glue: 'colle', mbcomp: 'compresseur multibande', eq: 'égaliseur', peq: 'égaliseur', meq: 'égaliseur', exciter: 'exciteur', imager: 'largeur stéréo', mlimit: 'limiteur', limiter: 'limiteur', tape: 'bande', drive: 'saturation', chorus: 'chorus', gate: 'découpe rythmique' };

// 4 mesures où la piste joue le plus
function busiest(song, t) {
  const B = BEATS_PER_BAR, bars = Math.max(1, song.bars || 1), count = new Array(bars).fill(0);
  for (const c of t.clips || []) for (const n of c.notes || []) { if (n.t >= c.len) continue; const b = Math.floor((c.start + n.t) / B); if (b >= 0 && b < bars) count[b] += 1 + Math.min(2, n.d); }
  const w = Math.min(4, bars); let best = 0, sum = 0, top = -1;
  for (let b = 0; b < bars; b++) { sum += count[b]; if (b >= w) sum -= count[b - w]; if (b >= w - 1 && sum > top) { top = sum; best = b - w + 1; } }
  return { from: best * B, to: (best + w) * B, empty: top <= 0 };
}
// Ce que le traitement ajoute à cette piste, en mots
export function processingOf(song, t, project = state.project) {
  const out = [], plan = trackPlan(song, t, BEATS_PER_BAR);
  if (plan.shape) out.push('ambiance « ' + (t.presetName || t.preset || 'de la piste') + ' »' + (plan.shape.spaces?.length ? ' avec sa salle' : ''));
  const tone = t.tone || {};
  if ((tone.rev || 0) > 0.01) out.push('envoi de réverbération des réglages fins (' + Math.round(tone.rev * 100) + ' %)');
  if ((tone.dly || 0) > 0.01) out.push('envoi d’écho (' + Math.round(tone.dly * 100) + ' %)');
  if (['low', 'mid', 'high'].some(k => Math.abs(tone[k] || 0) > 0.5) || (tone.drive || 0) > 0.01) out.push('égalisation ou saturation des réglages fins');
  const fx = (t.fx || []).filter(f => f.on !== false);
  if (fx.length) out.push('effets de piste : ' + fx.map(f => NAMES[f.type] || f.type).join(', '));
  const c = normalizeFx(project.fx || null), parts = [];
  if (c.reverb?.on !== false && (c.reverb?.mix || 0) > 0.02) parts.push('salle ' + Math.round(c.reverb.mix * 100) + ' %');
  if (c.chorus?.on && (c.chorus.mix || 0) > 0.02) parts.push('chorus ' + Math.round(c.chorus.mix * 100) + ' %');
  if (c.drive?.on && (c.drive.amount || 0) > 0.02) parts.push('saturation ' + Math.round(c.drive.amount * 100) + ' %');
  if (c.comp?.on && (c.comp.amount || 0) > 0.05) parts.push('compression ' + Math.round(c.comp.amount * 100) + ' %');
  if (c.delay?.on && (c.delay.mix || 0) > 0.02) parts.push('écho ' + Math.round(c.delay.mix * 100) + ' %');
  if (c.eq?.on && ['low', 'mid', 'high'].some(k => Math.abs(c.eq[k] || 0) > 0.5)) parts.push('égaliseur');
  if (parts.length) out.push('console du morceau : ' + parts.join(', '));
  const m = song.mastering, mf = m && m.on !== false ? (m.fx || []).filter(f => f.on !== false) : [];
  if (mf.length) out.push('mastering : ' + mf.map(f => NAMES[f.type] || f.type).join(', '));
  return out;
}
// Les deux rendus (Float32), mis au même volume intégré
export async function renderComparison(song, trackId, bpm, opts = {}) {
  const t = song.tracks.find(x => x.id === trackId); if (!t) throw Error('Piste introuvable');
  const B = BEATS_PER_BAR;
  let win;
  if (Number.isFinite(opts.from) && Number.isFinite(opts.to) && opts.to > opts.from) {
    win = { from: opts.from, to: opts.to, empty: false };
  } else if (Number.isFinite(opts.fromBar) && Number.isFinite(opts.toBar) && opts.toBar >= opts.fromBar) {
    win = { from: Math.max(0, opts.fromBar - 1) * B, to: Math.max(opts.fromBar, opts.toBar) * B, empty: false };
  } else {
    win = busiest(song, t);
  }
  if (win.empty) throw Error('Cette piste n’a pas encore de notes');
  const shift = e => ({ ...e, beat: e.beat - win.from });
  const tMap = songTimeMap(song, bpm, win.from);
  // B : la piste seule, avec tout son traitement, ses gestes d'automation et le tempo réel
  const singleB = { ...song, tracks: [t] };
  const evB = songEvents(singleB, win).map(shift).concat(autoEvents(singleB, win.from, win.to));
  if (!evB.length) throw Error('Aucune note dans le passage choisi');
  setBusParams(t.id, { gain: 1, pan: t.pan || 0 });
  let Bbuf; try { Bbuf = await renderOffline(evB, bpm, win.to - win.from, 44100, tMap, { tailSeconds: 2.5 }); } finally { syncBuses(song); } // fader de la piste rétabli
  // A : témoin sec sans ambiance, sans effets, sans réglages fins et Émotion neutralisée
  const copy = {
    ...t, id: RAW, fx: [], tone: null, preset: null, presetName: null, ax: null, int: 1, trim: 0,
    live: t.live ? { ...t.live, emotion: 0, emotionBypass: true, frisson: false } : undefined,
    auto: Object.fromEntries(Object.entries(t.auto || {}).filter(([k]) => ['vol', 'mod', 'expr'].includes(k))),
  };
  const singleA = { ...song, sections: (song.sections || []).map(s => ({ ...s, amb: undefined })), tracks: [copy] };
  const evA = songEvents(singleA, win).map(shift);
  setBusParams(RAW, { gain: 1, pan: t.pan || 0 });
  setTrackControls(RAW, t.instCtl?.inst === t.inst ? t.instCtl.v || null : null);
  setTrackExternal(RAW, t.inst, t.external || {});
  const A = await renderOffline(evA, bpm, win.to - win.from, 44100, tMap, { mastering: [], raw: true, console: false, tailSeconds: 2.5 });
  const a=analyzeBuffer(A),b=analyzeBuffer(Bbuf);
  return { A, B: Bbuf, ...matchLevels(a,b),monoA:monoCheck(A),monoB:monoCheck(Bbuf), louder: +(b.lufs - a.lufs).toFixed(1), from: win.from, to: win.to, eventsA: evA.length, eventsB: evB.length };
}

export function openCompare(trackId) {
  const song = state.project.song, t = song.tracks.find(x => x.id === trackId);
  if (!t || t.type === 'audio') { toast('Choisis une piste d’instrument'); return; }
  const I = inst(t.inst);
  let player = null, which = 'A', result = null, closed = false;
  const stop = () => { if (!player) return; for (const s of player.srcs) try { s.stop(); } catch (_) {} player = null; };
  sheet('Banque seule ou dans le morceau ?', (body) => {
    const status = h('p', { class: 'fine', role: 'status' }, 'Calcul des deux versions…'), pick = h('div', { class: 'row-gap wrap' }), info = h('div');
    const mark = () => { for (const b of pick.querySelectorAll('button[data-k]')) b.classList.toggle('on', b.dataset.k === which); };
    const choose = k => {
      haptic('select'); which = k; mark(); if (!player) return;
      const c = ensureAudio(), now = c.currentTime;
      player.ga.gain.setTargetAtTime(k === 'A' ? result.ga : 0, now, 0.015); player.gb.gain.setTargetAtTime(k === 'B' ? result.gb : 0, now, 0.015);
    };
    const play = () => {
      if (!result) return; if (transport.playing) { toast('Arrête la lecture du morceau'); return; }
      stop(); const c = ensureAudio(); c.resume?.();
      const mk = (buf, g0) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = g0; s.connect(g); g.connect(c.destination); return { s, g }; };
      const a = mk(result.A, which === 'A' ? result.ga : 0), b = mk(result.B, which === 'B' ? result.gb : 0), at = c.currentTime + 0.08;
      a.s.start(at); b.s.start(at); player = { srcs: [a.s, b.s], ga: a.g, gb: b.g };
    };
    pick.append(
      h('button', { class: 'btn', 'data-k': 'A', onclick: () => choose('A') }, 'A · Banque seule'),
      h('button', { class: 'btn', 'data-k': 'B', onclick: () => choose('B') }, 'B · Dans le morceau'),
      h('button', { class: 'btn primary', onclick: play }, 'Écouter en boucle'),
      h('button', { class: 'btn ghost', onclick: stop }, 'Arrêter'));
    const defaultWin = busiest(song, t);
    const maxBars = Math.max(1, song.bars || 4);
    const fromIn = h('input', { type: 'number', min: 1, max: maxBars, value: Math.floor(defaultWin.from / BEATS_PER_BAR) + 1, style: 'width:58px', 'aria-label': 'Mesure de début' });
    const toIn = h('input', { type: 'number', min: 1, max: maxBars, value: Math.max(1, Math.round(defaultWin.to / BEATS_PER_BAR)), style: 'width:58px', 'aria-label': 'Mesure de fin' });
    const rangeRow = h('div', { class: 'row-gap wrap', style: 'align-items:center' },
      h('span', { class: 'fine' }, 'Passage : mesures'), fromIn, h('span', { class: 'fine' }, 'à'), toIn,
      h('button', { class: 'btn small', onclick: () => go({ fromBar: Number(fromIn.value), toBar: Number(toIn.value) }) }, 'Recalculer'));
    mark();
    body.append(h('p', { class: 'sheet-text' }, h('b', {}, t.name), ' · ', I?.nom || ''),
      h('p', { class: 'fine' }, 'A : l’instrument tel que la banque le joue (Émotion neutralisée, sans ambiance ni effets). B : la même piste avec tout ce que le morceau lui ajoute, gestes et tempo compris. Les deux sont au même volume.'),
      rangeRow, status, pick, info);
    const go = async (rangeOpts = {}) => {
      try {
        stop(); info.innerHTML = ''; status.textContent = 'Calcul des deux versions…';
        if (transport.playing) throw Error('Arrête la lecture du morceau, puis rouvre la comparaison');
        result = await renderComparison(song, trackId, state.project.bpm, rangeOpts); if (closed) return;
        fromIn.value = Math.floor(result.from / BEATS_PER_BAR) + 1;
        toIn.value = Math.max(1, Math.round(result.to / BEATS_PER_BAR));
        status.textContent = `Mesures ${fromIn.value} à ${toIn.value} · B était ${Math.abs(result.louder).toFixed(1).replace('.', ',')} dB ${result.louder >= 0 ? 'plus fort' : 'moins fort'} que A avant égalisation.`;
        const report=(name,m)=>name+' · '+m.change.toFixed(1)+' dB en mono'+(m.warning?' · risque d’annulation'+(m.worst< -6?' vers '+m.at.toFixed(1)+' s':''):'');
        info.append(h('p',{class:'sheet-label'},'Contrôle mono et niveau d’écoute'),
          h('p',{class:'fine'},'Niveau commun estimé '+result.target.toFixed(1)+' LUFS · écart calculé '+result.delta.toFixed(2)+' dB'),
          h('p',{class:'fine'},report('A',result.monoA)),h('p',{class:'fine'},report('B',result.monoB)));
        const proc = processingOf(song, t), meta = sampleMeta(I?.sample);
        info.append(h('p', { class: 'sheet-label' }, 'Ce que le morceau ajoute à cette piste'),
          proc.length ? h('ul', { class: 'fine' }, ...proc.map(x => h('li', {}, x))) : h('p', { class: 'fine' }, 'Rien : la piste joue déjà la banque presque telle quelle.'),
          h('p', { class: 'sheet-label' }, 'Comment lire le résultat'),
          h('p', { class: 'fine' }, 'Si A te plaît et B déçoit : c’est le traitement qui abîme le son. Retire ce qui est listé, une chose à la fois (la console du morceau et le mastering touchent toutes les pistes). Si A déçoit déjà, vérifie les prises et la compatibilité des commandes dans Banques › Régler.' + (meta?.mapped ? '' : ' Cet instrument est un son fourni par Pupitre.')));
        play();
      } catch (e) { if (!closed) status.textContent = e.message || 'Comparaison impossible'; }
    };
    go();
  }, { onClose: () => { closed = true; stop(); } });
}
