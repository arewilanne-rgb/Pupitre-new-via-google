// Table de mixage du DAW : une tranche par piste (fader, panoramique, mute, solo, vu-mètre) et le master.
import { h, svg, ICONS, haptic, toast, sheet } from '../ui.js';
import { busLevel, masterLevel, activeVoices, setBusParams, setVolume, transport, setTrackStage, stageDepthOf } from '../audio.js';
import { state, update, updateSettings, save } from '../state.js';
import { inst } from '../instruments.js';
import { getFocus } from './engine.js';
import { hasAuto, trackGain } from './song.js';
import { openFxConsole } from '../fxui.js';
import { openFxAudit } from './fx-audit-ui.js';
import { openSendRoom, sendRoomLabel } from './send-room-ui.js';
import { openOrchestraCheck } from './orchestra-ui.js';
import { openTonePanel, presetLabel } from './toneui.js';
import { openFxRackSheet, fxCount } from './fxrackui.js';
import { openAutoMix } from './automixui.js';
import { openSignatureSheet, songSignatureLabel } from './signatures.js';
import { applyExpressivePhraseToTrack, PHRASE_STYLES, restoreOriginalPhrase } from './phrasing.js';

const dB = v => (v <= 0.001 ? '−∞' : (20 * Math.log10(v)).toFixed(1).replace('-', '−') + ' dB');
const stageLabel = d => (d < 0.34 ? 'Devant' : d < 0.67 ? 'Milieu' : 'Fond');

function openTrackPhraseSheet(track, onDone) {
  const ordered = [
    ...PHRASE_STYLES.filter(s => s.id === 'cinema'),
    ...PHRASE_STYLES.filter(s => s.id !== 'cinema'),
  ];
  sheet(`Phrasé · ${track.name}`, (body, close) => {
    body.append(
      h('p', { class: 'sheet-text' }, 'Applique un phrasé expressif non destructif à tous les clips MIDI de cette piste (arches, respirations, swells CC11 et CC1).'),
      h('div', { class: 'composer-choices' }, ordered.map(st => h('button', {
        class: 'composer-choice' + (st.id === 'cinema' ? ' on' : ''),
        style: st.id === 'cinema' ? { borderColor: 'var(--brass)' } : null,
        onclick: () => {
          let stats = { clips: 0, phrases: 0, swells: 0, breaths: 0 };
          update(pr => { stats = applyExpressivePhraseToTrack(pr.song, track.id, st.id, { amount: 0.78, withCurves: true }); });
          haptic('success');
          if (!stats.clips) toast('Aucun clip MIDI à phraser sur cette piste');
          else toast(`Phrasé « ${st.name} » (${stats.clips} clip${stats.clips > 1 ? 's' : ''}, ${stats.swells} swell${stats.swells > 1 ? 's' : ''})`, 'gold');
          close();
          if (onDone) onDone();
        },
      }, h('div', {},
        h('b', {}, st.id === 'cinema' ? '✨ ' + st.name : st.name),
        h('span', {}, st.help))))),
      h('div', { class: 'row-end' },
        h('button', {
          class: 'btn ghost',
          onclick: () => {
            let clips = 0;
            update(pr => {
              const x = pr.song.tracks.find(y => y.id === track.id);
              if (!x) return;
              for (const c of (x.clips || [])) {
                if (c.audio || !c.notes?.length) continue;
                c.notes = restoreOriginalPhrase(c.notes);
                clips++;
              }
            });
            haptic('tap');
            toast(clips ? 'Notes MIDI brutes restaurées' : 'Aucun clip MIDI sur cette piste');
            close();
            if (onDone) onDone();
          },
        }, 'Restaurer brut')));
  });
}

// Fader vertical tactile (0 à 1,25)
function fader(value, onInput, onCommit, label) {
  const MAX = 1.25;
  const track = h('div', { class: 'fader', role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(MAX), 'aria-valuenow': String(value) });
  const thumb = h('div', { class: 'fader-thumb' });
  const fill = h('div', { class: 'fader-fill' });
  const unity = h('div', { class: 'fader-unity' });
  track.append(fill, unity, thumb);
  const place = v => {
    const p = Math.max(0, Math.min(1, v / MAX));
    thumb.style.bottom = `calc(${p * 100}% - 11px)`;
    fill.style.height = (p * 100) + '%';
    unity.style.bottom = (1 / MAX * 100) + '%';
    track.setAttribute('aria-valuenow', v.toFixed(2));
  };
  place(value);
  let v = value;
  const fromY = e => {
    const r = track.getBoundingClientRect();
    return Math.max(0, Math.min(MAX, (1 - (e.clientY - r.top) / r.height) * MAX));
  };
  track.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { track.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    v = fromY(e); place(v); onInput(v);
    const move = ev => { v = fromY(ev); if (Math.abs(v - 1) < 0.03) v = 1; place(v); onInput(v); };
    const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); onCommit(v); };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);
  });
  track.addEventListener('dblclick', () => {
    v = 1; place(1); onInput(1); onCommit(1); haptic('select');
  });
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { v = Math.max(0, Math.min(MAX, v + (e.key === 'ArrowUp' ? 0.05 : -0.05))); place(v); onInput(v); onCommit(v); }
  });
  track.set = place;
  return track;
}

export function mixerPanel({ onSelect } = {}) {
  const el = h('div', { class: 'mixer' });
  const meters = [];
  let raf = 0;
  const makeMeter = id => {
    const bar = h('span', { class: 'mx-bar' });
    const peakEl = h('i', { class: 'mx-peak' });
    const clipEl = h('b', { class: 'mx-clip', title: 'Écrêtage (toucher pour effacer)' });
    const mObj = { id, el: bar, peakEl, clipEl, k: -1, pk: -1, peakK: 0, peakAt: 0, hot: false, clipped: false };
    const box = h('div', { class: 'mx-meter', onclick: () => { mObj.clipped = false; clipEl.classList.remove('on'); } }, bar, peakEl, clipEl);
    meters.push(mObj);
    return box;
  };
  const draw = () => {
    const prevScroll = el.scrollLeft;
    const song = state.project.song;
    el.innerHTML = '';
    meters.length = 0;
    song.tracks.forEach(t => {
      const I = inst(t.inst);
      const val = h('span', { class: 'mx-db mono' }, dB(t.vol));
      const meter = makeMeter(t.id);
      const depth = Number.isFinite(t.stageDepth) ? t.stageDepth : (stageDepthOf(t.inst) ?? 0.35);
      let curVol = t.vol, curPan = t.pan || 0;
      const applyStrip = () => {
        const s = state.project.song, liveT = s.tracks.find(x => x.id === t.id) || t;
        const vol = hasAuto(liveT, 'vol') ? 1 : curVol;
        const f = getFocus();
        const g = f && f.only ? (liveT.id === f.only ? vol : 0) : (trackGain(s, { ...liveT, vol }) > 0 ? vol : 0);
        setBusParams(t.id, { gain: g, pan: curPan, frozen: !!liveT.freeze });
      };
      el.append(h('section', { class: 'strip' + (t.mute ? ' muted' : '') + (t.solo ? ' solo' : ''), style: { '--tc': t.color } },
        h('button', { class: 'mx-name', onclick: () => onSelect && onSelect(t.id) }, h('b', {}, t.name), h('small', {}, t.type==='audio'?'Audio':I ? I.nom : '')),
        t.type !== 'audio' ? h('button', { class: 'mx-amb' + (presetLabel(t) ? ' on' : ''), title: 'Ambiance du son', onclick: () => openTonePanel(t.id, { onChange: () => draw() }) }, presetLabel(t) || 'Ambiance') : h('span', { class: 'mx-amb off' }, ''),
        t.type !== 'audio' ? h('button', { class: 'mx-amb mx-fxb', title: 'Phrasé expressif sur tous les clips MIDI', onclick: () => openTrackPhraseSheet(t, () => draw()) }, '✨ Phrasé') : null,
        h('button', { class: 'mx-amb mx-fxb' + (fxCount(t) ? ' on' : ''), title: 'Effets de la piste', onclick: () => openFxRackSheet({ trackId: t.id }) }, fxCount(t) ? `FX ${fxCount(t)}` : '+ FX'),
        h('div', { class: 'mx-pan' },
          h('input', {
            type: 'range', min: '-1', max: '1', step: '0.05', value: t.pan || 0, class: 'range', id: 'pan-' + t.id, 'aria-label': 'Panoramique ' + t.name,
            oninput: e => { curPan = +e.target.value; e.target.nextSibling.textContent = panLabel(curPan); applyStrip(); },
            onchange: e => { const v = +e.target.value; curPan = v; update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.pan = v; }); },
            ondblclick: e => { e.target.value = '0'; curPan = 0; e.target.nextSibling.textContent = 'C'; haptic('select'); applyStrip(); update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.pan = 0; }); },
          }),
          h('span', { class: 'mx-panval mono' }, panLabel(t.pan || 0))),
        h('div', { class: 'mx-pan', title: 'Distance 3D sur la scène (Devant / Milieu / Fond)' },
          h('input', {
            type: 'range', min: '0', max: '1', step: '0.05', value: depth, class: 'range', id: 'dist-' + t.id, 'aria-label': 'Distance 3D ' + t.name,
            oninput: e => { const v = +e.target.value; e.target.nextSibling.textContent = stageLabel(v); setTrackStage(t.id, t.type === 'audio' ? null : t.inst, v); },
            onchange: e => { const v = Math.round(+e.target.value * 100) / 100; update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.stageDepth = v; }); },
          }),
          h('span', { class: 'mx-panval mono' }, stageLabel(depth))),
        h('div', { class: 'mx-body' },
          fader(t.vol, v => { curVol = v; val.textContent = dB(v); applyStrip(); }, v => { curVol = v; update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.vol = Math.round(v * 100) / 100; }); }, 'Volume ' + t.name),
          meter),
        val,
        h('div', { class: 'mx-ms' },
          h('button', { class: 'mix-btn' + (t.mute ? ' on' : ''), 'aria-pressed': t.mute ? 'true' : 'false', 'aria-label': 'Couper ' + t.name, onclick: () => { haptic('tap'); update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.mute = !x.mute; }); } }, 'M'),
          h('button', { class: 'mix-btn' + (t.solo ? ' on solo' : ''), 'aria-pressed': t.solo ? 'true' : 'false', 'aria-label': 'Solo ' + t.name, onclick: () => { haptic('tap'); update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.solo = !x.solo; }); } }, 'S'))));
    });
    // tranche master
    const mval = h('span', { class: 'mx-db mono' }, dB(state.settings.volume));
    const mmeter = makeMeter('__master');
    el.append(h('section', { class: 'strip master' },
      h('div', { class: 'mx-name' }, h('b', {}, 'Master'), h('small', {}, 'Sortie')),
      h('button', { class: 'btn small mx-fx mx-auto', title: 'Volumes, panoramiques et espace réglés d\'après le rôle de chaque piste', onclick: () => openAutoMix({ onApplied: () => draw() }) }, svg(ICONS.wand), 'Mixage auto'),
      h('button', { class: 'btn small' + (state.project.song.signature ? ' on' : ''), title: 'Signature artistique globale du morceau (salle, émotion, mastering, profondeur)', onclick: () => openSignatureSheet({ onApplied: () => draw() }) }, 'Signature : ' + songSignatureLabel(state.project.song)),
      h('button', { class: 'btn small' + (state.project.song.sendRoom ? ' on' : ''), title: 'Salle de réverbération partagée par toutes les pistes', onclick: () => openSendRoom(() => draw()) }, 'Salle : ' + sendRoomLabel(state.project.song)),
      h('button', { class: 'btn small mx-fx', onclick: () => openFxConsole() }, svg(ICONS.fx), 'Effets'),
      h('button', { class: 'btn small', onclick: () => openFxAudit() }, 'Vérifier les effets'),
      h('button', { class: 'btn small', title: 'Registres, bas-médium encombré, mélodie couverte, tessitures', onclick: () => openOrchestraCheck() }, 'Orchestration'),
      h('button', { class: 'mx-amb mx-fxb' + (((state.project.song.masterFx || []).filter(f => f.on !== false).length) ? ' on' : ''), onclick: () => openFxRackSheet({}) }, (state.project.song.masterFx || []).length ? `Inserts (${(state.project.song.masterFx || []).length})` : '+ Inserts'),
      h('button', { class: 'mx-amb mx-fxb mx-mst' + (((state.project.song.mastering || {}).fx || []).length && (state.project.song.mastering || {}).on !== false ? ' on' : ''), title: 'Mastering : volume final, couleur et largeur du morceau', onclick: () => window.pupitreOpenMastering && window.pupitreOpenMastering() }, ((state.project.song.mastering || {}).fx || []).length ? 'Mastering ✓' : '+ Mastering'),
      h('div', { class: 'mx-body' },
        fader(state.settings.volume, v => { setVolume(v); mval.textContent = dB(v); }, v => updateSettings(x => { x.volume = Math.round(v * 100) / 100; }), 'Volume général'),
        mmeter),
      mval));
    el.scrollLeft = prevScroll;
    if (prevScroll > 0 && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { if (el.isConnected) el.scrollLeft = prevScroll; });
    }
  };
  // vu-mètres : échelle verticale (transform, sans recalcul de mise en page), 30 images/s en lecture
  // ou lorsqu'une voix live joue, avec maintien crête 1,2 s et voyant clip réinitialisable au toucher
  let last = 0, idle = false, idleT = 0;
  const tick = now => {
    const liveActive = transport.playing || activeVoices() > 0;
    if (liveActive || !idle) {
      if (liveActive && now - last < 33) { raf = requestAnimationFrame(tick); return; }
      last = now;
      meters.forEach(m => {
        const lv = liveActive ? (m.id === '__master' ? masterLevel() : busLevel(m.id)) : 0;
        const k = Math.min(1, Math.max(0, (20 * Math.log10(Math.max(lv, 1e-4)) + 48) / 48));
        const key = Math.round(k * 200);
        if (m.k !== key) { m.k = key; m.el.style.transform = `scaleY(${key / 200})`; }
        const hot = lv > 0.9;
        if (m.hot !== hot) { m.hot = hot; m.el.classList.toggle('hot', hot); }
        if (k >= m.peakK) { m.peakK = k; m.peakAt = now; }
        else if (now - m.peakAt > 1200) { m.peakK = Math.max(k, m.peakK - 0.015); }
        const pk = Math.round(m.peakK * 200);
        if (m.pk !== pk) {
          m.pk = pk;
          m.peakEl.style.bottom = (pk / 2) + '%';
          m.peakEl.style.opacity = m.peakK > 0.01 ? '1' : '0';
        }
        if (lv >= 0.995 && !m.clipped) {
          m.clipped = true;
          m.clipEl.classList.add('on');
        }
      });
      idle = !liveActive;
    }
    if (liveActive) raf = requestAnimationFrame(tick);
    else idleT = setTimeout(() => { raf = requestAnimationFrame(tick); }, 250);
  };
  const wake = () => {
    if (transport.playing) meters.forEach(m => { m.clipped = false; m.clipEl.classList.remove('on'); });
    idle = false; clearTimeout(idleT); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  };
  document.addEventListener('transport', wake);
  draw();
  raf = requestAnimationFrame(tick);
  el.refresh = () => { draw(); wake(); };
  el.destroy = () => { cancelAnimationFrame(raf); clearTimeout(idleT); document.removeEventListener('transport', wake); };
  return el;
}

function panLabel(p) {
  if (Math.abs(p) < 0.04) return 'C';
  return (p < 0 ? 'G ' : 'D ') + Math.round(Math.abs(p) * 100);
}


