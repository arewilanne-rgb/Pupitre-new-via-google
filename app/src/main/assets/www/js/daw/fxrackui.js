import {effectPresets,presetGroups,targetsOf} from '../fx-presets.js';
import {inst} from '../instruments.js';
import {studioMeter,prepareStudioReverb} from '../fx-studio.js';
import {peqView} from './fx-eq-view.js';
// Feuille « Effets » d'une piste ou du master : effets empilables (delay, écho, chorus…), réglables en direct.
import { h, svg, ICONS, haptic, toast, sheet, seg } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { EFFECTS, defaultParams } from '../fxrack.js';
import { setTrackFx, setMasterFx, audioCtx, ensureAudio, nativeGraphInfo, transport } from '../audio.js';
import { uid } from './song.js';

// Recettes : plusieurs effets d'un coup
const RECIPES = [
  { nom: 'Écho de canyon', aide: 'Écho à bande lointain, western', fx: [['echo', { time: 420, fb: 0.55, wow: 0.3, tone: 2200, mix: 0.35 }], ['reverb', { size: 3.5, mix: 0.25 }]] },
  { nom: 'Delay de film', aide: 'Répétitions pointées et grande salle', fx: [['delay', { div: '1/8.', fb: 0.42, mix: 0.28 }], ['reverb', { size: 3, tone: 0.6, mix: 0.3 }]] },
  { nom: 'Espace infini', aide: 'Nappe qui flotte sans fin', fx: [['chorus', { rate: 0.3, depth: 0.6, mix: 0.4 }], ['delay', { div: '1/4.', fb: 0.6, mix: 0.3 }], ['reverb', { size: 7, tone: 0.7, mix: 0.55 }]] },
  { nom: 'Vieille radio', aide: 'Son étroit, grésillant', fx: [['autofilter', { type: 'passe-bande', freq: 1400, depth: 0, q: 1.5 }], ['lofi', { bits: 8, tone: 3500, mix: 0.6 }], ['drive', { amount: 0.35, mix: 0.8 }]] },
  { nom: 'Rêve qui ondule', aide: 'Phaser lent et écho doux', fx: [['phaser', { rate: 0.15, depth: 0.8, mix: 0.5 }], ['echo', { time: 520, fb: 0.4, mix: 0.25 }]] },
  { nom: 'Pulsation', aide: 'Trémolo calé sur le tempo', fx: [['tremolo', { div: '1/8', depth: 0.8 }]] },
  { nom: 'Guitare crunch', aide: 'Rock classique : ampli qui commence à saturer', fx: [['amp', { model: 'crunch', gain: 0.55, bass: 2, mid: 1, treble: 2 }], ['reverb', { size: 1.2, mix: 0.15 }]] },
  { nom: 'Solo de guitare', aide: 'Lead saturé, écho pointé et salle', fx: [['amp', { model: 'lead', gain: 0.75, mid: 3, treble: 2 }], ['delay', { div: '1/8.', fb: 0.35, mix: 0.22 }], ['reverb', { size: 2.2, mix: 0.2 }]] },
  { nom: 'Mur de guitares', aide: 'Métal épais et large, pour les riffs', fx: [['amp', { model: 'métal', gain: 0.8, bass: 4, mid: -2, treble: 3 }], ['widener', { width: 0.85 }], ['eq', { cut: 90 }]] },
  { nom: 'Basse grasse', aide: 'Fuzz épaisse et compressée', fx: [['fuzz', { fuzz: 0.45, tone: 1800, mix: 0.6 }], ['comp', { threshold: -24, ratio: 5 }]] },
  { nom: 'Wah funky', aide: 'Wah-wah en doubles croches sur un son clair', fx: [['wah', { div: '1/16', q: 7 }], ['amp', { model: 'clair', gain: 0.4 }]] },
  { nom: 'Batterie qui claque', aide: 'Compresseur, égaliseur et limiteur', fx: [['comp', { threshold: -20, ratio: 4, makeup: 2 }], ['eq', { low: 3, lowmid: -3, himid: 2, high: 3 }], ['limiter', { drive: 3, ceiling: -1 }]] },
  // 3.26.25 : recettes de cordes : égaliseur (moins de boue vers 300 Hz, moins de colophane vers 3 kHz) + salle + halo
  { nom: 'Cordes épiques', aide: 'Grande salle de musique de film : ampleur, largeur et un halo qui prolonge les accords', fx: [['peq', { f2: 300, g2: -2, q2: 1, f3: 3200, g3: -1, q3: 1.2, f4: 9000, g4: 1, q4: 0.7, lowcut: 35 }], ['spaceverb', { model: 'salle', decay: 3.6, pre: 38, early: 0.45, diffusion: 0.88, lowDecay: 0.75, highDecay: 0.62, lowcut: 200, highcut: 8500, mod: 0.18, width: 1.25, mix: 0.3, duck: 2, duckRelease: 450 }], ['abyss', { mode: 'nébuleuse', size: 1.2, decay: 9, density: 0.85, mod: 0.3, rate: 0.25, tone: 6500, lowcut: 250, pre: 60, width: 1, mix: 0.12 }]] },
  { nom: 'Cordes émotion', aide: 'Chaud et proche, avec une salle qui porte les longues notes : adagio, thème intime', fx: [['peq', { f1: 180, g1: 1, q1: 0.8, f2: 400, g2: -1.5, q2: 1, f3: 3000, g3: -1.5, q3: 1, lowcut: 35 }], ['spaceverb', { model: 'salle', decay: 2.8, pre: 28, early: 0.35, diffusion: 0.85, lowDecay: 0.85, highDecay: 0.55, lowcut: 160, highcut: 7500, mod: 0.22, width: 1.1, mix: 0.27, duck: 1 }]] },
  { nom: 'Adagio infini', aide: 'Cathédrale et halo sans fin : cordes lentes, final bouleversant', fx: [['peq', { f2: 320, g2: -2, q2: 1, f3: 3000, g3: -1.5, q3: 1, lowcut: 40 }], ['spaceverb', { model: 'ambiante', decay: 6.5, pre: 45, early: 0.25, diffusion: 0.95, lowDecay: 0.7, highDecay: 0.55, lowcut: 220, highcut: 7000, mod: 0.3, width: 1.3, mix: 0.34, duck: 1.5, duckRelease: 700 }], ['abyss', { mode: 'galaxie', decay: 14, density: 0.8, mod: 0.4, rate: 0.2, tone: 6000, lowcut: 280, pre: 80, width: 1, mix: 0.14 }]] },
  { nom: 'Ostinato épique', aide: 'Cordes rapides et percussives qui restent nettes dans une grande salle', fx: [['peq', { f2: 280, g2: -2.5, q2: 1, f3: 2500, g3: 1, q3: 0.9, lowcut: 45 }], ['spaceverb', { model: 'salle', decay: 2.2, pre: 22, early: 0.55, diffusion: 0.8, lowDecay: 0.7, highDecay: 0.65, lowcut: 250, highcut: 9000, mod: 0.12, width: 1.15, mix: 0.24, duck: 4, duckRelease: 250 }]] },
  // 3.26.27 : écho et salle ensemble, l'écho avant la salle : les répétitions baignent dans la même pièce que la note
  { nom: 'Mélodie épique', aide: 'Cor, trompette ou violons à l\'unisson : un écho pointé large qui remplit les silences, dans une grande salle', fx: [['studiodelay', { div: '1/4.', pattern: 'ping-pong', fb: 0.38, mix: 0.2, duck: 8, duckRelease: 500, lowcut: 300, highcut: 5000, diffusion: 0.35, mod: 0.15 }], ['spaceverb', { model: 'salle', decay: 3.6, pre: 38, early: 0.45, diffusion: 0.88, lowDecay: 0.75, highDecay: 0.62, lowcut: 200, highcut: 8500, mod: 0.18, width: 1.25, mix: 0.26, duck: 2, duckRelease: 450 }]] },
  { nom: 'Solo émotion', aide: 'Violon, violoncelle ou piano seul : des échos sombres qui ondulent et ne reviennent qu\'entre les phrases', fx: [['studiodelay', { div: '1/4', pattern: 'ping-pong', fb: 0.42, mix: 0.18, duck: 10, duckRelease: 600, lowcut: 250, highcut: 3800, diffusion: 0.5, mod: 0.25 }], ['spaceverb', { model: 'plaque', decay: 2.4, pre: 40, early: 0.3, diffusion: 0.8, lowDecay: 0.8, highDecay: 0.55, lowcut: 180, highcut: 7500, mod: 0.2, width: 1.1, mix: 0.24, duck: 3, duckRelease: 400 }]] },
  { nom: 'Espace cosmique', aide: 'Réverbération immense et modulée qui s’étire sans fin : nappes, ambient, film', fx: [['abyss', { mode: 'galaxie', decay: 20, density: 0.7, mod: 0.6, rate: 0.3, tone: 7000, pre: 40, mix: 0.4 }]] },
  { nom: 'Écho dans le vide', aide: 'Échos qui se fondent en une traîne lointaine', fx: [['abyss', { mode: 'écho cosmique', decay: 8, density: 0.3, mod: 0.35, tone: 6000, mix: 0.32 }]] },
  { nom: 'Nappe céleste', aide: 'Salle scintillante à l\'octave, pour harpe, piano, célesta ou chœur', fx: [['shimmer', { size: 6.5, shimmer: 0.5, mix: 0.45 }]] },
  { nom: 'Cordes hachées', aide: 'Ostinato de film : la nappe pulse en doubles croches', fx: [['gate', { pattern: 'galop', depth: 0.9, smooth: 6, len: 0.75 }], ['reverb', { size: 2.2, mix: 0.2 }]] },
  { nom: 'Percussions qui claquent', aide: 'Timbales et taikos plus nets, sans queue boueuse', fx: [['transient', { attack: 0.55, sustain: -0.3 }], ['comp', { threshold: -18, ratio: 3, makeup: 1 }]] },
  { nom: 'Robot', aide: 'Modulateur en anneau métallique', fx: [['ringmod', { freq: 90, mix: 0.7 }], ['lofi', { bits: 8, mix: 0.4 }]] },
];
// 3.29.26 : chaînes complètes par instrument, faites des presets de chaque effet (même réglages, même noms)
const chain=list=>list.map(([type,id])=>{const p=effectPresets(type).find(x=>x.id===id);if(!p)throw Error('Preset absent : '+type+'/'+id);return [type,p.params];});
const INST_RECIPES=[
  // Piano (4)
  { nom: 'Piano néo-classique', for: 'piano', aide: 'Feutré, présent, échos suspendus et salle douce : thème lent à la Max Richter', fx: chain([['peq','piano-felt'],['studiocomp','piano-felt'],['studiodelay','piano-ambient'],['spaceverb','piano-neoclassic']]) },
  { nom: 'Piano intime', for: 'piano', aide: 'Tout près du piano, dans une petite pièce chaleureuse', fx: chain([['peq','piano-clarity'],['transient','piano-soft'],['spaceverb','piano-intimate']]) },
  { nom: 'Piano souvenir', for: 'piano', aide: 'Bande usée, léger flottement, brume : un souvenir qui revient', fx: chain([['tape','piano'],['vibrato','piano-detuned'],['echo','piano-tape'],['abyss','piano-haze']]) },
  { nom: 'Piano de concert', for: 'piano', aide: 'EQ clair, chaleur lampe subtile, compression souple et grande salle de concert', fx: chain([['peq','piano-clarity'],['tape','piano-tube'],['studiocomp','piano-concert'],['spaceverb','piano-concert']]) },
  // Violons (3)
  { nom: 'Violon solo lyrique', for: 'violons', aide: 'Soyeux, présent, des échos qui chantent entre les phrases', fx: chain([['peq','violins-silk'],['studiocomp','violin-solo'],['studiodelay','violin-solo'],['spaceverb','strings-solo']]) },
  { nom: 'Violons de cinéma', for: 'violons', aide: 'Pupitre large et soyeux sur bande lampe dans une salle de scoring', fx: chain([['peq','violins-silk'],['tape','violins-silk-tape'],['studiocomp','violins-section'],['spaceverb','violins-section']]) },
  { nom: 'Violons spiccato nets', for: 'violons', aide: 'Attaque d’archet ciselée, écho rebondi discret et chambre boisée', fx: chain([['peq','violins-silk'],['transient','strings-bow'],['studiodelay','violins-spiccato'],['spaceverb','wood-chamber']]) },
  // Violoncelles (3)
  { nom: 'Violoncelle intime', for: 'violoncelles', aide: 'Chaleureux et tenu, un écho lointain à la fin des phrases', fx: chain([['peq','cello-warm'],['studiocomp','cello'],['studiodelay','cello-lament'],['spaceverb','strings-cello']]) },
  { nom: 'Violoncelle solo noble', for: 'violoncelles', aide: 'Timbre chantant, harmoniques lampe et espace de scoring chaleureux', fx: chain([['peq','cello-solo'],['tape','cello-tube'],['studiocomp','cello'],['spaceverb','scoring-stage']]) },
  { nom: 'Violoncelle profond', for: 'violoncelles', aide: 'Assise grave, grain expressif discret et longue queue cinématographique', fx: chain([['peq','cello-warm'],['drive','cello-grit'],['studiocomp','cello'],['spaceverb','cinema-tail']]) },
  // Cordes (3)
  { nom: 'Cordes de scoring', for: 'cordes', aide: 'Ensemble propre, colle analogique douce et salle de musique de film', fx: chain([['peq','strings-orchestra'],['tape','strings'],['studiocomp','strings-glue'],['spaceverb','scoring-stage']]) },
  { nom: 'Cordes de chambre', for: 'cordes', aide: 'Proximité boisée et dynamique vivante pour quatuors et petites formations', fx: chain([['peq','strings-orchestra'],['studiocomp','strings-glue'],['spaceverb','strings-chamber']]) },
  { nom: 'Cordes larges épiques', for: 'cordes', aide: 'Largeur cinéma, lampe soyeuse, écho discret et queue orchestrale ample', fx: chain([['peq','strings'],['tape','cinema-silk'],['studiodelay','strings-cinema'],['spaceverb','cinema-tail']]) },
  // Bois (3)
  { nom: 'Bois pastoraux', for: 'bois', aide: 'Flûte, hautbois ou clarinette dans une salle claire, avec un écho discret', fx: chain([['peq','woodwinds'],['studiodelay','woodwind-pastoral'],['spaceverb','woodwinds']]) },
  { nom: 'Flûte solo aérienne', for: 'bois', aide: 'Présence douce, tenue régulière, écho stéréo léger et plaque aérée', fx: chain([['peq','woodwinds'],['studiocomp','woodwinds'],['studiodelay','flute-air'],['spaceverb','flute-solo']]) },
  { nom: 'Bois veloutés studio', for: 'bois', aide: 'Douceur de bande magnétique dans une chambre boisée intime', fx: chain([['peq','woodwinds'],['tape','woodwinds-tape'],['studiocomp','woodwinds'],['spaceverb','wood-chamber']]) },
  // Cuivres (3)
  { nom: 'Cors lointains', for: 'cuivres', aide: 'Cuivres sans dureté, au fond d’une grande salle, avec un appel qui revient', fx: chain([['peq','brass'],['studiodelay','horn-call'],['spaceverb','horn-distant']]) },
  { nom: 'Cuivres épiques', for: 'cuivres', aide: 'Punch de transformateur, tenue ferme et grande salle symphonique', fx: chain([['peq','brass-epic'],['tape','brass-transfo'],['studiocomp','brass'],['spaceverb','brass-epic']]) },
  { nom: 'Trompette solitaire', for: 'cuivres', aide: 'Chant cuivré expressif, écho lointain et plaque soyeuse EMT', fx: chain([['peq','brass'],['studiocomp','brass'],['studiodelay','trumpet-alone'],['spaceverb','emt-plate']]) },
  // Chœur (3)
  { nom: 'Chœur céleste', for: 'choeur', aide: 'Clair et large, en cathédrale, avec un halo qui monte à l’octave', fx: chain([['peq','choir'],['studiocomp','choir'],['spaceverb','choir-cathedral'],['shimmer','choir-angels']]) },
  { nom: 'Chœur de chambre', for: 'choeur', aide: 'Voix veloutées sur bande, proche et homogène en petite salle', fx: chain([['peq','choir-velvet'],['tape','voice'],['studiocomp','choir'],['spaceverb','choir-chamber']]) },
  { nom: 'Voix solo soyeuse', for: 'choeur', aide: 'Clarté intime, écho éthéré et plaque EMT soyeuse', fx: chain([['peq','choir-velvet'],['studiocomp','choir'],['studiodelay','voice-solo'],['spaceverb','emt-plate']]) },
  // Harpe (3)
  { nom: 'Harpe féerique', for: 'harpe', aide: 'Définie, en cascade, avec un scintillement à la quinte', fx: chain([['peq','harp'],['studiodelay','harp-cascade'],['shimmer','harp-fairy']]) },
  { nom: 'Harpe de concert', for: 'harpe', aide: 'Chaleur lampe dorée, tenue naturelle et réverbération de salle', fx: chain([['peq','harp'],['tape','harp-tube'],['studiocomp','harp'],['spaceverb','harp']]) },
  { nom: 'Harpe étoilée', for: 'harpe', aide: 'Brillance aérienne, cascade stéréo et halo infini galactique', fx: chain([['peq','harp'],['exciter','harp'],['studiodelay','harp-cascade'],['abyss','harp-stars']]) },
  // Célesta, cloches et mallets (3)
  { nom: 'Célesta de conte', for: 'cloches', aide: 'Célesta, glockenspiel ou boîte à musique : échos neigeux et cloches dans l’espace', fx: chain([['peq','celesta'],['studiodelay','celesta-snow'],['abyss','bells-space']]) },
  { nom: 'Célesta cristallin', for: 'cloches', aide: 'Attaque maîtrisée, salle claire et scintillement céleste discret', fx: chain([['peq','celesta'],['studiocomp','celesta'],['spaceverb','mallets'],['shimmer','celesta-star']]) },
  { nom: 'Boîte à musique vintage', for: 'cloches', aide: 'Grain de bande adouci, léger flottement et écho nostalgique', fx: chain([['peq','celesta'],['tape','bells-tape'],['vibrato','music-box'],['echo','music-box']]) },
  // Tambours et percussions (3)
  { nom: 'Tambours de film', for: 'tambours', aide: 'Taikos et toms plus lourds et plus nets, dans une grande salle', fx: chain([['transient','drums-punch'],['peq','drums-film'],['studiocomp','taiko'],['spaceverb','taiko']]) },
  { nom: 'Taikos de canyon', for: 'tambours', aide: 'Densité transformateur, impact massif et longue queue cinématographique', fx: chain([['peq','drums-film'],['tape','drums-transfo'],['studiocomp','taiko'],['studiodelay','taiko-canyon'],['spaceverb','cinema-tail']]) },
  { nom: 'Percussions boisées', for: 'tambours', aide: 'Attaque vive et naturelle dans une chambre boisée serrée', fx: chain([['transient','drums-punch'],['peq','drums-film'],['studiocomp','drums'],['spaceverb','drums-woodroom']]) },
  // Guitare (3)
  { nom: 'Guitare studio chaude', for: 'guitare', aide: 'Équilibre naturel, bande analogique et salle acoustique claire', fx: chain([['peq','guitar-warm'],['tape','guitar-tape-sat'],['studiocomp','guitar-studio'],['spaceverb','guitar-hall']]) },
  { nom: 'Guitare plaque soyeuse', for: 'guitare', aide: 'Répétitions pointées précises et plaque studio lumineuse', fx: chain([['peq','guitar-warm'],['studiocomp','guitar-studio'],['studiodelay','guitar-dotted'],['spaceverb','guitar-plate']]) },
  { nom: 'Guitare ambient', for: 'guitare', aide: 'Chorus chatoyant, échos larges et longue queue orchestrale', fx: chain([['peq','guitar'],['chorus','guitar-shimmer'],['studiodelay','guitar-ambient'],['spaceverb','cinema-tail']]) },
  // Nappes et synthés (3)
  { nom: 'Nappe analogique large', for: 'nappes', aide: 'Médiums nettoyés, saturation lampe douce et plaque soyeuse', fx: chain([['peq','pad-sculpt'],['tape','pad-tube'],['studiocomp','pad-smooth'],['spaceverb','pad-plate']]) },
  { nom: 'Nappe cathédrale', for: 'nappes', aide: 'Chorus soyeux, horizon large et cathédrale infinie', fx: chain([['peq','pad-sculpt'],['chorus','pad-lush'],['studiodelay','pad-horizon'],['spaceverb','pad-cathedral']]) },
  { nom: 'Nappe pulsée cinéma', for: 'nappes', aide: 'Gate rythmique moderne, échos diffus et plaque EMT', fx: chain([['peq','pad-sculpt'],['gate','pad-trance'],['studiodelay','pad-wash'],['spaceverb','emt-plate']]) },
];
// Recettes de l'instrument de la piste (own) ou toutes les autres ; sur le master, toutes en une seule liste
export function recipesFor(instrument,own){const mine=targetsOf(instrument),is=r=>!!r.for&&mine.includes(r.for);
  return own?INST_RECIPES.filter(is):[...RECIPES,...INST_RECIPES.filter(r=>!is(r))];}
export { INST_RECIPES };
// Effets rangés par usage dans la grille d'ajout
const GROUPS = [
  ['Studio', ['spaceverb', 'fdn', 'peq', 'studiocomp', 'studiodelay', 'studiolimit']],
  ['Rock et guitare', ['amp', 'fuzz', 'drive', 'wah']],
  ['Espace et temps', ['reverb', 'abyss', 'shimmer', 'delay', 'echo', 'widener']],
  ['Modulation', ['gate', 'chorus', 'flanger', 'phaser', 'tremolo', 'vibrato', 'autopan', 'autofilter', 'ringmod']],
  ['Son et volume', ['eq', 'comp', 'transient', 'limiter', 'lofi']],
  ['Mastering', ['meq', 'glue', 'mbcomp', 'exciter', 'tape', 'imager', 'mlimit']],
];
export { GROUPS as FX_GROUPS };

export function openFxRackSheet({ trackId = null } = {}) {
  const isMaster = !trackId;
  const read = () => {
    const s = state.project.song;
    if (isMaster) return s.masterFx || [];
    const t = s.tracks.find(x => x.id === trackId);
    return t ? (t.fx || []) : null;
  };
  const write = (list, history = true) => {
    const clean = JSON.parse(JSON.stringify(list));
    if (!history) { if (isMaster) setMasterFx(clean); else setTrackFx(trackId, clean); return; }
    update(pr => {
      if (isMaster) pr.song.masterFx = clean;
      else { const t = pr.song.tracks.find(x => x.id === trackId); if (t) t.fx = clean; }
    });
    if(isMaster)setMasterFx(clean);else setTrackFx(trackId,clean);
  };
  const t0 = !isMaster && state.project.song.tracks.find(x => x.id === trackId);
  let bypassed = false;
  sheet(isMaster ? 'Effets du master' : 'Effets · ' + (t0 ? t0.name : 'piste'), (body, close) => {
    let adding = false;
    const draw = () => {
      const list = read();
      if (!list) { close(); return; }
      body.innerHTML = '';
      body.append(h('p', { class: 'sheet-text' }, isMaster
        ? 'Ces effets s\'appliquent à tout le morceau, avant la console Effets générale.'
        : 'Empile des effets sur cette piste. Ils s\'enchaînent de haut en bas ; chaque réglage s\'entend tout de suite.'));
      if (list.length) {
        body.append(h('div', { class: 'row-gap fx-ab-row' },
          seg([{ value: false, label: 'A · Avec effets' }, { value: true, label: 'B · Brut' }], bypassed, v => {
            haptic('select');
            bypassed = !!v;
            const cur = read() || [];
            write(bypassed ? cur.map(f => ({ ...f, on: false })) : cur, false);
            draw();
          }, 'tiny'),
          bypassed ? h('span', { class: 'fine' }, 'Écoute brute temporaire (non enregistrée)') : null));
      }
      if (!list.length && !adding) body.append(h('p', { class: 'fine' }, 'Aucun effet pour l\'instant.'));
      list.forEach((fx, i) => body.append(card(list, fx, i)));
      const trackInst = trackId ? inst(state.project.song.tracks.find(x => x.id === trackId)?.inst) : null, ownRecipes = recipesFor(trackInst, true);
      const recipeButton = r => h('button', {
            class: 'fx-add recipe', onclick: async () => {
              haptic('select'); adding = false; bypassed = false;
              for (const [type, p] of r.fx) if (type === 'spaceverb') { try { await prepareStudioReverb(ensureAudio(), { ...defaultParams(type), ...p }); } catch (_) { /* calculée à la création */ } }
              write(list.concat(r.fx.map(([type, p]) => ({ id: uid('fx'), type, on: true, params: { ...defaultParams(type), ...p } }))));
              toast(`${r.nom} ajouté`, 'gold'); draw();
            },
          }, h('b', {}, r.nom), h('small', {}, r.aide));
      if (adding) {
        body.append(h('p', { class: 'sheet-label' }, 'Ajouter un effet'),
          ...GROUPS.flatMap(([g, types]) => [h('p', { class: 'fx-group mini-label' }, g), h('div', { class: 'fx-add-grid' }, types.filter(t => EFFECTS[t]).map(type => { const E = EFFECTS[type]; return h('button', {
            class: 'fx-add', onclick: async e => { const button=e.currentTarget;button.disabled=true;try{const params=defaultParams(type);if(type==='spaceverb')await prepareStudioReverb(ensureAudio(),params);if(!button.isConnected)return;haptic('select'); adding = false; bypassed = false; write(read().concat([{ id: uid('fx'), type, on: true, params }])); draw();}catch(err){button.disabled=false;toast(err.message||'Effet indisponible');} },
          }, h('b', {}, E.nom), h('small', {}, E.aide)); }))]),
          ...(ownRecipes.length?[h('p',{class:'sheet-label'},'Recettes pour '+(trackInst?.nom||'cette piste')),h('div', { class: 'fx-add-grid' }, ownRecipes.map(recipeButton))]:[]),
          h('p', { class: 'sheet-label' }, ownRecipes.length?'Autres recettes toutes prêtes':'Ou une recette toute prête'),
          h('div', { class: 'fx-add-grid' }, recipesFor(trackInst,false).map(recipeButton)),
          h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: () => { adding = false; draw(); } }, 'Annuler')));
      } else {
        body.append(h('div', { class: 'row-end' },
          list.length ? h('button', { class: 'btn ghost', onclick: () => { bypassed = false; write([]); draw(); toast('Effets retirés'); } }, 'Tout retirer') : null,
          h('button', { class: 'btn primary', onclick: () => { adding = true; draw(); } }, svg(ICONS.plus), 'Ajouter un effet')));
      }
    };
    const writeCard = (l, hist = true) => { if (hist) bypassed = false; write(l, hist); };
    const card = (list, fx, i) => rackCard(list, fx, i, writeCard, draw, {trackId});
    draw();
  }, { onClose: () => { if (bypassed) { bypassed = false; const cur = read(); if (cur) write(cur, false); } } });
}

const comparisons=new Map();
// 3.29.38 : moteur natif de la tablette (sans AudioWorklet) : ces effets jouent une version de secours à l'écoute ;
// l'export WAV, calculé par la WebView, les rend en entier. Signalé sur la carte de l'effet.
// 5.7.0 : mlimit et studiolimit tournent désormais sur le TruePeakLimiter natif C++ (plus de repli compresseur).
const NATIVE_LIGHT={level:'le niveleur est inactif',transient:'le façonneur de transitoires est inactif',shimmer:'la montée d’octave de la réinjection est absente',studiocomp:'détection simplifiée',peq:'bandes dynamiques simplifiées',spaceverb:'retrait automatique sous la voix (ducking) simplifié',studiodelay:'retrait automatique sous la voix (ducking) simplifié'};
export function rackCard(list, fx, i, write, draw, {trackId=null}={}) {
 const E=EFFECTS[fx.type];if(!E)return null;
 const params={...defaultParams(fx.type),...(fx.params||{})};
 const copy=x=>JSON.parse(JSON.stringify(x));
 let ab=comparisons.get(fx.id);if(!ab){ab={a:copy(params),b:null,side:'a'};comparisons.set(fx.id,ab);if(comparisons.size>256)comparisons.delete(comparisons.keys().next().value);}
 if(JSON.stringify(ab[ab.side])!==JSON.stringify(params))ab[ab.side]=copy(params);
 const live=()=>{const l=copy(list);l[i].params=copy(params);ab[ab.side]=copy(params);return l;};
 const user=(state.settings.fxPresets||{})[fx.type]||[];
 const presets=[...effectPresets(fx.type),...user.map(p=>({...p,user:true}))];
 const normalized=p=>JSON.stringify({...defaultParams(fx.type),...p});
 const selected=presets.find(p=>normalized(p.params)===normalized(params));
 // 3.29.26 : réglages rangés par instrument ; ceux de l'instrument de la piste viennent en premier.
 const track=trackId?state.project.song.tracks.find(t=>t.id===trackId):null,groups=presetGroups(fx.type,track?inst(track.inst):null);
 const opt=p=>h('option',{value:p.id,selected:selected?.id===p.id?true:null},(p.user?'Mes presets · ':'')+p.name);
 const select=h('select',{class:'field','aria-label':'Preset de '+E.nom},h('option',{value:'custom'},'Personnalisé'),...groups.map(g=>h('optgroup',{label:g.label},...g.presets.map(opt))),...(user.length?[h('optgroup',{label:'Mes presets'},...presets.filter(p=>p.user).map(opt))]:[]));
 const mine=groups.find(g=>g.id==='mine');
 select.addEventListener('change',async()=>{const chosen=presets.find(p=>p.id===select.value);if(!chosen)return;if(fx.type==='spaceverb'){select.disabled=true;try{await prepareStudioReverb(ensureAudio(),chosen.params);}catch(err){select.disabled=false;toast(err.message||'Preset indisponible');return;}if(!select.isConnected)return;select.disabled=false;}if(!ab.b)ab.a=copy(params);ab.b=copy(chosen.params);ab.side='b';const l=copy(list);l[i].params=copy(chosen.params);write(l);draw();});
 const save=()=>sheet('Enregistrer le preset de cet effet',(body,close)=>{const input=h('input',{type:'text',class:'field',maxlength:60,value:selected?.user?selected.name:'Mon '+E.nom,'aria-label':'Nom du preset'});body.append(input,h('button',{class:'btn primary',onclick:()=>{const name=input.value.trim();if(!name){toast('Donne un nom au preset.');return;}updateSettings(st=>{st.fxPresets=st.fxPresets||{};const arr=st.fxPresets[fx.type]||[],old=arr.find(x=>x.name===name),entry={id:old?.id||uid('fp'),name,params:copy(params)};st.fxPresets[fx.type]=arr.filter(x=>x.name!==name).concat(entry).slice(-64);});close();draw();toast('Preset enregistré');}},'Enregistrer'));});
 let eq=null,previewFrame=0;const rowNodes=new Map();
 const commit=(key,value,done)=>{if(key)params[key]=value;for(const [k,row]of rowNodes){const meta=E.params[k],n=row.querySelector('input');if(n)n.value=meta.log?Math.log10(params[k]):params[k];const o=row.querySelector('output');if(o)o.textContent=meta.fmt?meta.fmt(params[k]):params[k];}if(done){cancelAnimationFrame(previewFrame);previewFrame=0;write(live(),true);}else if(!previewFrame){previewFrame=requestAnimationFrame(()=>{previewFrame=0;if(card.isConnected)write(live(),false);});}eq?.refresh();if(done)draw();};
 if(fx.type==='peq')eq=peqView(params,commit,audioCtx()?.sampleRate||44100);
 const rows=Object.entries(E.params).map(([k,P])=>{
  let row;
  if(k==='source'){
   const options=[{id:'interne',name:'Signal de cet effet'},...state.project.song.tracks.filter(t=>t.id!==trackId).map(t=>({id:t.id,name:t.name}))];if(!options.some(x=>x.id===params[k]))options.push({id:params[k],name:'Piste source indisponible'});
   const sel=h('select',{class:'field','aria-label':P.nom},...options.map(o=>h('option',{value:o.id,selected:params[k]===o.id?true:null},o.name)));sel.addEventListener('change',()=>commit(k,sel.value,true));row=h('label',{class:'fx-row'},h('span',{},P.nom),sel);
  }else if(P.options){const sel=h('select',{class:'field fx-select','aria-label':P.nom},...P.options.map(o=>h('option',{value:o,selected:params[k]===o?true:null},o)));sel.addEventListener('change',()=>commit(k,sel.value,true));row=h('label',{class:'fx-row'},h('span',{},P.nom),sel);
  }else{const out=h('output',{class:'mono fx-val'},P.fmt?P.fmt(params[k]):params[k]),input=h('input',{type:'range',class:'range',min:String(P.log?Math.log10(P.min):P.min),max:String(P.log?Math.log10(P.max):P.max),step:String(P.log?.005:P.step),value:String(P.log?Math.log10(params[k]):params[k]),'aria-label':P.nom});
   const value=()=>P.log?Math.round(10**(+input.value)):+input.value;
   input.addEventListener('input',()=>commit(k,value(),false));input.addEventListener('change',()=>commit(k,value(),true));row=h('label',{class:'fx-row'},h('span',{},P.nom),input,out);
  }rowNodes.set(k,row);return{key:k,meta:P,node:row};
 });
 const move=d=>{const l=list.slice(),j=i+d;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];write(l);draw();};
 const card=h('section',{class:'fx-card'+(fx.on===false?' off':'')},h('header',{class:'fx-head'},h('span',{class:'fx-num mono'},String(i+1)),h('b',{},E.nom),h('span',{class:'tb-flex'}),h('button',{class:'chip'+(fx.on!==false?' on':''),'aria-pressed':String(fx.on!==false),onclick:()=>{const l=list.slice();l[i]={...fx,on:fx.on===false};write(l);draw();}},fx.on!==false?'Actif':'Coupé'),h('button',{class:'icon-btn small','aria-label':'Monter',disabled:i===0?true:null,onclick:()=>move(-1)},'↑'),h('button',{class:'icon-btn small','aria-label':'Descendre',disabled:i===list.length-1?true:null,onclick:()=>move(1)},'↓'),h('button',{class:'icon-btn small','aria-label':'Retirer '+E.nom,onclick:()=>{write(list.filter((_,j)=>j!==i));draw();}},svg(ICONS.trash))));
 card.append(h('p',{class:'fine'},E.aide),...(NATIVE_LIGHT[fx.type]&&nativeGraphInfo().active?[h('p',{class:'fine fx-native-note'},'Écoute sur la tablette (moteur natif) : '+NATIVE_LIGHT[fx.type]+'. L’export WAV rend l’effet complet.')]:[]),h('label',{class:'fx-row'},h('span',{},'Preset de cet effet'),select),...(mine?[h('p',{class:'fine fx-preset-hint'},mine.presets.length+(mine.presets.length>1?' réglages pensés':' réglage pensé')+' pour '+(track?inst(track.inst)?.nom||'cette piste':'cette piste')+' en tête de liste.')]:[]),h('div',{class:'row-gap wrap'},h('button',{class:'btn small',onclick:save},'Enregistrer mon preset'),h('button',{class:'btn small ghost',disabled:ab.b?null:true,onclick:()=>{ab.side=ab.side==='a'?'b':'a';const l=copy(list);l[i].params=copy(ab[ab.side]);write(l);draw();}},'A/B : écouter '+(ab.side==='a'?'B':'A'))));
 if(selected?.user)card.append(h('button',{class:'btn small ghost',onclick:()=>{updateSettings(st=>{st.fxPresets[fx.type]=(st.fxPresets[fx.type]||[]).filter(x=>x.id!==selected.id);});draw();}},'Supprimer ce preset personnel'));
 if(eq)card.append(eq.node,h('p',{class:'fine'},'Glisse les points pour régler fréquence et gain. La courbe représente le réglage statique des quatre bandes.'));
 const normal=rows.filter(r=>!r.meta.advanced&&!r.meta.band);card.append(h('div',{class:'fx-rows'},...normal.map(r=>r.node)));
 for(let band=1;band<=4;band++){const list=rows.filter(r=>r.meta.band===band);if(list.length)card.append(h('details',{open:band===1?true:null,class:'fx-band'},h('summary',{},'Bande '+band),h('div',{class:'fx-rows'},...list.map(r=>r.node))));}
 const advanced=rows.filter(r=>r.meta.advanced);if(advanced.length)card.append(h('details',{class:'fx-advanced'},h('summary',{},'Réglages avancés'),h('div',{class:'fx-rows'},...advanced.map(r=>r.node))));
 if(['spaceverb','peq','studiocomp','studiodelay','studiolimit'].includes(fx.type)){const out=h('p',{class:'fine','aria-live':'off'},'Réduction de gain : en attente de lecture');card.append(out);setTimeout(function meter(){if(!card.isConnected)return;const m=studioMeter(fx.id);if(m)out.textContent='Réduction : '+m.reduction.toFixed(1)+' dB'+(m.mode==='compatibilité'?' · mode compatibilité':'');/* 3.29.39 : à l'arrêt, une lecture par seconde suffit */setTimeout(meter,transport.playing?160:1000);},160);}
 return card;
}

export function fxCount(t) { return ((t && t.fx) || []).filter(f => f.on !== false).length; }


