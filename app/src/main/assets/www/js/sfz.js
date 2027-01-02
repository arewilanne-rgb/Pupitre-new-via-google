import {validateBehavior} from './bank-behavior.js';
import {BUTTERWORTH_LP_Q_DB} from './mapped-extra-filters.js';
// Lecture SFZ. 3.17.1 : les banques SFZ réelles (Karoryfer, sforzando/ARIA…) ne sont plus refusées dès qu'un
// paramètre est inconnu. #define et #include sont développés (expandSfz) ; les commandes MIDI (CC) prennent leur
// valeur par défaut (set_ccN), ce qui choisit les micros et couches actifs comme dans sforzando ; les sons de
// relâchement, les modulations et les effets intégrés sont ignorés et listés dans le rapport d'import.
// Ce qui change vraiment le son et que Pupitre ne sait pas faire reste refusé (échantillons générés, sorties
// multiples, boucles inconnues).
const supported = new Set('xf_velcurve xf_keycurve xf_cccurve xfin_lovel xfin_hivel xfout_lovel xfout_hivel xfin_lokey xfin_hikey xfout_lokey xfout_hikey sample default_path key lokey hikey pitch_keycenter lovel hivel tune transpose volume pan ampeg_attack ampeg_release ampeg_decay ampeg_sustain ampeg_hold ampeg_delay loop_mode loop_start loop_end offset end seq_length seq_position sw_last sw_lokey sw_hikey sw_default group_label region_label global_label master_label label_key output'.split(' '));
// Pris en compte (3.17.1)
const handled = new Set('amplitude amp_veltrack pitch_keytrack cutoff resonance fil_type fil_veltrack fil_keytrack fil_keycenter fil_random fil_gain fileg_delay fileg_start fileg_attack fileg_hold fileg_decay fileg_sustain fileg_release fileg_depth fileg_vel2delay fileg_vel2attack fileg_vel2hold fileg_vel2decay fileg_vel2sustain fileg_vel2release fileg_vel2depth fillfo_freq fillfo_depth fillfo_delay fillfo_fade cutoff2 resonance2 fil2_type fil2_veltrack fil2_keytrack fil2_keycenter fil2_random fil2_gain fileg2_delay fileg2_start fileg2_attack fileg2_hold fileg2_decay fileg2_sustain fileg2_release fileg2_depth fillfo2_freq fillfo2_depth fillfo2_delay fillfo2_fade amplfo_freq amplfo_depth amplfo_delay amplfo_fade pitchlfo_freq pitchlfo_depth pitchlfo_delay pitchlfo_fade pitcheg_depth pitcheg_attack pitcheg_decay pitcheg_release ampeg_vel2attack ampeg_vel2decay ampeg_vel2sustain ampeg_vel2release ampeg_vel2hold amp_keytrack amp_keycenter amp_random pitch_random off_time bend_up bend_down sw_previous group off_by off_mode delay lorand hirand trigger lochan hichan note_offset octave_offset loopmode loopstart loopend pitch rt_decay'.split(' '));
const handledRe = /^(xfin_locc|xfin_hicc|xfout_locc|xfout_hicc|locc|hicc|set_cc|amplitude_oncc|amplitude_cc|volume_oncc|gain_oncc|gain_cc|label_cc|cutoff_oncc|cutoff_cc|resonance_oncc|resonance_cc|cutoff2_oncc|cutoff2_cc|resonance2_oncc|resonance2_cc|fillfo_depthcc|fillfo_depth_oncc|fillfo_freqcc|fillfo_freq_oncc|fillfo2_depthcc|fillfo2_depth_oncc|fillfo2_freqcc|fillfo2_freq_oncc|amp_velcurve_)\d+$/;
// Ignorés sans conséquence grave : modulations, courbes, effets, étiquettes, polyphonie et étouffement (charleston)
const ignorableRe = /(_oncc\d+|_cc\d+|_curvecc\d+|_smoothcc\d+|_stepcc\d+|^xf(in|out)_|^xf_|^effect\d|^fil\d?_|^fileg_|^amp_random|^pitch_random|^offset_random|^pitch_veltrack|^bend_|^rt_decay|^polyphony|^note_polyphony|^group$|^off_by$|^off_mode$|^off_time$|^width$|^position$|^hint_|_label$|^sw_label$|^image$|^define$|^amplfo_|^fillfo_|^lfo\d|^eg\d|^direction$|^sw_vel$|^lobend$|^hibend$|^count$|^tune_|^ampeg_dynamic$|^key_label|^master_amplitude$|^global_amplitude$|^group_amplitude$|^amp_keytrack$|^amp_keycenter$|^bend$|^lohdcc|^hihdcc|^pan_|^amp_|^loprog$|^hiprog$|^sustain_|^sostenuto_)/;
const note = s => { if (s === undefined) return undefined; if (/^-?\d+$/.test(s)) return +s; const m = /^([a-g])([#b]?)(-?\d+)$/i.exec(s); if (!m) throw Error('Note SFZ invalide : ' + s); return (+m[3] + 1) * 12 + { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()] + ({ '#': 1, b: -1 }[m[2]] || 0); };
const num = (x, d) => x === undefined ? d : Number(x);
export function normalizePath(path, base = '') {
  const raw = (base + '/' + path).replace(/\\/g, '/'); if (/^[a-z]+:|^\/\//i.test(raw)) throw Error('Chemin externe refusé'); const parts = [];
  for (const s of raw.split('/')) { if (!s || s === '.') continue; if (s === '..') { if (!parts.length) throw Error('Échantillon hors du dossier sélectionné'); parts.pop(); } else parts.push(s); } return parts.join('/');
}
// #define $NOM valeur et #include "fichier.sfz" (chemin relatif au SFZ principal), 16 niveaux au plus
export async function expandSfz(text, readText, depth = 0, defs = new Map()) {
  if (depth > 16) throw Error('SFZ : #include trop imbriqués');
  let out = '', total = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\/\/.*$/, '');
    const d = /^\s*#define\s+(\$\w+)\s+(.*?)\s*$/.exec(line);
    if (d) { defs.set(d[1], d[2]); continue; }
    const sub = s => s.replace(/\$\w+/g, v => defs.has(v) ? defs.get(v) : v);
    const inc = /^\s*#include\s+"([^"]+)"/.exec(line);
    if (inc) {
      if (!readText) throw Error('SFZ : #include sans dossier ; choisis le dossier complet de la banque');
      const child = await readText(sub(inc[1]));
      const expanded = await expandSfz(child, readText, depth + 1, defs);
      out += expanded + '\n'; total += expanded.length;
    } else { const l = sub(line) + '\n'; out += l; total += l.length; }
    if (total > 8 * 1048576) throw Error('SFZ développé trop volumineux');
  }
  return out;
}
export function parseSfz(text) {
  if (text.length > 8 * 1048576) throw Error('SFZ trop volumineux');
  if (/^\s*#(?:include|define)/m.test(text)) throw Error('SFZ : include/define à développer avant lecture (dossier ou ZIP complet nécessaire)');
  text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const tokens = [...text.matchAll(/<([^>]+)>|([a-zA-Z_][\w]*)\s*=\s*("[^"]*"|'[^']*'|[\s\S]*?)(?=\s+[a-zA-Z_][\w]*\s*=|\s*<|$)/g)];
  let global = {}, master = {}, group = {}, current = null, type = '', regions = [], control = {}, skip = false; const unknown = new Set(), ignored = new Set();
  const finish = () => { if (type === 'region' && current) regions.push({ ...current }); };
  for (const t of tokens) {
    if (t[1]) {
      finish(); type = t[1].trim().toLowerCase(); skip = false;
      if (type === 'global') { global = {}; master = {}; group = {}; current = global; }
      else if (type === 'master') { master = {}; group = {}; current = master; }
      else if (type === 'group') { group = {}; current = group; }
      else if (type === 'region') current = { ...global, ...master, ...group, volume: undefined, _volumeSum: num(global.volume, 0) + num(master.volume, 0) + num(group.volume, 0) };
      else if (type === 'control') current = control;
      else if (['curve', 'effect', 'midi', 'sample'].includes(type)) { skip = true; ignored.add('<' + type + '>'); current = null; }
      else throw Error('Section SFZ non prise en charge : ' + type);
    } else {
      if (skip) continue;
      const k = t[2].toLowerCase(), v = t[3].trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
      if (!current) throw Error('SFZ : opcode sans section');
      if (!supported.has(k) && !handled.has(k) && !handledRe.test(k)) { if (ignorableRe.test(k)) ignored.add(k.replace(/\d+$/, 'N')); else unknown.add(k); }
      current[k] = v;
    }
  }
  finish();
  // paramètres inconnus : ignorés et signalés (3.17.1) ; seuls ceux qui produiraient un son faux sont refusés plus bas
  unknown.forEach(k => ignored.add(k));
  const cc = n => num(control['set_cc' + n], 0);
  const controllers=new Map();
  for(const r of regions)for(const k of Object.keys(r)){const m=/^(?:lo|hi|set_|amplitude_on|amplitude_|volume_on|gain_on|gain_|xfin_lo|xfin_hi|xfout_lo|xfout_hi|cutoff2?_on|cutoff2?_|resonance2?_on|resonance2?_|fillfo2?_depth_on|fillfo2?_depth|fillfo2?_freq_on|fillfo2?_freq)cc(\d+)$/.exec(k);if(m){const n=Number(m[1]);if(n>127)throw Error('SFZ : contrôleur hors limites');if(!controllers.has(n))controllers.set(n,{id:'c'+controllers.size,label:String(control['label_cc'+n]||'CC'+n).slice(0,40),cc:n,d:cc(n)/127,kind:'mix',lo:0,hi:1});}}
  if(controllers.size>32||[...controllers.values()].some(c=>!Number.isFinite(c.d)||c.d<0||c.d>1))throw Error('SFZ : plus de 32 contrôleurs ou valeur initiale invalide');
  // Cahier « niveau, dynamique et relief » (lot 4) : un CC1 (nuance) ou CC11 (expression) qui dose le volume ou un
  // crossfade ne doit pas laisser la banque à mi-course (set_cc 64) avant toute automation : départ à 110/127 (~87 %),
  // un peu de course gardée vers le haut pour les crescendos. Les autres contrôleurs et les valeurs hautes ne bougent pas.
  const ccUsed=n=>regions.some(r=>Object.keys(r).some(k=>new RegExp('(?:volume_oncc|gain_oncc|gain_cc|amplitude_oncc|amplitude_cc|xf(?:in|out)_(?:lo|hi)cc)'+n+'$').test(k)));
  for(const c of controllers.values())if((c.cc===1||c.cc===11)&&ccUsed(c.cc)&&control['set_cc'+c.cc]!==undefined&&c.d>=0.25&&c.d<=0.75)c.d=110/127;
  const parseFilterSlot = (r, slot, ctrl) => {
    const is2 = slot === 2;
    const cutKey = is2 ? 'cutoff2' : 'cutoff';
    if (r[cutKey] === undefined) return null;
    const hz = num(r[cutKey], 20000);
    if (!Number.isFinite(hz) || hz < 0) return null;
    const pfx = is2 ? 'fil2_' : 'fil_';
    const egPfx = is2 ? 'fileg2_' : 'fileg_';
    const lfoPfx = is2 ? 'fillfo2_' : 'fillfo_';
    const resKey = is2 ? 'resonance2' : 'resonance';
    const f = {
      type: String(r[pfx + 'type'] || 'lpf_2p').toLowerCase(),
      hz: Math.max(10, Math.min(22000, hz)),
      resDb: num(r[resKey], 0),
    };
    if (r[pfx + 'gain'] !== undefined) f.gainDb = num(r[pfx + 'gain'], 0);
    if (r[pfx + 'veltrack'] !== undefined) f.velTrackCents = num(r[pfx + 'veltrack'], 0);
    if (r[pfx + 'keytrack'] !== undefined) f.keyTrackCents = num(r[pfx + 'keytrack'], 0);
    if (r[pfx + 'keycenter'] !== undefined) f.keyCenter = note(r[pfx + 'keycenter']);
    else if (f.keyTrackCents !== undefined) f.keyCenter = 60;
    if (r[pfx + 'random'] !== undefined) f.randomCents = num(r[pfx + 'random'], 0);
    const hasEg = ['attack','decay','sustain','release','hold','delay','start','depth','vel2delay','vel2attack','vel2hold','vel2decay','vel2sustain','vel2release','vel2depth'].some(k => r[egPfx + k] !== undefined);
    if (hasEg) {
      f.eg = {
        delay: num(r[egPfx + 'delay'], 0),
        start: num(r[egPfx + 'start'], 0) / 100,
        attack: num(r[egPfx + 'attack'], 0),
        hold: num(r[egPfx + 'hold'], 0),
        decay: num(r[egPfx + 'decay'], 0),
        sustain: Math.max(0, Math.min(1, num(r[egPfx + 'sustain'], 0) / 100)),
        release: num(r[egPfx + 'release'], 0.05),
        depth: num(r[egPfx + 'depth'], 0),
      };
      for (const vk of ['vel2delay','vel2attack','vel2hold','vel2decay','vel2sustain','vel2release','vel2depth']) {
        if (r[egPfx + vk] !== undefined) f.eg[vk] = vk === 'vel2sustain' ? num(r[egPfx + vk], 0) / 100 : num(r[egPfx + vk], 0);
      }
    }
    const hasLfo = r[lfoPfx + 'freq'] !== undefined || r[lfoPfx + 'depth'] !== undefined || Object.keys(r).some(k => k.startsWith(lfoPfx + 'depth') || k.startsWith(lfoPfx + 'freq'));
    if (hasLfo) {
      const lfo = {
        freq: num(r[lfoPfx + 'freq'], 0),
        depthCents: num(r[lfoPfx + 'depth'], 0),
        delay: num(r[lfoPfx + 'delay'], 0),
        fade: num(r[lfoPfx + 'fade'], 0),
      };
      const depthCc = [], freqCc = [];
      for (const [k, v] of Object.entries(r)) {
        let m = new RegExp('^' + lfoPfx + 'depth(?:_on)?cc(\\d+)$').exec(k);
        if (m) { const n = Number(m[1]), c = ctrl(n); if (c) depthCc.push({ c: c.id, cc: n, cents: Number(v) }); }
        m = new RegExp('^' + lfoPfx + 'freq(?:_on)?cc(\\d+)$').exec(k);
        if (m) { const n = Number(m[1]), c = ctrl(n); if (c) freqCc.push({ c: c.id, cc: n, hz: Number(v) }); }
      }
      if (depthCc.length) lfo.depthCc = depthCc;
      if (freqCc.length) lfo.freqCc = freqCc;
      f.lfo = lfo;
    }
    const cutoffCc = [], resCc = [];
    const cutCcRe = new RegExp('^' + cutKey + '(?:_on)?cc(\\d+)$');
    const resCcRe = new RegExp('^' + resKey + '(?:_on)?cc(\\d+)$');
    for (const [k, v] of Object.entries(r)) {
      let m = cutCcRe.exec(k);
      if (m) { const n = Number(m[1]), c = ctrl(n); if (c) cutoffCc.push({ c: c.id, cc: n, cents: Number(v) }); }
      m = resCcRe.exec(k);
      if (m) { const n = Number(m[1]), c = ctrl(n); if (c) resCc.push({ c: c.id, cc: n, db: Number(v) }); }
    }
    if (cutoffCc.length) f.cutoffCc = cutoffCc;
    if (resCc.length) f.resCc = resCc;
    return f;
  };
  const build = () => {
  const dropped = { release: 0, ccOff: 0, channel: 0, disabled: 0, silent: 0, generated: 0 };
  const noteOffset = num(control.note_offset, 0) + 12 * num(control.octave_offset, 0);
  const kept = regions.map(r => ({ ...r })).filter(r => {
    const trig = (r.trigger || 'attack').toLowerCase();
    if(!['attack','release','release_key','first','legato','pedal','pedal_up'].includes(trig))throw Error('SFZ : trigger non pris en charge '+trig);
    if (num(r.lochan, 1) > 1 || num(r.hichan, 16) < 1) { dropped.channel++; return false; }
    if(r.end==='-1'){dropped.silent++;return false;}
    if (r.key === '-1' || r.hikey === '-1' || r.lokey === '-1') { dropped.disabled++; return false; }
    // Les conditions de CC (locc/hicc) sont compilées en portes à l'attaque, pas en filtres d'import.
    return true;
  });
  // round-robin aléatoire (lorand/hirand) → alternance régulière entre les mêmes notes
  const randGroups = new Map();
  kept.forEach(r => { if (r.lorand === undefined && r.hirand === undefined) return; const k = [r.lokey ?? r.key, r.hikey ?? r.key, r.lovel, r.hivel, r.sw_last, r.seq_position,r.trigger||'attack'].join(':'); if (!randGroups.has(k)) randGroups.set(k, []); randGroups.get(k).push(r); });
  randGroups.forEach(list => { list.sort((a, b) => num(a.lorand, 0) - num(b.lorand, 0)); if (list.length > 1 && list.every(r => num(r.seq_length, 1) === 1)) list.forEach((r, i) => { r.seq_length = String(list.length); r.seq_position = String(i + 1); }); });
  if (kept.length > 20000) throw Error('SFZ trop volumineux (plus de 20 000 régions)');
  const out = [];
  kept.forEach((r, i) => {
    // sons générés (*silence, *sine…) : souvent un silence technique (étouffement) ; retirés, signalés
    if (!r.sample || r.sample.startsWith('*')) { dropped.generated++; return; }
    if (/\$\w/.test(r.sample)) throw Object.assign(Error('Fragment SFZ : variables définies par un autre programme ($…)'), { code: 'SFZ_FRAGMENT' });
    // Keep controlled silent microphones and layers: CC can reveal them later.
    // Cahier lot 4 : les volumes des étages s'additionnent en décibels (global + master + groupe + région),
    // sans plafond intermédiaire ; la somme finale est seule bornée (+18 dB).
    let vol=num(r._volumeSum,0)+num(r.volume,0),amp=num(r.amplitude,100);const behavior={version:1,ops:[]};
    const ctrl=n=>controllers.get(Number(n));
    for(const [k,v] of Object.entries(r)){
      let m=/^(?:volume_oncc|gain_oncc|gain_cc)(\d+)$/.exec(k);if(m){const c=ctrl(m[1]);behavior.ops.push({op:'gain',c:c.id,d:c.d,lo:0,hi:Number(v),db:true});}
      m=/^(?:amplitude_oncc|amplitude_cc)(\d+)$/.exec(k);if(m){const c=ctrl(m[1]);behavior.ops.push({op:'gain',c:c.id,d:c.d,lo:0,hi:Number(v)/100});}
    }
    for(const c of controllers.values()){
      if(r['locc'+c.cc]!==undefined||r['hicc'+c.cc]!==undefined)behavior.ops.push({op:'controlGate',c:c.id,d:c.d,lo:num(r['locc'+c.cc],0),hi:num(r['hicc'+c.cc],127)});
      for(const direction of ['in','out']){const lo=r['xf'+direction+'_locc'+c.cc],hi=r['xf'+direction+'_hicc'+c.cc];if(lo!==undefined||hi!==undefined)behavior.ops.push({op:'controlFade',c:c.id,d:c.d,lo:num(lo,direction==='in'?0:127),hi:num(hi,direction==='in'?0:127),direction,curve:r.xf_cccurve||'power'});}
    }
    for(const [suffix,op] of [['vel','velocityFade'],['key','keyFade']])for(const direction of ['in','out']){
      const lo=r['xf'+direction+'_lo'+suffix],hi=r['xf'+direction+'_hi'+suffix];if(lo!==undefined||hi!==undefined)behavior.ops.push({op,lo:lo===undefined?(direction==='in'?0:127):(suffix==='key'?note(lo):Number(lo)),hi:hi===undefined?(direction==='in'?0:127):(suffix==='key'?note(hi):Number(hi)),direction,curve:r['xf_'+suffix+'curve']||'power'});
    }
    if(behavior.ops.length)validateBehavior(behavior);
    if (!(amp > 0.5)) { dropped.silent++; return; }
    vol += 20 * Math.log10(Math.min(400, amp) / 100);
    const root = note(r.pitch_keycenter ?? r.key ?? '60') - noteOffset, lokey = note(r.lokey ?? r.key ?? '0') - noteOffset, hikey = note(r.hikey ?? r.key ?? '127') - noteOffset, lovel = num(r.lovel, 1) <= 1 ? 0 : num(r.lovel, 0), hivel = num(r.hivel, 127);
    const trig=(r.trigger||'attack').toLowerCase(),releaseTrigger=['release','release_key'].includes(trig),pedalTrigger=['pedal','pedal_up'].includes(trig),legatoTrigger=['first','legato'].includes(trig);
    if(releaseTrigger&&['loop_continuous','loop_sustain'].includes(r.loop_mode||r.loopmode))throw Error('SFZ : boucle de release non bornée non prise en charge');
    const loopMode=(releaseTrigger||pedalTrigger)?'one_shot':(r.loop_mode||r.loopmode||'no_loop').toLowerCase(); if (!['no_loop', 'one_shot', 'loop_continuous', 'loop_sustain'].includes(loopMode)) throw Error('Boucle SFZ non prise en charge : ' + loopMode);
    if (r.output !== undefined && r.output !== '0') throw Error('SFZ : sorties multiples non prises en charge');
    const rr = num(r.seq_length, 1), seq = num(r.seq_position, 1), sw = note(r.sw_last);
    const ls = r.loop_start ?? r.loopstart, le = r.loop_end ?? r.loopend;
    const swPrev = note(r.sw_previous);
    const region = {
      ...(releaseTrigger?{trigger:trig,sfzRelease:true,releaseDecayDb:trig==='release'?num(r.rt_decay,0):0}:{}),
      ...(pedalTrigger?{trigger:trig}:{}),
      ...(legatoTrigger?{trigger:trig,legatoMode:trig}:{}),
      ...(swPrev!==undefined?{swPrevious:swPrev}:{}),
      ...(behavior.ops.length?{behavior}:{}),sfzImport:true,id: 'r' + i, root: Math.max(0, Math.min(127, root)), lokey: Math.max(0, Math.min(127, lokey)), hikey: Math.max(0, Math.min(127, hikey)), lovel, hivel, art: sw === undefined ? 'sus' : 'ks_' + sw, seq, rrLength: rr, rrGroup: rr > 1 ? [lokey, hikey, lovel, hivel, sw ?? 'sus', root, r.group_label || '',trig].join(':') : null,
      tune: num(r.tune, 0) + num(r.pitch, 0) + num(r.transpose, 0) * 100, volume: Math.max(-144, Math.min(18, vol)), pan: Math.max(-1, Math.min(1, num(r.pan, 0) / 100)),
      attack: num(r.ampeg_attack, .001), release: num(r.ampeg_release, .05), hold: num(r.ampeg_hold, 0), decay: num(r.ampeg_decay, 0), sustain: num(r.ampeg_sustain, 100) / 100, delay: num(r.ampeg_delay, 0),
      loopExplicit: releaseTrigger||pedalTrigger||(r.loop_mode ?? r.loopmode) !== undefined, offset: num(r.offset, 0), end: r.end === undefined ? null : num(r.end, 0) + 1, loopMode, loopStart: ls === undefined ? null : num(ls, 0), loopEnd: le === undefined ? null : num(le, 0) + 1,
      switchLow: note(r.sw_lokey), switchHigh: note(r.sw_hikey), samplePath: (control.default_path || '') + r.sample, keyswitch: sw, swDefault: note(r.sw_default), label: r.region_label || r.group_label || null,
    };
    const grpId = r.group !== undefined && r.group !== '' && Number(r.group) !== 0 ? String(r.group).trim() : '';
    const offById = r.off_by !== undefined && r.off_by !== '' && Number(r.off_by) !== 0 ? String(r.off_by).trim() : '';
    if (grpId || offById) {
      const modeRaw = (r.off_mode || 'fast').toLowerCase();
      region.decentChoke = { tags: grpId ? ['sfz_g_' + grpId] : [], by: offById ? ['sfz_g_' + offById] : [], mode: modeRaw === 'normal' ? 'normal' : 'fast' };
    }
    const velCurve = {};
    for (const [k, v] of Object.entries(r)) {
      const m = /^amp_velcurve_(\d+)$/.exec(k);
      if (m) { const idx = Number(m[1]), val = Number(v); if (idx >= 1 && idx <= 127 && Number.isFinite(val)) velCurve[idx] = Math.max(0, Math.min(1, val)); }
    }
    if (Object.keys(velCurve).length) region.velCurve = velCurve;
    if (r.amplfo_freq !== undefined && r.amplfo_depth !== undefined) {
      const frequency = num(r.amplfo_freq, 0), depthDb = num(r.amplfo_depth, 0);
      if (Number.isFinite(frequency) && frequency > 0 && Number.isFinite(depthDb)) {
        region.ampLfo = { frequency, depthDb, delay: num(r.amplfo_delay, 0), ...(r.amplfo_fade !== undefined ? { fade: num(r.amplfo_fade, 0) } : {}) };
      }
    }
    if (r.pitchlfo_depth !== undefined || r.pitchlfo_freq !== undefined) {
      const freq = Math.max(0, Math.min(20, num(r.pitchlfo_freq, 5)));
      const depth = Math.max(-1200, Math.min(1200, num(r.pitchlfo_depth, 0)));
      const delay = Math.max(0, Math.min(10, num(r.pitchlfo_delay, 0)));
      const fade = Math.max(0, Math.min(10, num(r.pitchlfo_fade, 0)));
      region.pitchLfo = { freq, depth, frequency: freq, depthCents: depth, delay, fade };
    }
    if (r.pitcheg_depth !== undefined && num(r.pitcheg_depth, 0) !== 0) {
      region.pitchEg = {
        depth: Math.max(-12000, Math.min(12000, num(r.pitcheg_depth, 0))),
        attack: Math.max(0, Math.min(60, num(r.pitcheg_attack, 0))),
        decay: Math.max(0, Math.min(60, num(r.pitcheg_decay, 0))),
        release: Math.max(0, Math.min(60, num(r.pitcheg_release, 0))),
      };
    }
    const vel2 = {};
    for (const k of ['attack', 'decay', 'sustain', 'release', 'hold']) {
      const v = r['ampeg_vel2' + k];
      if (v !== undefined && Number.isFinite(Number(v))) vel2[k] = Number(v);
    }
    if (Object.keys(vel2).length) region.vel2 = vel2;
    if (r.amp_keytrack !== undefined) region.ampKeytrack = Math.max(-12, Math.min(12, num(r.amp_keytrack, 0)));
    if (r.amp_keycenter !== undefined) region.ampKeycenter = Math.max(0, Math.min(127, note(r.amp_keycenter)));
    if (r.amp_random !== undefined) region.ampRandom = Math.max(0, Math.min(24, num(r.amp_random, 0)));
    if (r.pitch_random !== undefined) region.pitchRandom = Math.max(0, Math.min(1200, num(r.pitch_random, 0)));
    if (r.off_time !== undefined) region.offTime = Math.max(0, Math.min(10, num(r.off_time, 0)));
    if (r.bend_up !== undefined) region.bendUp = Math.max(-12000, Math.min(12000, num(r.bend_up, 200)));
    if (r.bend_down !== undefined) region.bendDown = Math.max(-12000, Math.min(12000, num(r.bend_down, -200)));
    if(releaseTrigger&&(!Number.isFinite(region.releaseDecayDb)||region.releaseDecayDb<0||region.releaseDecayDb>200))throw Error('SFZ : rt_decay hors limites');if (r.pitch_keytrack !== undefined) region.scaleTuning = num(r.pitch_keytrack, 100);
    if (r.amp_veltrack !== undefined) { region.velocityMode = 'linear'; region.ampVelTrack = Math.max(0, Math.min(1, num(r.amp_veltrack, 100) / 100)); }
    const sfzFilters = [parseFilterSlot(r, 1, ctrl), parseFilterSlot(r, 2, ctrl)].filter(Boolean);
    if (sfzFilters.length) region.sfzFilters = sfzFilters;
    if (r.cutoff !== undefined && (!r.fil_type || /^lpf/.test(r.fil_type))) { region.filterHz = num(r.cutoff, 20000); region.filterQ = num(r.resonance, 0) + BUTTERWORTH_LP_Q_DB;
      // 3.29.39 / 5.7 : pente écrite par l'auteur (1, 2, 4 ou 6 pôles natifs)
      if (/^lpf_1p$/.test(r.fil_type || '')) region.filterPoles = 1;
      else if (/^lpf_4p$/.test(r.fil_type || '')) region.filterPoles = 4;
      else if (/^lpf_6p$/.test(r.fil_type || '')) region.filterPoles = 6; }
    if (r.delay !== undefined) region.sampleDelay = Math.max(0, Math.min(10, num(r.delay, 0)));
    if (![region.root, region.lokey, region.hikey, lovel, hivel].every(x => Number.isInteger(x) && x >= 0 && x <= 127) || region.lokey > region.hikey || lovel > hivel || !Number.isInteger(rr) || rr < 1 || rr > 100 || seq < 1 || seq > rr || ![region.tune, region.volume, region.pan, region.attack, region.release, region.hold, region.decay, region.sustain, region.delay, region.offset].every(Number.isFinite) || Math.abs(region.tune) > 4800 || region.attack < 0 || region.release < 0 || Math.max(region.attack, region.release, region.hold, region.decay, region.delay) > 60 || region.sustain < 0 || region.sustain > 1 || region.offset < 0) throw Error('Région SFZ hors limites');
    out.push(region);
  });
  return { out, dropped };
  };
  // 3.29.38 : une seule construction. Les trois passes (réglages par défaut, volumes CC au maximum, conditions de CC
  // ignorées) produisaient le même résultat depuis que les CC sont des portes à l'attaque : la même analyse était
  // refaite trois fois quand rien ne sonnait, et leurs messages n'apparaissaient jamais.
  const { out, dropped } = build();
  if(out.length&&out.every(r=>r.trigger==='release'||r.trigger==='release_key')) throw Error('SFZ : uniquement des sons de relâchement (trigger=release) ; rien à jouer');
  if (!out.length && dropped.generated && !regions.some(r => r.sample && !r.sample.startsWith('*'))) throw Error('SFZ : uniquement des sons générés (*sine, *noise…) ; rien à importer');
  if (!out.length && !/<control>/i.test(text)) throw Object.assign(Error('Fragment SFZ sans région jouable seul (inclus par un autre programme)'), { code: 'SFZ_FRAGMENT' });
  if (!out.length) throw Error('SFZ : aucune région audible avec les réglages par défaut');
  out.forEach((r, i) => { r.id = 'r' + i; });
  return {controls:[...controllers.values()], regions: out, name: global.global_label || master.master_label || 'Instrument SFZ', keyswitches: [...new Set(out.map(r => r.keyswitch).filter(x => x !== undefined))], ignored: [...ignored].sort(), dropped };
}

// 3.17.1 : allègement d'une banque trop grosse pour la tablette (budget de sons). Les régions sont prises par
// ordre d'importance : d'abord une prise par note et une nuance moyenne-forte sur tout le clavier, puis les
// nuances extrêmes, les nuances intermédiaires, et enfin les prises alternées (round-robin). Quand le budget est
// atteint, le reste est laissé de côté ; les plages de nuances gardées sont étirées pour ne laisser aucun trou et
// les alternances renumérotées.
export function priorityOrder(regions) {
  const groups = new Map();
  regions.forEach(r => { const k = [r.lokey, r.hikey, r.art,r.trigger||'attack'].join(':'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  const rank = new Map();
  groups.forEach(list => {
    const vels = [...new Set(list.map(r => r.lovel + '-' + r.hivel))].sort((a, b) => parseInt(a) - parseInt(b)), n = vels.length, order = [];
    const push = i => { if (i >= 0 && i < n && !order.includes(i)) order.push(i); };
    push(Math.round((n - 1) * 0.7)); push(0); push(n - 1);
    for (let step = 2; order.length < n && step < 64; step *= 2) for (let j = 1; j < step; j += 2) push(Math.round((n - 1) * j / step));
    for (let i = 0; i < n; i++) push(i);
    list.forEach(r => rank.set(r, order.indexOf(vels.indexOf(r.lovel + '-' + r.hivel))));
  });
  return regions.map((r, i) => ({ r, i, key: (r.seq - 1) * 1000 + rank.get(r) * 10 })).sort((a, b) => a.key - b.key || a.i - b.i).map(x => x.r);
}
export function repairSelection(kept) {
  // nuances : chaque plage gardée s'étend jusqu'à la suivante (de 0 à 127)
  const groups = new Map();
  kept.forEach(r => { const k = [r.lokey, r.hikey, r.art, r.seq,r.trigger||'attack'].join(':'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  groups.forEach(list => {
    const ranges = [...new Set(list.map(r => r.lovel))].sort((a, b) => a - b);
    list.forEach(r => { const j = ranges.indexOf(r.lovel); r.lovel = j === 0 ? 0 : r.lovel; r.hivel = j === ranges.length - 1 ? 127 : ranges[j + 1] - 1; });
  });
  // alternances : renumérotées parmi les prises gardées
  const rr = new Map();
  kept.filter(r => r.rrLength > 1).forEach(r => { const k = [r.lokey, r.hikey, r.lovel, r.art, r.root,r.trigger||'attack'].join(':'); if (!rr.has(k)) rr.set(k, []); rr.get(k).push(r); });
  rr.forEach(list => { const seqs = [...new Set(list.map(r => r.seq))].sort((a, b) => a - b); list.forEach(r => { r.seq = seqs.indexOf(r.seq) + 1; r.rrLength = seqs.length; r.rrGroup = seqs.length > 1 ? [r.lokey, r.hikey, r.lovel, r.hivel, r.art, r.root].join(':') : null; }); });
  kept.forEach((r, i) => { r.id = 'r' + i; });
  return kept;
}


