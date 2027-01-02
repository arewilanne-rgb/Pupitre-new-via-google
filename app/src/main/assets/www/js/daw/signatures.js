// 5.7.0 : Signatures artistiques globales du morceau.
// Applique en un clic un profil cohérent (salle partagée, émotion globale, profondeur de scène et mastering).
// Ce module reste 100 % importable sans DOM (Node) : l'UI est chargée dynamiquement dans openSignatureSheet().
import { MASTER_PRESETS } from './automaster.js';
import { defaultParams } from '../fxrack.js';
import { effectPresets } from '../fx-presets.js';
import { uid } from './song.js';

const mkFx = (type, p = {}) => ({ id: uid('fx'), type, on: true, params: { ...defaultParams(type), ...p } });

function roomFromPreset(presetId, fallbackName, extra = {}) {
  const found = effectPresets('spaceverb').find(x => x.id === presetId);
  const base = found ? { ...found.params } : { ...defaultParams('spaceverb') };
  delete base.mix;
  return {
    preset: presetId,
    name: found ? found.name : fallbackName,
    params: { ...base, ...extra },
  };
}

// Chaînes de secours si un preset n'est pas encore présent dans MASTER_PRESETS (automaster.js).
// Respectent toutes l'invariant glue.params.threshold > -8 dBFS.
const FALLBACK_MASTER_CHAINS = {
  neoclassique_velours: () => [
    mkFx('meq', { cut: 22, low: 0.8, mud: -1.0, presence: -0.2, air: 1.0, tilt: -0.4 }),
    mkFx('tape', { mode: 'bande', drive: 0.16, warmth: 0.45, mix: 0.5 }),
    mkFx('glue', { threshold: -7.0, ratio: '1,5:1', attack: '30 ms', release: '0,6 s', makeup: 0, mix: 0.6 }),
    mkFx('mlimit', { gain: 2.5, ceiling: -1.2, release: 'lent' }),
  ],
  onirique_soie: () => [
    mkFx('meq', { cut: 24, low: 0.5, mud: -0.8, presence: 0.2, air: 1.6, tilt: 0.2 }),
    mkFx('glue', { threshold: -7.2, ratio: '1,5:1', attack: '30 ms', release: '1,2 s', makeup: 0.5, mix: 0.55 }),
    mkFx('imager', { width: 1.14, mono: 140 }),
    mkFx('mlimit', { gain: 2.5, ceiling: -1.2, release: 'lent' }),
  ],
  equilibre: () => [
    mkFx('meq', { cut: 24, mud: -0.6, air: 0.9 }),
    mkFx('glue', { threshold: -7.5, ratio: '1,5:1', attack: '30 ms', release: '0,6 s', makeup: 0.5, mix: 0.65 }),
    mkFx('imager', { width: 1.05, mono: 110 }),
    mkFx('mlimit', { gain: 3.0, ceiling: -1.0, release: 'lent' }),
  ],
  doux: () => [
    mkFx('meq', { cut: 26, mud: -0.8, presence: 0.4, air: 1.2 }),
    mkFx('glue', { threshold: -7.5, ratio: '1,5:1', attack: '30 ms', release: '0,3 s', makeup: 0.5, mix: 0.7 }),
    mkFx('imager', { width: 1.08, mono: 120 }),
    mkFx('mlimit', { gain: 3.5, ceiling: -1.0, release: 'auto' }),
  ],
};

function resolveMasterChain(masterPresetId) {
  const existing = MASTER_PRESETS.find(p => p.id === masterPresetId);
  if (existing) return { preset: existing.id, fx: existing.chain() };
  if (FALLBACK_MASTER_CHAINS[masterPresetId]) return { preset: masterPresetId, fx: FALLBACK_MASTER_CHAINS[masterPresetId]() };
  const fb = MASTER_PRESETS.find(p => p.id === 'cinema_emotion' || p.id === 'orchestre') || MASTER_PRESETS[0];
  return { preset: fb ? fb.id : '', fx: fb ? fb.chain() : [] };
}

export const SONG_SIGNATURES = [
  {
    id: 'cinema_symphonique',
    name: 'Cinéma Symphonique',
    desc: 'Scoring stage chaleureuse (1,75 s), émotion nuancée et grande dynamique orchestrale.',
    sendRoom: roomFromPreset('scoring-stage', 'Scoring stage (salle chaude)'),
    emotionGlobal: 0.55,
    masterPreset: 'cinema_emotion',
    targetLufs: -18,
    stageDepthScale: 1.0,
  },
  {
    id: 'neoclassique_intime',
    name: 'Néo-classique Intime',
    desc: 'Chambre boisée proche (0,85 s), grain velours sur bande et scène rapprochée.',
    sendRoom: roomFromPreset('wood-chamber', 'Chambre boisée intime'),
    emotionGlobal: 0.42,
    masterPreset: 'neoclassique_velours',
    targetLufs: -18,
    stageDepthScale: 0.6,
  },
  {
    id: 'epique_trailer',
    name: 'Épique / Bande-annonce',
    desc: 'Longue queue cinéma (3,4 s), émotion intense et impact large calibré pour le streaming.',
    sendRoom: roomFromPreset('cinema-tail', 'Queue cinéma orchestrale'),
    emotionGlobal: 0.72,
    masterPreset: 'cinema_emotion',
    targetLufs: -14,
    stageDepthScale: 1.15,
  },
  {
    id: 'onirique_ambient',
    name: 'Onirique / Ambient',
    desc: 'Cathédrale claire et ample (4,6 s), soie stéréo éthérée et grande profondeur de scène.',
    sendRoom: roomFromPreset('cathedral-lush', 'Cathédrale claire'),
    emotionGlobal: 0.68,
    masterPreset: 'onirique_soie',
    targetLufs: -18,
    stageDepthScale: 1.25,
  },
  {
    id: 'concert_acoustique',
    name: 'Concert Acoustique',
    desc: 'Salle mesurée St Paul’s Concert Hall (2,1 s), rendu naturel et fidèle au concert.',
    sendRoom: roomFromPreset('scoring-stage', 'St Paul’s Concert Hall', {
      irSource: 'stpauls',
      model: 'salle',
      decay: 2.1,
      pre: 22,
      lowcut: 160,
      highcut: 9500,
      width: 1.15,
      duck: 2,
    }),
    emotionGlobal: 0.25,
    masterPreset: 'equilibre',
    targetLufs: -18,
    stageDepthScale: 1.0,
  },
  {
    id: 'studio_moderne',
    name: 'Studio Moderne',
    desc: 'Plaque soyeuse EMT (2,2 s), présence nette et finition équilibrée à −14 LUFS.',
    sendRoom: roomFromPreset('emt-plate', 'Plaque soyeuse (EMT)'),
    emotionGlobal: 0.35,
    masterPreset: 'doux',
    targetLufs: -14,
    stageDepthScale: 0.75,
  },
];

// Corrige le libellé de la salle mesurée St Paul's
const _concert = SONG_SIGNATURES.find(s => s.id === 'concert_acoustique');
if (_concert) {
  _concert.sendRoom.preset = 'stpauls';
  _concert.sendRoom.name = 'St Paul’s Concert Hall';
}

export function songSignatureLabel(song) {
  const id = song && song.signature;
  if (!id) return 'Signature';
  const sig = SONG_SIGNATURES.find(s => s.id === id);
  return sig ? sig.name : 'Signature';
}

export function applySongSignature(song, signatureId) {
  if (!song || typeof song !== 'object') return null;
  if (!signatureId || signatureId === 'reset') {
    song.signature = null;
    song.sendRoom = null;
    song.emotionGlobal = 0;
    song.stageDepthScale = 1.0;
    song.mastering = { on: false, preset: '', target: -14, fx: [] };
    return null;
  }
  const sig = SONG_SIGNATURES.find(s => s.id === signatureId);
  if (!sig) return null;
  const master = resolveMasterChain(sig.masterPreset);
  song.signature = sig.id;
  song.sendRoom = JSON.parse(JSON.stringify(sig.sendRoom));
  song.emotionGlobal = sig.emotionGlobal;
  song.stageDepthScale = sig.stageDepthScale;
  song.mastering = {
    on: true,
    preset: master.preset,
    target: sig.targetLufs,
    fx: JSON.parse(JSON.stringify(master.fx)),
  };
  return sig;
}

export function openSignatureSheet({ onApplied = () => {} } = {}) {
  return Promise.all([
    import('../ui.js'),
    import('../state.js'),
    import('../audio.js'),
    import('../fx-studio.js'),
  ]).then(([{ h, sheet, haptic, toast }, { state, update }, { ensureAudio, setSendRoom, setMastering }, { prepareStudioReverb }]) => {
    sheet('Signature du morceau', (body, close) => {
      const draw = () => {
        body.innerHTML = '';
        const song = state.project.song;
        const cur = song.signature || null;
        body.append(h('p', { class: 'sheet-text' }, 'Choisis une direction artistique globale en un clic : salle partagée, émotion globale, profondeur de scène et chaîne de mastering s’accordent automatiquement. Tes pistes et tes notes ne sont pas modifiées.'));
        body.append(h('div', { class: 'fx-add-grid' }, SONG_SIGNATURES.map(sig => h('button', {
          class: 'fx-add recipe' + (cur === sig.id ? ' on' : ''),
          'aria-pressed': String(cur === sig.id),
          onclick: async () => {
            haptic('select');
            try { await prepareStudioReverb(ensureAudio(), sig.sendRoom.params); } catch (_) { /* calculée à la volée ou fallback */ }
            let applied = null;
            update(pr => { applied = applySongSignature(pr.song, sig.id); });
            if (applied) {
              void setSendRoom(applied.sendRoom.params);
              setMastering(state.project.song.mastering);
              toast(`Signature « ${applied.name} » appliquée`, 'gold');
              onApplied(applied);
            }
            draw();
          },
        },
        h('b', {}, sig.name),
        h('small', {}, sig.desc),
        h('small', { class: 'mono fine' }, `${sig.sendRoom.name} · Émotion ${Math.round(sig.emotionGlobal * 100)} % · ${sig.targetLufs} LUFS · Scène ${Math.round(sig.stageDepthScale * 100)} %`)))));
        body.append(h('div', { class: 'row-end' },
          cur ? h('button', {
            class: 'btn ghost',
            onclick: () => {
              haptic('tap');
              update(pr => { applySongSignature(pr.song, null); });
              void setSendRoom(null);
              setMastering(state.project.song.mastering);
              toast('Signature réinitialisée');
              onApplied(null);
              draw();
            },
          }, 'Réinitialiser la signature') : null,
          h('button', { class: 'btn', onclick: close }, 'Fermer')));
      };
      draw();
    });
  });
}
