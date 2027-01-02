// Feuille « Mastering » : chaîne de fin de morceau (après la console d'effets), mesure du volume en direct,
// presets, mastering automatique et comparaison avec / sans à volume égal.
import { h, svg, ICONS, haptic, toast, sheet, seg } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { EFFECTS, defaultParams, MASTER_ORDER } from '../fxrack.js';
import { setMastering, loudnessMeter, transport, setVolume, setFinish, setHeadphoneCrossfeed, setMonitorDim, setMonitorMono, monitorInfo } from '../audio.js';
import { uid } from './song.js';
import { rackCard } from './fxrackui.js';
import { TARGETS, MASTER_PRESETS, autoMaster, verifyFullMaster, referenceChain, fmtLufs } from './automaster.js';

// Canonical definitions live in automaster.js (includes 'neoclassique_velours' and 'onirique_soie').
export { MASTER_PRESETS };

let lastReport = null; // résultat du dernier mastering automatique (avant / après), pour la comparaison à volume égal
let lastFullVerify = null; // dernier rapport intégral verifyFullMaster sur tout le morceau

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0';
  const m = Math.floor(sec / 60), s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export function masteringOf(song) { return song.mastering || { on: true, preset: '', target: -14, fx: [] }; }
export function masteringCount(song) { const m = song.mastering; return m && m.on !== false ? (m.fx || []).filter(f => f.on !== false).length : 0; }
export function activeCeiling(m) {
  const fx = m?.fx || [];
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    if (f && f.on !== false && (f.type === 'mlimit' || f.type === 'studiolimit') && Number.isFinite(f.params?.ceiling)) return f.params.ceiling;
  }
  return -1;
}

// opts : { renderRaw() → Promise<AudioBuffer> (morceau avant mastering), process(buffer, chaîne) → Promise<AudioBuffer>, togglePlay() }
export function openMasteringSheet(opts = {}) {
  let adding = false, busy = false, status = '', equal = true;
  const baseVol = () => (state.settings.volume ?? 0.9);
  const read = () => masteringOf(state.project.song);
  const write = (patch, history = true) => {
    const next = { ...read(), ...patch };
    next.fx = JSON.parse(JSON.stringify(next.fx || []));
    if (!history) { setMastering(next); return; }
    update(pr => { pr.song.mastering = next; });
  };
  const writeFx = (list, history = true) => write({ fx: list }, history);
  // à volume égal : la version masterisée est baissée de l'écart mesuré, pour juger le son et non le volume
  const gainDiff = () => (lastReport && Number.isFinite(lastReport.after.lufs - lastReport.before.lufs) ? lastReport.after.lufs - lastReport.before.lufs : 0);
  const applyEqual = () => {
    const m = read(), diff = gainDiff();
    setVolume(equal && m.on !== false && diff > 0 ? baseVol() * Math.pow(10, -diff / 20) : baseVol());
  };

  let timer = 0, meterEls = null;
  const onTransport = e => {
    if (e.detail && e.detail.playing) loudnessMeter()?.reset();
    if (meterEls) { meterEls.play.innerHTML = ''; meterEls.play.append(svg(transport.playing ? ICONS.stop : ICONS.play), h('span', {}, transport.playing ? 'Arrêter' : 'Écouter')); }
  };
  document.addEventListener('transport', onTransport);

  sheet('Mastering', (body, close) => {
    const meter = () => {
      const val = k => h('div', { class: 'lm-val' }, h('small', {}, k[0]), h('b', { class: 'mono', 'data-k': k[1] }, '–'), h('span', {}, k[2]));
      const gauge = h('div', { class: 'lm-gauge' }, h('span', { class: 'lm-fill' }), h('span', { class: 'lm-target' }));
      const play = h('button', { class: 'btn small', onclick: () => { haptic('tap'); opts.togglePlay && opts.togglePlay(); } }, svg(transport.playing ? ICONS.stop : ICONS.play), h('span', {}, transport.playing ? 'Arrêter' : 'Écouter'));
      const box = h('div', { class: 'lm' },
        h('div', { class: 'lm-row' }, val(['Momentané', 'm', 'LUFS']), val(['Court terme', 's', 'LUFS']), val(['Intégré', 'i', 'LUFS']), val(['Crête', 'p', 'dB'])),
        gauge,
        h('div', { class: 'lm-foot' }, play, h('span', { class: 'fine lm-hint' }, 'Mesure avant adaptation des haut-parleurs ; le mastering est repris dans l’export.')));
      meterEls = { box, gauge, play };
      return box;
    };
    const tick = () => {
      const L = loudnessMeter();
      if (!L || !meterEls || !meterEls.box.isConnected) return;
      const r = L.read(), t = read().target ?? -14, ceil = activeCeiling(read());
      const set = (k, v, bad) => { const el = meterEls.box.querySelector(`[data-k="${k}"]`); if (el) { el.textContent = fmtLufs(v); el.classList.toggle('bad', !!bad); } };
      set('m', r.momentary); set('s', r.short); set('i', r.integrated); set('p', r.peak > -100 ? r.peak : -Infinity, r.peak > ceil + 0.1);
      const pos = v => Math.max(0, Math.min(100, (v + 36) / 30 * 100)); // échelle −36 … −6 LUFS
      meterEls.gauge.firstChild.style.width = (Number.isFinite(r.short) ? pos(r.short) : 0) + '%';
      meterEls.gauge.firstChild.classList.toggle('over', Number.isFinite(r.short) && r.short > t + 1);
      meterEls.gauge.lastChild.style.left = pos(t) + '%';
    };
    timer = setInterval(tick, 150);

    const draw = () => {
      body.innerHTML = '';
      const m = read(), list = m.fx || [], diff = gainDiff();
      body.append(...[
        h('div', { class: 'row-gap mst-ab' },
          seg([
            { value: true, label: 'A · Masterisé' },
            { value: false, label: 'B · Brut (volume égal)' },
          ], m.on !== false, v => { haptic('select'); write({ on: v }); applyEqual(); draw(); }),
          lastReport ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: equal ? true : null, onchange: e => { equal = e.target.checked; applyEqual(); draw(); } }), h('span', {}, equal && diff > 0 ? `Volume égal (−${diff.toFixed(1).replace('.', ',')} dB)` : 'Volume égal')) : h('span', { class: 'fine' }, 'A/B calibré après mastering auto')),
        h('p', { class: 'sheet-text' }, 'Le mastering est la dernière étape : il donne au morceau entier son volume final, sa couleur et sa largeur. L’équilibre perçu dépend aussi des enceintes et de la pièce ; augmenter le mastering ne garantit pas plus de détail sur la tablette.'),
        !list.some(f => f.on !== false) || m.on === false ? h('div', { class: 'mst-finish' },
          h('button', { class: 'rg-toggle' + (state.settings.finish !== false ? ' on' : ''), 'aria-pressed': String(state.settings.finish !== false), onclick: () => { const v = state.settings.finish === false; updateSettings(x => { x.finish = v; }); setFinish(v); draw(); } }, h('span', { class: 'rg-box' }), 'Finition automatique'),
          h('span', { class: 'fine' }, state.settings.playbackFidelity!==false?'Contournée tant que l’écoute fidèle est activée.':state.settings.finish !== false ? 'Active tant que le mastering est vide : égaliseur doux, légère colle parallèle, volume amené vers −14 LUFS, limiteur True-Peak sans distorsion.' : 'Désactivée : le morceau sort tel quel.')) : null,
        meter(),
        h('p', { class: 'sheet-label' }, 'Volume visé'),
        seg(TARGETS.map(t => ({ value: t.value, label: t.label })), m.target ?? -14, v => { write({ target: v }); draw(); }),
        h('p', { class: 'fine' }, (TARGETS.find(t => t.value === (m.target ?? -14)) || TARGETS[0]).aide),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn primary mst-auto' + (busy ? ' loading' : ''), disabled: busy ? true : null, onclick: runAuto }, svg(ICONS.wand), busy ? (status || 'Analyse…') : 'Mastering automatique'),
          opts.renderRaw ? h('button', { class: 'btn' + (busy ? ' loading' : ''), disabled: busy ? true : null, onclick: runFullVerify }, 'Vérifier tout le morceau') : null,
          opts.renderRaw ? h('button', { class: 'btn' + (busy ? ' loading' : ''), disabled: busy ? true : null, onclick: runReference }, 'Caler sur une référence') : null),
        (() => {
          const mon = monitorInfo();
          return h('div', { class: 'row-gap wrap mst-monitor' },
            h('span', { class: 'fine' }, 'Écoute :'),
            h('button', { class: 'btn small' + (mon.mono ? ' on' : ''), 'aria-pressed': String(!!mon.mono), onclick: () => { haptic('tap'); setMonitorMono(!mon.mono); draw(); } }, 'Mono'),
            h('button', { class: 'btn small' + (mon.dim ? ' on' : ''), 'aria-pressed': String(!!mon.dim), onclick: () => { haptic('tap'); setMonitorDim(!mon.dim); draw(); } }, 'Dim −15 dB'),
            h('button', { class: 'btn small' + (mon.crossfeed ? ' on' : ''), 'aria-pressed': String(!!mon.crossfeed), onclick: () => { haptic('tap'); setHeadphoneCrossfeed(!mon.crossfeed); draw(); } }, 'Crossfeed casque'));
        })(),
        lastReport ? report(lastReport) : null,
        lastFullVerify ? fullVerifyCard(lastFullVerify) : null,
        h('p', { class: 'sheet-label' }, 'Presets'),
        h('div', { class: 'fx-add-grid' }, MASTER_PRESETS.map(p => h('button', {
          class: 'fx-add recipe' + (m.preset === p.id ? ' on' : ''),
          onclick: () => { haptic('select'); write({ on: true, preset: p.id, fx: p.chain() }); lastReport = null; lastFullVerify = null; equal = true; applyEqual(); toast(`Preset « ${p.nom} »`, 'gold'); draw(); },
        }, h('b', {}, p.nom), h('small', {}, p.aide)))),
        h('p', { class: 'sheet-label' }, list.length ? `Chaîne de mastering (${list.length} module${list.length > 1 ? 's' : ''})` : 'Chaîne de mastering')].filter(Boolean));
      if (!list.length && !adding) body.append(h('p', { class: 'fine' }, 'Aucun module : choisis un preset, lance le mastering automatique ou ajoute des modules un par un.'));
      list.forEach((fx, i) => body.append(rackCard(list, fx, i, (l, hist = true) => writeFx(l, hist), draw)));
      if (adding) {
        const add = type => { haptic('select'); adding = false; const l = list.concat([{ id: uid('fx'), type, on: true, params: defaultParams(type) }]); writeFx(sortMaster(l, type)); draw(); };
        body.append(h('p', { class: 'mini-label' }, 'Modules de mastering'),
          h('div', { class: 'fx-add-grid' }, MASTER_ORDER.map(t => h('button', { class: 'fx-add', onclick: () => add(t) }, h('b', {}, EFFECTS[t].nom), h('small', {}, EFFECTS[t].aide)))),
          h('p', { class: 'mini-label' }, 'Autres effets'),
          h('div', { class: 'fx-add-grid' }, Object.keys(EFFECTS).filter(t => !EFFECTS[t].master).map(t => h('button', { class: 'fx-add', onclick: () => add(t) }, h('b', {}, EFFECTS[t].nom), h('small', {}, EFFECTS[t].aide)))),
          h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: () => { adding = false; draw(); } }, 'Annuler')));
      } else {
        body.append(h('div', { class: 'row-end' },
          list.length ? h('button', { class: 'btn ghost', onclick: () => { write({ fx: [], preset: '' }); lastReport = null; equal = false; applyEqual(); draw(); toast('Mastering retiré'); } }, 'Tout retirer') : null,
          h('button', { class: 'btn', onclick: () => { adding = true; draw(); } }, svg(ICONS.plus), 'Ajouter un module')));
      }
      body.append(h('p', { class: 'fine' }, 'L\'export WAV du morceau passe par le mastering. L\'export piste par piste (pour Cubase) ne le passe pas : tu masteriseras là-bas.'));
    };

    const report = r => h('div', { class: 'mst-report' },
      h('div', {}, h('small', {}, 'Avant'), h('b', { class: 'mono' }, fmtLufs(r.before.lufs) + ' LUFS'), h('span', { class: 'mono' }, 'crête ' + fmtLufs(r.before.truePeak) + ' dB')),
      h('span', { class: 'mst-arrow' }, '→'),
      h('div', {}, h('small', {}, 'Après'), h('b', { class: 'mono' }, fmtLufs(r.after.lufs) + ' LUFS'), h('span', { class: 'mono' }, 'crête ' + fmtLufs(r.after.truePeak) + ' dB')),
      r.note ? h('p', { class: 'fine' }, r.note) : null);

    const fullVerifyCard = v => {
      const blocks = v.blocks || [];
      const ex = v.exceedances || [];
      const barH = lufs => Number.isFinite(lufs) ? Math.max(8, Math.min(100, Math.round((lufs + 36) / 30 * 100))) : 4;
      return h('div', { class: 'mst-full' + (v.passed ? ' ok' : ' warn') },
        h('div', { class: 'mst-full-head' },
          h('b', {}, v.passed ? 'Vérification intégrale · Conforme' : 'Vérification intégrale · Dépassement détecté'),
          h('span', { class: 'mono fine' }, `${blocks.length} bloc${blocks.length > 1 ? 's' : ''} · ${fmtTime(v.seconds)}`)),
        h('div', { class: 'mst-full-stats' },
          h('span', { class: 'mono' }, `Intégré : ${fmtLufs(v.lufs)} LUFS`),
          h('span', { class: 'mono' }, `Crête ISP ×4 : ${fmtLufs(v.truePeak)} dBTP`),
          h('span', { class: 'mono' }, `Contraste : ${v.contrastDb.toFixed(1).replace('.', ',')} dB`),
          h('span', { class: 'mono' }, `PLR : ${fmtLufs(v.plr)} dB`)),
        blocks.length ? h('div', { class: 'mst-bars', 'aria-label': 'Profil de sonie par bloc sur tout le morceau' },
          blocks.map(b => h('span', {
            class: 'mst-bar' + (b.truePeak > v.ceiling + 0.1 ? ' over' : ''),
            style: { height: barH(b.lufs) + '%' },
            title: `${fmtTime(b.start)}–${fmtTime(b.end)} : ${fmtLufs(b.lufs)} LUFS · crête ${fmtLufs(b.truePeak)} dBTP`,
          }))) : null,
        ex.length
          ? h('div', { class: 'mst-ex-list' },
            h('small', { class: 'mini-label' }, `${ex.length} dépassement${ex.length > 1 ? 's' : ''} au-dessus de ${v.ceiling} dBTP`),
            ...ex.slice(0, 8).map(e => h('div', { class: 'diag-row warn' },
              h('b', { class: 'mono' }, fmtTime(e.at)),
              h('span', { class: 'mono' }, `${fmtLufs(e.db)} dBTP (+${e.overDb.toFixed(2).replace('.', ',')} dB)`))))
          : h('p', { class: 'fine' }, `Aucun dépassement interéchantillon au-dessus de ${v.ceiling} dBTP sur l’ensemble du morceau.`));
    };

    async function runFullVerify() {
      if (busy || !opts.renderRaw) return;
      busy = true; status = 'Vérification intégrale…'; draw();
      try {
        const m = read(), target = m.target ?? -14;
        const raw = await opts.renderRaw();
        const processed = m.on !== false && (m.fx || []).some(f => f.on !== false) && opts.process
          ? await opts.process(raw, m.fx)
          : raw;
        lastFullVerify = verifyFullMaster(processed, { target, ceiling: activeCeiling(m), blockSeconds: 4 });
        haptic(lastFullVerify.passed ? 'success' : 'tap');
        toast(lastFullVerify.passed
          ? `Vérification intégrale OK (${fmtLufs(lastFullVerify.lufs)} LUFS, crête ${fmtLufs(lastFullVerify.truePeak)} dBTP)`
          : `${lastFullVerify.exceedances.length} dépassement(s) détecté(s) — voir horodatages`);
      } catch (e) { toast(e.message || 'Vérification impossible sur cet appareil'); }
      busy = false; status = ''; draw();
    }

    async function runReference() {
      if (busy || !opts.renderRaw) return;
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'audio/*,.wav,.flac,.mp3,.ogg';
      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        busy = true; status = 'Analyse référence…'; draw();
        try {
          const { ensureAudio } = await import('../audio.js');
          const ac = ensureAudio();
          const refBuf = await ac.decodeAudioData((await file.arrayBuffer()).slice(0));
          const raw = await opts.renderRaw();
          const res = await referenceChain(raw, refBuf);
          write({ on: true, preset: 'reference', fx: res.chain });
          lastReport = { before: res.before, after: res.ref, note: `Équilibre aligné sur « ${file.name} » (8 bandes + dynamique).` };
          lastFullVerify = null;
          haptic('success');
          toast(`Référence « ${file.name} » appliquée`, 'gold');
        } catch (e) { toast(e.message || 'Référence invalide (extrait 10 à 30 s)'); }
        busy = false; status = ''; draw();
      };
      input.click();
    }

    async function runAuto() {
      if (busy || !opts.renderRaw) return;
      busy = true; status = 'Analyse…'; draw();
      try {
        const target = read().target ?? -14;
        const res = await autoMaster(opts.renderRaw, opts.process, target, s => { status = s; const b = body.querySelector('.mst-auto'); if (b) b.lastChild.textContent = s; }, { fullVerify: true, ceiling: activeCeiling(read()) });
        const lim = res.chain.find(f => f.type === 'mlimit');
        res.note = res.capped ? `Pour rester propre (sans grésillement ni son écrasé), le volume s'arrête à ${fmtLufs(res.after.lufs)} LUFS : ton morceau a de grands écarts de nuances. Monte le volume du téléphone, ou rapproche les nuances dans le mixage pour aller plus fort.`
          : lim && lim.params.gain >= 12 ? 'Le limiteur travaille beaucoup pour atteindre ce volume : si tu entends le son « pomper » ou s\'écraser, choisis « Nuancé ».'
          : res.before.lufs > target + 1 ? 'Ton morceau était déjà plus fort que la cible : le mastering l\'a un peu baissé et a surtout soigné l\'équilibre.' : '';
        lastReport = res;
        lastFullVerify = res.fullVerification || res.fullVerify || null;
        write({ on: true, preset: 'auto', target, fx: res.chain });
        haptic('success');
        toast(`Mastering appliqué : ${fmtLufs(res.after.lufs)} LUFS`, 'gold');
      } catch (e) { toast(e.message || 'Analyse impossible sur cet appareil'); }
      busy = false; status = ''; draw();
    }
    draw();
  }, { onClose: () => { clearInterval(timer); document.removeEventListener('transport', onTransport); equal = false; setVolume(baseVol()); } });
}

// Range un module ajouté à sa place conseillée (le limiteur reste en dernier)
function sortMaster(list, added) {
  if (!MASTER_ORDER.includes(added)) return list;
  const rank = f => { const i = MASTER_ORDER.indexOf(f.type); return i < 0 ? 3.5 : i; };
  const last = list[list.length - 1];
  const rest = list.slice(0, -1);
  let at = rest.findIndex(f => rank(f) > rank(last));
  if (at < 0) at = rest.length;
  rest.splice(at, 0, last);
  return rest;
}


