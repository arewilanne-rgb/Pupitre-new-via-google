// Piano roll plein écran : dessiner, sélectionner, déplacer, redimensionner, vélocité, quantifier,
// transposer, copier-coller. Les notes justes sont éclairées selon la gamme et l'accord de la mesure.
import { h, svg, ICONS, haptic, toast, seg, sheet } from '../ui.js';
import { state, update, onChange, undo, redo, canUndo, canRedo } from '../state.js';
import { transport, playNote, ensureAudio, preloadInstrument } from '../audio.js';
import { getKey, noteName, scaleNotes } from '../theory.js';
import { inst, artsOf, hitLabel, ART_INFO, ART_CATS } from '../instruments.js';
import { findClip, chordAt, BEATS_PER_BAR, r6, AUTO_PARAMS, autoPoints, autoValue } from './song.js';
import { playSong, stopSong, songPosition, songPositionAhead, heardPosition, refreshScore, setFocus } from './engine.js';
import { playheadAnimator, PLAYHEAD_AHEAD } from './playhead.js';
import { onMidi } from './midiin.js';
import { scaleView, degreeOf, snapPitch, scaleTitle, openScaleSheet } from './scaleview.js';
import { mappedArts } from './bank-arts.js';
import { expressivePhrase, restoreOriginalPhrase, PHRASE_STYLES } from './phrasing.js';
import { autoOrchestrateArticulations } from './expression-gestures.js';

const LO = 0, HI = 127;
const ROWS = HI - LO + 1;
const KB_W = 52;
const CH_H = 20;
const RU_H = 22;
const TOP_H = CH_H + RU_H;
const BLACK = [1, 3, 6, 8, 10];
import { EFFECTS as laneEffects } from '../fxrack.js';
const LANES = [
  { id: 'vel', label: 'Vélocité', short: 'Vél.', color: null },
  { id: 'mod', label: 'CC1 · Mod', short: 'CC1', color: '#5ec8e8' },
  { id: 'expr', label: 'CC11 · Expr', short: 'CC11', color: '#a985f5' },
  { id: 'sustain', label: 'CC64 · Péd.', short: 'CC64', color: '#6fd89c' },
  { id: 'pitch', label: 'Pitch Bend', short: 'Pitch', color: '#f5a962' },
];

export const GRIDS = [
  { value: 1, label: '1/4' },
  { value: 0.5, label: '1/8' },
  { value: 0.25, label: '1/16' },
  { value: 1 / 3, label: '1/8 T' },
  { value: 1 / 6, label: '1/16 T' },
];
const LENS = [
  { value: 0, label: 'Grille' },
  { value: 0.25, label: '♬' },
  { value: 0.5, label: '♪' },
  { value: 1, label: '♩' },
  { value: 2, label: '𝅗𝅥' },
  { value: 4, label: '𝅝' },
];

let clipboard = null;
const prefs = { ppb: 0, rowH: 16, ghost: true, snap: true, mode: 'draw', solo: false, hint: true, lane: 'vel' };
let active = null;

const SHORT_ARTS = new Set(['stac', 'pizz', 'spic', 'marc', 'col_legno', 'bartok', 'short', 'staccatissimo']);

// Pupitre 5.5 : repère les notes potentiellement coupées prématurément dans un clip mélodique
// (tronquées par la fin du clip, étranglées par une reprise immédiate sur la même hauteur, ou anormalement brèves).
export function detectShortenedNotes(notes, clipLen, track = null) {
  const flagged = new Map();
  if (!Array.isArray(notes) || !notes.length) return flagged;
  const instInfo = track?.inst ? inst(track.inst) : null;
  if (track?.role === 'perc' || track?.inst === 'drums' || track?.inst === 'perc' || track?.inst === 'timpani' || instInfo?.group === 'perc') return flagged;
  const trackArt = track?.art || '';
  if (SHORT_ARTS.has(trackArt)) return flagged;
  const byPitch = new Map();
  for (const n of notes) {
    if (!n || !Number.isFinite(n.t) || !Number.isFinite(n.d)) continue;
    let list = byPitch.get(n.m);
    if (!list) { list = []; byPitch.set(n.m, list); }
    list.push(n);
  }
  for (const list of byPitch.values()) list.sort((a, b) => a.t - b.t);
  for (const n of notes) {
    if (!n || !Number.isFinite(n.t) || !Number.isFinite(n.d)) continue;
    if (clipLen > 0 && n.t >= clipLen) continue;
    if (SHORT_ARTS.has(n.art || '')) continue;
    if (clipLen > 0 && n.t + n.d > clipLen + 0.05 && (clipLen - n.t) < n.d * 0.8) {
      flagged.set(n, 'Note tronquée par la fin du clip');
      continue;
    }
    const samePitch = byPitch.get(n.m) || [];
    const idx = samePitch.indexOf(n);
    const next = idx >= 0 && idx + 1 < samePitch.length ? samePitch[idx + 1] : null;
    if (next && next.t > n.t && next.t < n.t + n.d - 0.01) {
      const eff = next.t - n.t;
      if (eff < 0.12 || (n.d >= 0.5 && eff < n.d * 0.35)) {
        flagged.set(n, 'Note interrompue par une reprise sur la même hauteur');
        continue;
      }
    }
    if (n.d < 0.08) {
      flagged.set(n, 'Note anormalement courte (risque de coupure)');
    }
  }
  return flagged;
}

// Pupitre 5.5 : réparation en un clic des notes raccourcies ou tronquées repérées dans le clip.
export function fixShortenedNotes(notes, clipLen, track = null) {
  const flagged = detectShortenedNotes(notes, clipLen, track);
  if (!flagged.size) return { fixedCount: 0, clipLen };
  const byPitch = new Map();
  for (const n of notes) {
    if (!n || !Number.isFinite(n.t) || !Number.isFinite(n.d)) continue;
    let list = byPitch.get(n.m);
    if (!list) { list = []; byPitch.set(n.m, list); }
    list.push(n);
  }
  for (const list of byPitch.values()) list.sort((a, b) => a.t - b.t);
  let fixedCount = 0;
  let nextClipLen = clipLen;
  for (const [n, reason] of flagged.entries()) {
    const samePitch = byPitch.get(n.m) || [];
    const idx = samePitch.indexOf(n);
    const next = idx >= 0 && idx + 1 < samePitch.length ? samePitch[idx + 1] : null;
    if (reason.includes('fin du clip')) {
      const rem = nextClipLen - n.t;
      if (rem >= 0.25) {
        n.d = r6(rem);
      } else {
        nextClipLen = Math.max(nextClipLen, Math.ceil((n.t + n.d) / BEATS_PER_BAR) * BEATS_PER_BAR);
      }
      fixedCount++;
    } else if (reason.includes('même hauteur') && next) {
      const gap = next.t - n.t;
      if (gap >= 0.12) {
        n.d = r6(Math.max(0.12, gap - 0.01));
      } else {
        // Reprise quasi simultanée : décale légèrement la reprise si possible ou ajuste proprement la première
        const desiredEnd = Math.min(nextClipLen, n.t + 0.25);
        if (next.t + next.d > desiredEnd + 0.12) {
          next.d = r6(next.t + next.d - desiredEnd);
          next.t = r6(desiredEnd);
          n.d = r6(desiredEnd - n.t - 0.01);
        } else {
          n.d = r6(Math.max(0.08, gap));
        }
      }
      fixedCount++;
    } else if (n.d < 0.08) {
      const ceiling = Math.min(nextClipLen > 0 ? nextClipLen : Infinity, next ? next.t - 0.01 : Infinity);
      const targetEnd = Math.min(ceiling, n.t + 0.25);
      if (targetEnd > n.t + n.d) {
        n.d = r6(Math.max(0.12, targetEnd - n.t));
        fixedCount++;
      }
    }
  }
  return { fixedCount, clipLen: nextClipLen };
}

export function closePianoRoll() { if (active) active(); }
export function pianoRollOpen() { return !!active; }

export function openPianoRoll(trackId, clipId) {
  if (active) active();
  stopSong();
  if (!findClip(state.project.song, clipId)) return;
  { const tr = findClip(state.project.song, clipId).track; preloadInstrument(tr.inst, tr.variant, tr.art ? { art: tr.art } : {}).catch(() => {}); }

  let pendingPlay = false;
  let closed = false;
  prefs.rowH = window.innerWidth >= 1000 && window.innerHeight >= 540 ? 22 : 16;
  let notes = [];
  let len = 4;
  let sel = new Set();
  let noteLen = 0; // 0 = longueur de la grille
  let lastVel = 0.78;
  let cursor = 0;
  let gesture = null;
  const pointers = new Map();

  const song = () => state.project.song;
  const cur = () => findClip(song(), clipId);
  const track = () => (cur() ? cur().track : null);
  const clipStart = () => (cur() ? cur().clip.start : 0);
  const grid = () => song().grid || 0.5;
  const ppb = () => prefs.ppb;
  const rowH = () => prefs.rowH;
  const snapR = v => (prefs.snap ? r6(Math.round(v / grid()) * grid()) : r6(v));
  const snapF = v => (prefs.snap ? r6(Math.floor(v / grid() + 1e-6) * grid()) : r6(v));
  const minLen = () => (prefs.snap ? grid() : 1 / 12);
  const defLen = () => noteLen || grid();
  const sig = arr => JSON.stringify(arr.map(n => [n.t, n.d, n.m, n.v, n.art || '']).sort());

  function load() {
    const f = cur();
    if (!f) return false;
    notes = f.clip.notes.map(n => ({ ...n }));
    len = f.clip.len;
    sel = new Set();
    return true;
  }
  load();

  let committing = false;
  function commit() {
    const out = notes.map(n => ({ ...n })).sort((a, b) => a.t - b.t || a.m - b.m);
    committing = true;
    try {
      update(pr => {
        const f = findClip(pr.song, clipId);
        if (!f) return;
        f.clip.notes = out;
        f.clip.len = len;
      });
    } finally { committing = false; }
    drawNotes();
    drawVel();
    syncTop();
    if (transport.playing) { setFocus(focusOf()); refreshScore(song()); }
  }

  // Une note posée par-dessus une autre de même hauteur la raccourcit ou la remplace
  function resolveOverlaps(changed) {
    const ch = new Set(changed);
    changed.forEach(n => {
      notes = notes.filter(o => {
        if (ch.has(o) || o.m !== n.m) return true;
        if (o.t >= n.t && o.t < n.t + n.d) { sel.delete(o); return false; }
        if (o.t < n.t && o.t + o.d > n.t) o.d = r6(n.t - o.t);
        return true;
      });
    });
  }

  const I = () => inst(track().inst);
  function preview(m, v = 0.7) {
    const t = track();
    if (!t) return;
    ensureAudio();
    playNote(t.inst, m, 0, 0.32, v, t.variant ? { variant: t.variant } : {});
  }

  // ---------- Structure ----------
  const overlay = h('div', { class: 'pr', role: 'dialog', 'aria-label': 'Piano roll' });
  const top = h('div', { class: 'pr-top' });
  const scroller = h('div', { class: 'pr-scroll' });
  const inner = h('div', { class: 'pr-inner' });
  const corner = h('div', { class: 'pr-corner' });
  const head = h('div', { class: 'pr-head' });
  const keys = h('div', { class: 'pr-keys' });
  const gridEl = h('div', { class: 'pr-grid' });
  const bg = h('div', { class: 'pr-bg' });
  const lines = h('div', { class: 'pr-lines' });
  const ghostL = h('div', { class: 'pr-ghosts' });
  const notesL = h('div', { class: 'pr-notes' });
  const playhead = h('div', { class: 'pr-playhead' });
  const cursorEl = h('div', { class: 'pr-cursor' });
  const band = h('div', { class: 'pr-band' });
  const velRow = h('div', { class: 'pr-velrow' });
  const velInner = h('div', { class: 'pr-vel-inner' });
  const ccSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ccSvg.setAttribute('class', 'pr-cc-svg');
  ccSvg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;overflow:visible;';
  velInner.append(ccSvg);
  const tools = h('div', { class: 'pr-tools' });
  const lanes=()=>[...LANES,...(I()?.controls||[]).map(c=>({id:'bank:'+c.id,label:c.nom||c.name||c.id,short:'Banque',color:'#e4ae72'})),
    ...(track().fx||[]).flatMap(f=>Object.entries(laneEffects[f.type]?.params||{}).filter(([,p])=>p.max>p.min).map(([k,p])=>({id:'fx:'+f.id+':'+k,label:laneEffects[f.type].nom+' · '+p.nom,short:p.nom.slice(0,7),color:'#84dbc4'})))];
  const laneMeta = () => lanes().find(l => l.id === prefs.lane) || LANES[0];
  const laneBtn = h('button', {
    class: 'btn small pr-lane-btn',
    style: 'font-size:10px;padding:2px 4px;min-width:44px;line-height:1.15;',
    'aria-label': 'Changer de piste de contrôleur (Vélocité, CC1, CC11, CC64)',
    onclick: () => {
      sheet('Automation de piste',(body,close)=>{
        for(const lane of lanes())for(const range of lane.id==='pitch'?[2,12]:[0]){
          body.append(h('button',{class:'btn',onclick:()=>{
            if(range){const id=track().id;update(pr=>{pr.song.tracks.find(t=>t.id===id).pitchRange=range;});}
            prefs.lane=lane.id;close();drawVel();
          }},lane.label+(range?' ±'+range+' demi-tons':'')));
        }
      });
    },
  }, laneMeta().short);
  const laneClearBtn = h('button', {
    class: 'btn small',
    style: 'font-size:10px;padding:1px 4px;margin-top:2px;display:none;',
    'aria-label': 'Effacer cette courbe sur le clip',
    onclick: () => {
      const id = prefs.lane;
      if (id === 'vel') return;
      const s0 = clipStart(), s1 = s0 + len;
      haptic('tap');
      committing = true;
      try {
        update(pr => {
          const f = findClip(pr.song, clipId);
          if (!f || !f.track.auto || !f.track.auto[id]) return;
          f.track.auto[id] = f.track.auto[id].filter(p => p.b < s0 - 1e-4 || p.b > s1 + 1e-4);
          if (!f.track.auto[id].length) delete f.track.auto[id];
        });
      } finally { committing = false; }
      drawVel();
      if (transport.playing) { setFocus(focusOf()); refreshScore(song()); }
      toast(laneMeta().label + ' effacée sur ce clip');
    },
  }, '×');
  const laneSmoothBtn = h('button', {
    class: 'btn small',
    style: 'font-size:10px;padding:1px 4px;margin-top:2px;display:none;',
    'aria-label': 'Lisser cette courbe sur le clip',
    onclick: () => {
      const id = prefs.lane;
      if (id === 'vel' || AUTO_PARAMS[id]?.step) return;
      const s0 = clipStart(), s1 = s0 + len;
      haptic('tap');
      committing = true;
      let smoothed = false;
      try {
        update(pr => {
          const f = findClip(pr.song, clipId);
          if (!f || !f.track.auto || !f.track.auto[id]) return;
          const all = f.track.auto[id];
          const inside = all.filter(p => p.b >= s0 - 1e-4 && p.b <= s1 + 1e-4).sort((a, b) => a.b - b.b);
          if (inside.length < 3) return;
          const outside = all.filter(p => p.b < s0 - 1e-4 || p.b > s1 + 1e-4);
          const nextIn = inside.map((p, i) => {
            if (i === 0 || i === inside.length - 1) return { ...p };
            const v = Math.round((0.25 * inside[i - 1].v + 0.5 * p.v + 0.25 * inside[i + 1].v) * 100) / 100;
            return { b: p.b, v };
          });
          f.track.auto[id] = [...outside, ...nextIn].sort((a, b) => a.b - b.b);
          smoothed = true;
        });
      } finally { committing = false; }
      if (smoothed) {
        drawVel();
        if (transport.playing) { setFocus(focusOf()); refreshScore(song()); }
        toast('Courbe lissée');
      }
    },
  }, 'Lis.');
  gridEl.append(bg, lines, ghostL, notesL, cursorEl, playhead, band);
  inner.append(corner, head, keys, gridEl);
  scroller.append(inner);
  velRow.append(
    h('div', { class: 'pr-vel-label', style: 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;' }, laneBtn, laneSmoothBtn, laneClearBtn),
    h('div', { class: 'pr-vel' }, velInner)
  );
  overlay.append(top, scroller, velRow, tools);
  document.body.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));

  // largeur de départ : le clip tient à l'écran
  if (!prefs.ppb) prefs.ppb = 56;
  const fit = () => Math.max(18, Math.min(window.innerWidth >= 1000 ? 360 : 180, Math.floor((window.innerWidth - KB_W - 24) / Math.max(len, 1))));
  prefs.ppb = Math.min(prefs.ppb, Math.max(fit(), 18));
  // 3.16 : un clip plus court que l'écran l'occupe en entier (plus de bande vide à droite)
  if (len <= 8 || len * prefs.ppb < window.innerWidth - KB_W - 24) prefs.ppb = Math.max(prefs.ppb, fit());

  // ---------- Barre du haut ----------
  const playBtn = h('button', { class: 'tb-btn play', 'aria-label': 'Écouter le clip en boucle' }, svg(ICONS.play));
  const undoBtn = h('button', { class: 'tb-btn', 'aria-label': 'Annuler', onclick: () => { if (undo()) haptic('tap'); } }, svg(ICONS.undo));
  const redoBtn = h('button', { class: 'tb-btn', 'aria-label': 'Rétablir', onclick: () => { if (redo()) haptic('tap'); } }, svg(ICONS.redo));
  const titleEl = h('div', { class: 'pr-title' });
  const modeSeg = h('div', { class: 'tb-group' });
  const soloBtn = h('button', { class: 'tb-btn labeled', 'aria-pressed': 'false', onclick: () => { prefs.solo = !prefs.solo; haptic('tap'); syncTop(); if (transport.playing) { setFocus(focusOf()); refreshScore(song()); } } }, h('span', {}, 'Piste seule'));
  const ghostBtn = h('button', { class: 'tb-btn labeled', 'aria-pressed': 'true', onclick: () => { prefs.ghost = !prefs.ghost; haptic('tap'); syncTop(); drawGhosts(); } }, h('span', {}, 'Autres pistes'));
  const scaleBtn = h('button', { class: 'tb-btn labeled pr-scale-btn', 'aria-label': 'Gamme surlignée', onclick: () => openScaleSheet(() => { drawBg(); drawKeys(); scaleBtn.lastChild.textContent = scaleTitle(); }) }, h('span', { class: 'kb-scale-dot' }), h('span', {}, scaleTitle()));
  const snapBtn = h('button', { class: 'tb-btn', 'aria-label': 'Aimanter à la grille', 'aria-pressed': 'true', onclick: () => { prefs.snap = !prefs.snap; haptic('tap'); syncTop(); toast(prefs.snap ? 'Aimant activé : les notes se calent sur la grille' : 'Aimant coupé : placement libre'); } }, svg(ICONS.magnet));
  top.append(
    h('button', { class: 'tb-btn school', onclick: () => close() }, svg(ICONS.back), h('span', {}, 'Pistes')),
    titleEl,
    h('div', { class: 'tb-group' }, undoBtn, redoBtn),
    h('div', { class: 'tb-group transport-g' }, playBtn),
    modeSeg,
    snapBtn,
    scaleBtn,
    h('div', { class: 'tb-group' },
      h('button', { class: 'tb-btn small', 'aria-label': 'Dézoomer', onclick: () => zoom(1 / 1.3) }, svg(ICONS.minus)),
      h('span', { class: 'tb-bpm mono' }, 'Zoom'),
      h('button', { class: 'tb-btn small', 'aria-label': 'Zoomer', onclick: () => zoom(1.3) }, svg(ICONS.plus))),
    h('div', { class: 'tb-group' },
      h('button', { class: 'tb-btn small', 'aria-label': 'Réduire la hauteur des lignes', onclick: () => zoomY(-3) }, '↕−'),
      h('button', { class: 'tb-btn small', 'aria-label': 'Agrandir la hauteur des lignes', onclick: () => zoomY(3) }, '↕+')),
    h('span', { class: 'tb-flex' }),
    ghostBtn, soloBtn);

  function syncTop() {
    const f = cur();
    if (!f) return;
    titleEl.innerHTML = '';
    titleEl.append(h('b', {}, f.clip.name || 'Clip'), h('small', {}, `${f.track.name} · ${notes.length} note${notes.length > 1 ? 's' : ''}${sel.size ? ` · ${sel.size} choisie${sel.size > 1 ? 's' : ''}` : ''}`));
    titleEl.style.setProperty('--tc', f.track.color);
    undoBtn.disabled = !canUndo();
    redoBtn.disabled = !canRedo();
    modeSeg.innerHTML = '';
    modeSeg.append(
      h('button', { class: 'tb-btn labeled' + (prefs.mode === 'draw' ? ' on' : ''), 'aria-pressed': String(prefs.mode === 'draw'), onclick: () => setMode('draw') }, svg(ICONS.pencil), h('span', {}, 'Dessin')),
      h('button', { class: 'tb-btn labeled' + (prefs.mode === 'select' ? ' on' : ''), 'aria-pressed': String(prefs.mode === 'select'), onclick: () => setMode('select') }, svg(ICONS.select), h('span', {}, 'Sélection')));
    soloBtn.classList.toggle('on', prefs.solo); soloBtn.setAttribute('aria-pressed', String(prefs.solo));
    ghostBtn.classList.toggle('on', prefs.ghost); ghostBtn.setAttribute('aria-pressed', String(prefs.ghost));
    snapBtn.classList.toggle('on', prefs.snap); snapBtn.setAttribute('aria-pressed', String(prefs.snap));
    drawTools();
  }

  function setMode(m) {
    prefs.mode = m;
    haptic('select');
    overlay.classList.toggle('mode-select', m === 'select');
    syncTop();
    toast(m === 'draw' ? 'Dessin : touche pour poser une note, glisse pour l\'allonger, touche une note pour l\'effacer' : 'Sélection : touche une note ou entoure-en plusieurs, puis déplace-les');
  }

  function zoom(f) {
    const center = (scroller.scrollLeft + scroller.clientWidth / 2 - KB_W) / ppb();
    prefs.ppb = Math.max(14, Math.min(400, Math.round(prefs.ppb * f)));
    haptic('tap');
    applyZoom();
    scroller.scrollLeft = Math.max(0, center * ppb() - scroller.clientWidth / 2 + KB_W);
  }

  function zoomY(delta) {
    const centerY = (scroller.scrollTop + scroller.clientHeight / 2 - TOP_H) / rowH();
    prefs.rowH = Math.max(12, Math.min(36, Math.round(prefs.rowH + delta)));
    haptic('tap');
    drawKeys();
    layout();
    scroller.scrollTop = Math.max(0, centerY * rowH() + TOP_H - scroller.clientHeight / 2);
  }

  // ---------- Outils du bas ----------
  let toolsSig = '';
  function drawTools() {
    const I0 = track() ? I() : null;
    const strings = I0 && I0.fam === 'cordes';
    const arts = I0 ? [...new Set([...artsOf(I0.id,track()?.variant), ...mappedArts(track())])] : [];
    const has = sel.size > 0;
    const shortCount = shortenedMap.size;
    const sigT = [I0 && I0.id,track()?.variant, has, !!clipboard, grid(), noteLen, len, shortCount, arts.length ? artLabel(strings) : ''].join('|');
    if (sigT === toolsSig) return;
    toolsSig = sigT;
    tools.innerHTML = '';
    const tb = (label, fn, opts = {}) => h('button', { class: 'btn small' + (opts.cls ? ' ' + opts.cls : ''), disabled: opts.disabled ? true : null, 'aria-label': opts.aria || null, onclick: () => { haptic('tap'); fn(); } }, opts.icon ? svg(opts.icon) : null, label);
    tools.append(
      h('div', { class: 'pr-tg' }, h('span', { class: 'mini-label' }, 'Grille'),
        seg(GRIDS, GRIDS.find(g => Math.abs(g.value - grid()) < 1e-6) ? GRIDS.find(g => Math.abs(g.value - grid()) < 1e-6).value : 0.5, v => { update(pr => { pr.song.grid = v; }); layout(); }, 'tiny')),
      h('div', { class: 'pr-tg' }, h('span', { class: 'mini-label' }, 'Durée'),
        seg(LENS, LENS.some(l => l.value === noteLen) ? noteLen : 0, v => { noteLen = v; drawTools(); }, 'tiny')),
      h('div', { class: 'pr-tg' },
        tb(has ? 'Aucune' : 'Tout', () => { sel = has ? new Set() : new Set(notes); refreshSel(); syncTop(); }),
        tb('', copySel, { icon: ICONS.copy, aria: 'Copier', disabled: !has }),
        tb('', paste, { icon: ICONS.paste, aria: 'Coller au curseur', disabled: !clipboard }),
        tb('Dupliquer', duplicateSel, { disabled: !has }),
        tb('', deleteSel, { icon: ICONS.trash, aria: 'Supprimer', disabled: !has })),
      h('div', { class: 'pr-tg' },
        tb('Quantifier', quantize),
        tb('Legato', legato),
        tb('Phrasé', humanize),
        shortCount ? tb(`Corriger coupures (${shortCount})`, repairShortened, { cls: 'warn', aria: 'Réparer en un clic les notes raccourcies ou tronquées' }) : null),
      h('div', { class: 'pr-tg' }, h('span', { class: 'mini-label' }, 'Transposer'),
        tb('−8ve', () => transpose(-12)), tb('−1', () => transpose(-1)), tb('+1', () => transpose(1)), tb('+8ve', () => transpose(12))),
      arts.length ? h('div', { class: 'pr-tg' }, h('span', { class: 'mini-label' }, 'Jeu'),
        tb(artLabel(strings) + ' ▾', () => openArtSheet(arts, strings), { aria: 'Choisir le mode de jeu des notes' })) : null,
      h('div', { class: 'pr-tg' }, h('span', { class: 'mini-label' }, 'Clip'),
        tb('', () => resizeClip(-BEATS_PER_BAR), { icon: ICONS.minus, aria: 'Raccourcir le clip d\'une mesure' }),
        h('span', { class: 'mono pr-len' }, len % BEATS_PER_BAR === 0 ? `${len / BEATS_PER_BAR} mes.` : `${len} t.`),
        tb('', () => resizeClip(BEATS_PER_BAR), { icon: ICONS.plus, aria: 'Allonger le clip d\'une mesure' })));
  }

  const targets = () => (sel.size ? [...sel] : notes);

  function copySel() {
    if (!sel.size) return;
    const arr = [...sel];
    const t0 = Math.min(...arr.map(n => n.t));
    const span = Math.max(...arr.map(n => n.t + n.d)) - t0;
    clipboard = { notes: arr.map(n => ({ ...n, t: r6(n.t - t0) })), span };
    toast(`${arr.length} note${arr.length > 1 ? 's' : ''} copiée${arr.length > 1 ? 's' : ''} : place le curseur sur la règle puis Coller`);
    drawTools();
  }

  function paste() {
    if (!clipboard) return;
    const at = cursor;
    const add = clipboard.notes.map(n => ({ ...n, t: r6(at + n.t) })).filter(n => n.t < len);
    if (!add.length) { toast('Le curseur est au bout du clip : allonge-le ou recule le curseur'); return; }
    notes.push(...add);
    resolveOverlaps(add);
    sel = new Set(add);
    cursor = Math.min(len, r6(at + Math.ceil(clipboard.span / grid() - 1e-6) * grid()));
    placeCursor();
    if (add.length < clipboard.notes.length) toast('Une partie dépassait la fin du clip');
    commit();
  }

  function duplicateSel() {
    if (!sel.size) return;
    const arr = [...sel];
    const t0 = Math.min(...arr.map(n => n.t));
    const t1 = Math.max(...arr.map(n => n.t + n.d));
    const span = Math.max(grid(), Math.ceil((t1 - t0) / grid() - 1e-6) * grid());
    const add = arr.map(n => ({ ...n, t: r6(n.t + span) })).filter(n => n.t < len);
    if (!add.length) { toast('Plus de place dans le clip : allonge-le d\'abord'); return; }
    notes.push(...add);
    resolveOverlaps(add);
    sel = new Set(add);
    commit();
  }

  function deleteSel() {
    if (!sel.size) return;
    notes = notes.filter(n => !sel.has(n));
    sel = new Set();
    commit();
  }

  function quantize() {
    const g = grid();
    const arr = targets();
    if (!arr.length) return;
    let strength = 100, swing = 0;
    const gridLabel = GRIDS.find(x => Math.abs(x.value - g) < 1e-6)?.label || '';
    sheet('Quantification non-destructive', (body, close) => {
      const sVal = h('output', { class: 'mono' }, '100 %');
      const sIn = h('input', { type: 'range', min: 0, max: 100, step: 5, value: 100, 'aria-label': 'Force de quantification' });
      const swVal = h('output', { class: 'mono' }, '0 %');
      const swIn = h('input', { type: 'range', min: 0, max: 50, step: 5, value: 0, 'aria-label': 'Swing' });
      const apply = (st, sw) => {
        const s = Math.max(0, Math.min(1, st / 100));
        const w = Math.max(0, Math.min(0.5, sw / 100));
        const maxT = Math.max(0, len - g);
        arr.forEach(n => {
          if (!Number.isFinite(n.rawT)) n.rawT = n.t;
          const idx = Math.round(n.rawT / g);
          const target = idx * g + ((idx % 2 === 1) ? w * g : 0);
          n.t = r6(Math.max(0, Math.min(maxT, n.rawT + (target - n.rawT) * s)));
        });
        resolveOverlaps(arr);
        commit();
      };
      sIn.addEventListener('input', () => { strength = +sIn.value; sVal.textContent = strength + ' %'; });
      swIn.addEventListener('input', () => { swing = +swIn.value; swVal.textContent = swing + ' %'; });
      body.append(
        h('p', { class: 'fine' }, `Grille active : ${gridLabel || g + ' t.'}. À 0 %, le jeu humain d’origine est restauré sans perte.`),
        h('label', { class: 'check-row' }, 'Force (0–100 %)', sIn, sVal),
        h('label', { class: 'check-row' }, 'Swing (0–50 %)', swIn, swVal),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn', onclick: () => { apply(0, 0); toast('Jeu humain original restauré (0 %)'); close(); } }, 'Original (0 %)'),
          h('button', { class: 'btn', onclick: () => { apply(50, swing); toast(`Quantifié à 50 % (${gridLabel})`); close(); } }, 'Doux (50 %)'),
          h('button', { class: 'btn primary', onclick: () => { apply(strength, swing); toast(`Quantifié à ${strength} %` + (swing ? ` · Swing ${swing} %` : '')); close(); } }, 'Appliquer')));
    });
  }

  function legato() {
    const arr = targets().slice().sort((a, b) => a.t - b.t);
    if (!arr.length) return;
    const starts = [...new Set(arr.map(n => n.t))].sort((a, b) => a - b);
    arr.forEach(n => {
      const next = starts.find(s => s > n.t + 1e-6);
      n.d = r6((next !== undefined ? next : len) - n.t);
    });
    toast('Chaque note tient jusqu\'à la suivante');
    commit();
  }

  function repairShortened() {
    const res = fixShortenedNotes(notes, len, track());
    if (!res.fixedCount) { toast('Aucune note raccourcie à corriger'); return; }
    if (res.clipLen > len) { len = res.clipLen; layout(); }
    haptic('success');
    toast(`${res.fixedCount} note${res.fixedCount > 1 ? 's' : ''} réparée${res.fixedCount > 1 ? 's' : ''}`, 'gold');
    commit();
  }

  function humanize() {
    const arr = targets();
    if (!arr.length) return;
    let style = 'lyrique', strength = 75, writeCurves = true;
    sheet('Phrasé expressif & réalisme', (body, close) => {
      const sVal = h('output', { class: 'mono' }, '75 %');
      const sIn = h('input', { type: 'range', min: 15, max: 100, step: 5, value: 75, 'aria-label': 'Intensité du phrasé' });
      sIn.addEventListener('input', () => { strength = +sIn.value; sVal.textContent = strength + ' %'; });
      const applyStyle = stId => {
        const t = track(), s0 = clipStart();
        const res = expressivePhrase(arr, {
          style: stId,
          clipStart: s0,
          clipLen: len,
          instId: t?.inst,
          beatsPerBar: BEATS_PER_BAR,
          amount: strength / 100,
          withCurves: writeCurves,
        });
        arr.forEach((n, i) => Object.assign(n, res.notes[i]));
        if (writeCurves && (res.exprPoints.length || res.modPoints.length)) {
          committing = true;
          try {
            update(pr => {
              const f = findClip(pr.song, clipId);
              if (!f) return;
              f.track.auto = f.track.auto || {};
              const a0 = s0 - 1e-4, a1 = s0 + len + 1e-4;
              if (res.exprPoints.length) {
                f.track.auto.expr = (f.track.auto.expr || []).filter(p => p.b < a0 || p.b > a1).concat(res.exprPoints).sort((a, b) => a.b - b.b);
              }
              if (res.modPoints.length) {
                f.track.auto.mod = (f.track.auto.mod || []).filter(p => p.b < a0 || p.b > a1).concat(res.modPoints).sort((a, b) => a.b - b.b);
              }
            });
          } finally { committing = false; }
        }
        commit();
        haptic('success');
        const label = PHRASE_STYLES.find(x => x.id === stId)?.name || stId;
        toast(`Phrasé « ${label} » appliqué (${res.stats.phrases} phrase${res.stats.phrases > 1 ? 's' : ''})`, 'gold');
        close();
      };
      body.append(
        h('p', { class: 'fine' }, 'Sculpte les nuances en arches, respire avant les sauts et crée des courbes d’expression CC11/CC1 adaptées à l’instrument. Les valeurs originales sont conservées.'),
        h('label', { class: 'check-row' }, 'Intensité', sIn, sVal),
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: true, onchange: e => { writeCurves = e.target.checked; } }), h('span', {}, 'Générer aussi les courbes CC11 (Expression) et CC1 (Modulation)')),
        h('div', { class: 'composer-choices' }, PHRASE_STYLES.map(st =>
          h('button', { class: 'composer-choice', onclick: () => { style = st.id; applyStyle(st.id); } },
            h('div', {}, h('b', {}, st.name), h('span', {}, st.help)))
        )),
        h('div', { class: 'row-end' },
          h('button', { class: 'btn ghost', onclick: () => {
            const restored = restoreOriginalPhrase(arr);
            arr.forEach((n, i) => Object.assign(n, restored[i]));
            commit();
            toast('Jeu MIDI d’origine restauré');
            close();
          } }, 'Restaurer l’original')));
    });
  }

  function transpose(k) {
    const arr = targets();
    if (!arr.length) return;
    if (arr.some(n => n.m + k < LO || n.m + k > HI)) { toast('Hors de l\'étendue du clavier'); return; }
    arr.forEach(n => { n.m += k; });
    preview(arr[0].m);
    commit();
  }

  function setArt(a) {
    const arr = targets();
    arr.forEach(n => { if (a) n.art = a; else delete n.art; });
    toast(a && ART_INFO[a] ? `${ART_INFO[a].nom} : ${ART_INFO[a].aide}` : 'Jeu normal');
    if (arr[0]) { const m = arr[0].m; try { playNote(track().inst, m, 0, a && ART_INFO[a] && ART_INFO[a].long ? 1.4 : 0.8, 0.8, { bus: track().id, variant: track().variant || undefined, ...(a === 'stac' ? { stac: true } : a === 'pizz' ? { pizz: true } : a === 'trem' ? { trem: true } : a ? { art: a } : {}) }); } catch (e) { /* aperçu facultatif */ } }
    commit();
  }
  // Mode de jeu commun aux notes visées (sélection, sinon tout le clip)
  function artLabel(strings) {
    const arr = targets();
    const set = new Set(arr.map(n => n.art || ''));
    if (set.size > 1) return 'Mélangé';
    const a = [...set][0] || '';
    return a && ART_INFO[a] ? ART_INFO[a].nom : ((I()?.recordedLegato||artsOf(I()?.id,track()?.variant).includes('rleg'))?'Legato automatique':strings ? 'Arco' : 'Normal');
  }
  function openArtSheet(arts, strings) {
    const n = sel.size;
    sheet('Mode de jeu', (body, close) => {
      body.append(h('p', { class: 'sheet-text' }, n ? `S'applique aux ${n} note${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}. Chaque choix fait entendre le résultat.` : 'Aucune note sélectionnée : le choix s\'applique à tout le clip. Sélectionne des notes pour n\'en changer que certaines.'));
      const opt = (a, nom, aide, sym) => h('button', { class: 'art-opt', onclick: () => { haptic('select'); setArt(a); close(); } },
        h('span', { class: 'art-sym mono' }, sym), h('span', {}, h('b', {}, nom), h('small', {}, aide)));
      body.append(h('div', { class: 'art-list' },
        opt(null, strings ? 'Arco (normal)' : 'Normal', strings ? 'Archet tiré, son tenu' : 'Le son habituel de l\'instrument', '—')));
      // 5.6 : orchestration intelligente des articulations (lyrique, intime, épique) sur les notes visées
      const applyAutoArt = (styleId, label) => {
        const arr = targets();
        const res = autoOrchestrateArticulations(arr, { instId: track()?.inst, availableArts: arts, beatsPerBar: BEATS_PER_BAR, style: styleId });
        arr.forEach((n, idx) => { if (res.notes[idx]?.art) n.art = res.notes[idx].art; else delete n.art; });
        const summary = Object.entries(res.counts).map(([k, v]) => `${v} ${(ART_INFO[k]?.nom || k).toLowerCase()}`).join(', ');
        toast(`Articulations ${label}${summary ? ' : ' + summary : ' appliquées'}`);
        commit();
        close();
      };
      body.append(
        h('p', { class: 'sheet-label' }, 'Orchestration automatique des articulations'),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'chip', onclick: () => { haptic('select'); applyAutoArt('lyrique', 'lyriques'); } }, '⌒ Lyrique'),
          h('button', { class: 'chip', onclick: () => { haptic('select'); applyAutoArt('intime', 'intimes'); } }, '○ Intime'),
          h('button', { class: 'chip', onclick: () => { haptic('select'); applyAutoArt('epique', 'épiques'); } }, '⚡ Épique'),
          h('button', { class: 'chip', onclick: () => { haptic('tap'); setArt(null); close(); } }, 'Réinitialiser')));
      // rangés par catégorie : longueur, attaque, ornements, couleur du son, glissés
      ART_CATS.forEach(c => {
        const list = arts.filter(a => ART_INFO[a] && ART_INFO[a].cat === c.id);
        if (!list.length) return;
        body.append(h('p', { class: 'sheet-label' }, c.nom),
          h('div', { class: 'art-list' }, list.map(a => opt(a, ART_INFO[a].nom, ART_INFO[a].aide, ART_INFO[a].sym))));
      });
    });
  }

  function resizeClip(d) {
    const f = cur();
    const nl = Math.max(1, len + d);
    if (d > 0) {
      if (f.clip.start + nl > song().bars * BEATS_PER_BAR) update(pr => { pr.song.bars = Math.ceil((f.clip.start + nl) / BEATS_PER_BAR); });
    }
    len = nl;
    layout();
    commit();
  }

  // ---------- Dessin ----------
  // Les notes, fantômes et tiges de vélocité sont placés en temps (--t, --d) : la largeur d'un temps
  // (--ppb) se change d'un coup sur le conteneur, sans reconstruire les éléments.
  function sizeGrid() {
    const W = Math.max(len * ppb(), 40);
    const H = ROWS * rowH();
    inner.style.gridTemplateColumns = `${KB_W}px ${W}px`;
    inner.style.gridTemplateRows = `${TOP_H}px ${H}px`;
    gridEl.style.width = W + 'px';
    gridEl.style.height = H + 'px';
    velInner.style.width = W + 'px';
    gridEl.style.setProperty('--ppb', ppb() + 'px'); velInner.style.setProperty('--ppb', ppb() + 'px');
    notesL.style.setProperty('--rh', Math.max(8, rowH() - 3) + 'px');
  }
  function layout() {
    sizeGrid();
    drawBg();
    drawHead();
    drawGhosts();
    drawNotes();
    drawVel();
    placeCursor();
    syncTop();
  }
  // zoom : seulement ce qui dépend de la largeur ; les étiquettes des notes suivent après une pause
  let labelTimer = 0;
  function applyZoom() {
    sizeGrid();
    drawBg();
    drawHead();
    placeCursor();
    clearTimeout(labelTimer);
    labelTimer = setTimeout(() => { const key = getKey(state.project.keyId); notes.forEach(n => placeNote(n, key)); }, 180);
  }

  const keyEls = new Map(); // MIDI → touche du clavier de gauche
  function drawKeys() {
    keys.innerHTML = '';
    keyEls.clear(); litKeys.clear();
    const key = getKey(state.project.keyId);
    const view = scaleView();
    const colour = view.show === 'scale' || view.show === 'both';
    for (let m = HI; m >= LO; m--) {
      const pc = m % 12;
      const inS = view.pcs.has(pc);
      const hit = hitLabel(track() && inst(track().inst), m);
      const label = hit !== null ? hit : view.labels === 'degrees' ? degreeOf(view, m) : view.labels === 'none' ? '' : (pc === 0 ? noteName(m, key) : '');
      const k = h('button', { class: 'pr-key' + (BLACK.includes(pc) ? ' black' : '') + (pc === 0 ? ' c' : '') + (colour ? (inS ? ' in' : ' out') : '') + (colour && pc === view.root ? ' sroot' : ''), style: { height: rowH() + 'px' }, 'aria-label': noteName(m, key), tabindex: '-1' }, label);
      k.addEventListener('click', () => { preview(m); k.classList.add('down'); setTimeout(() => k.classList.remove('down'), 160); });
      keyEls.set(m, k);
      keys.append(k);
    }
  }

  // Motif de 12 lignes répété sur toute la hauteur : une seule couche au lieu d'un élément par ligne
  function rowPattern(colorOf) {
    const rh = rowH();
    const stops = [];
    for (let i = 0; i < 12; i++) {
      const pc = (((HI - i) % 12) + 12) % 12;
      const c = colorOf(pc);
      stops.push(`${c} ${i * rh}px`, `${c} ${(i + 1) * rh}px`);
    }
    return `linear-gradient(180deg, ${stops.join(', ')})`;
  }

  function drawBg() {
    bg.innerHTML = '';
    const view = scaleView();
    const rh = rowH();
    const colour = view.show === 'scale' || view.show === 'both';
    const cIdx = ((HI % 12) + 12) % 12; // ligne du Do dans le motif
    const cLine = `linear-gradient(180deg, transparent ${(cIdx + 1) * rh - 1}px, var(--pr-cline) ${(cIdx + 1) * rh - 1}px, var(--pr-cline) ${(cIdx + 1) * rh}px, transparent ${(cIdx + 1) * rh}px)`;
    const rows = rowPattern(pc => {
      const black = BLACK.includes(pc);
      if (!colour) return black ? 'var(--pr-row-b)' : 'var(--pr-row)';
      if (pc === view.root) return 'var(--pr-root)';
      if (view.pcs.has(pc)) return black ? 'var(--pr-in-b)' : 'var(--pr-in)';
      return black ? 'var(--pr-out-b)' : 'var(--pr-out)';
    });
    bg.append(h('div', { class: 'pr-rows', style: { backgroundImage: cLine + ', ' + rows, backgroundSize: `100% ${12 * rh}px`, height: (HI - LO + 1) * rh + 'px' } }));
    // notes de l'accord de chaque mesure : une bande par mesure
    if (view.show === 'chord' || view.show === 'both') {
      const s0 = clipStart();
      const b0 = Math.floor(s0 / BEATS_PER_BAR), b1 = Math.ceil((s0 + len) / BEATS_PER_BAR);
      for (let b = b0; b < b1; b++) {
        const ch = chordAt(song(), state.project.keyId, b * BEATS_PER_BAR);
        if (!ch) continue;
        const x0 = Math.max(0, b * BEATS_PER_BAR - s0), x1 = Math.min(len, (b + 1) * BEATS_PER_BAR - s0);
        const img = rowPattern(pc => (pc === ch.rootPc ? 'var(--ct-root)' : ch.pcs.includes(pc) ? 'var(--ct)' : 'transparent'));
        bg.append(h('div', { class: 'pr-ctband fn-' + ch.fn, style: { left: x0 * ppb() + 'px', width: (x1 - x0) * ppb() + 'px', height: (HI - LO + 1) * rh + 'px', backgroundImage: img, backgroundSize: `100% ${12 * rh}px` } }));
      }
    }
    // lignes de mesure, de temps et de grille
    const s0 = clipStart();
    const off = ((s0 % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR;
    const g = grid();
    lines.style.backgroundImage = 'linear-gradient(90deg, var(--pr-bar) 1.5px, transparent 1.5px), linear-gradient(90deg, var(--pr-beat) 1px, transparent 1px), linear-gradient(90deg, var(--pr-sub) 1px, transparent 1px)';
    lines.style.backgroundSize = `${BEATS_PER_BAR * ppb()}px 100%, ${ppb()}px 100%, ${g * ppb()}px 100%`;
    lines.style.backgroundPosition = `${-off * ppb()}px 0, 0 0, 0 0`;
  }

  function drawHead() {
    head.innerHTML = '';
    const s0 = clipStart();
    const key = getKey(state.project.keyId);
    const chordsRow = h('div', { class: 'pr-chords' });
    const ruler = h('div', { class: 'pr-ruler' });
    const b0 = Math.floor(s0 / BEATS_PER_BAR), b1 = Math.ceil((s0 + len) / BEATS_PER_BAR);
    for (let b = b0; b < b1; b++) {
      const ch = chordAt(song(), state.project.keyId, b * BEATS_PER_BAR);
      const x0 = Math.max(0, b * BEATS_PER_BAR - s0), x1 = Math.min(len, (b + 1) * BEATS_PER_BAR - s0);
      chordsRow.append(h('span', { class: 'pr-chord' + (ch ? ' fn-' + ch.fn : ''), style: { left: x0 * ppb() + 'px', width: (x1 - x0) * ppb() + 'px' } }, ch ? `${ch.name} · ${ch.roman}` : ''));
    }
    for (let t = 0; t < len; t++) {
      const abs = s0 + t;
      const isBar = abs % BEATS_PER_BAR === 0;
      if (!isBar && ppb() < 26) continue;
      ruler.append(h('span', { class: 'pr-tick' + (isBar ? ' bar' : ''), style: { left: t * ppb() + 'px' } },
        isBar ? String(Math.floor(abs / BEATS_PER_BAR) + 1) : `${Math.floor(abs / BEATS_PER_BAR) + 1}.${(abs % BEATS_PER_BAR) + 1}`));
    }
    head.append(chordsRow, ruler);
    void key;
  }

  head.addEventListener('click', e => {
    const r = head.getBoundingClientRect();
    cursor = Math.max(0, Math.min(len, snapR((e.clientX - r.left) / ppb())));
    haptic('tap');
    placeCursor();
  });

  function placeCursor() { cursorEl.style.transform = `translateX(${cursor * ppb()}px)`; }

  // Notes des autres pistes : un seul dessin SVG en unités de temps et de lignes, étiré par CSS.
  // Le zoom ne touche donc à aucun de ces rectangles.
  const SVGNS = 'http://www.w3.org/2000/svg';
  let lastGhostSig = '';
  function drawGhosts() {
    if (!prefs.ghost) {
      if (lastGhostSig !== 'off') { ghostL.innerHTML = ''; lastGhostSig = 'off'; }
      return;
    }
    const s0 = clipStart(), s1 = s0 + len;
    const paths = [];
    let ghostSig = `${clipId}|${s0}|${len}|${LO}|${HI}`;
    song().tracks.forEach(t => {
      // la piste éditée n'apparaît que par ses autres couches (clips superposés), bien visibles
      const same = t.id === trackId;
      if (t.mute && !same) return;
      let d = '';
      t.clips.forEach(c => {
        if (c.id === clipId || (same && c.audio)) return;
        if (c.start >= s1 || c.start + c.len <= s0) return;
        c.notes.forEach(n => {
          if (n.t >= c.len) return;
          const b = c.start + n.t - s0;
          if (b + n.d <= 0 || b >= len || n.m < LO || n.m > HI) return;
          const x = Math.max(0, b), w = Math.min(n.d, c.len - n.t) + Math.min(0, b), y = HI - n.m;
          d += `M${+x.toFixed(4)} ${y + 0.15}h${+Math.max(0.02, w * 0.97).toFixed(4)}v0.7h${-Math.max(0.02, w * 0.97).toFixed(4)}z`;
        });
      });
      if (d) {
        paths.push({ d, color: t.color, same });
        ghostSig += `|${t.color}:${d}${same ? ':L' : ''}`;
      }
    });
    if (ghostSig === lastGhostSig) return;
    lastGhostSig = ghostSig;
    ghostL.innerHTML = '';
    if (!paths.length) return;
    const svgEl = document.createElementNS(SVGNS, 'svg');
    svgEl.setAttribute('class', 'pr-ghost-svg');
    svgEl.setAttribute('viewBox', `0 0 ${Math.max(len, 1)} ${ROWS}`);
    svgEl.setAttribute('preserveAspectRatio', 'none');
    for (const p of paths) {
      const path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', p.d);
      path.setAttribute('fill', p.color);
      if (p.same) path.setAttribute('class', 'pr-layer');
      svgEl.append(path);
    }
    ghostL.append(svgEl);
  }

  // Un élément par note, gardé d'un dessin à l'autre : seules les propriétés qui changent sont écrites.
  const els = new Map(), stalks = new Map();
  let shortenedMap = new Map();
  function placeNote(n, key, rh = rowH(), p = ppb(), frag = null) {
    let el = els.get(n);
    if (!el) {
      el = h('div', { class: 'pr-note', style: { height: rh - 1 + 'px' } }, h('i', { class: 'pr-rs' }));
      el._n = n; el._st = {};
      els.set(n, el); (frag || notesL).append(el);
    }
    const st = el._st;
    if (st.t !== n.t) { el.style.setProperty('--t', n.t); st.t = n.t; }
    if (st.d !== n.d) { el.style.setProperty('--d', n.d); st.d = n.d; }
    if (st.m !== n.m) { el.style.top = (HI - n.m) * rh + 'px'; st.m = n.m; }
    const v = (0.35 + 0.65 * (n.v ?? 0.75)).toFixed(2);
    if (st.v !== v) { el.style.setProperty('--v', v); st.v = v; }
    const shortReason = shortenedMap.get(n) || '';
    const cls = 'pr-note' + (sel.has(n) ? ' sel' : '') + (n.t >= len ? ' over' : '') + (n.art ? ' art-' + n.art : '') + (lit.has(n) ? ' playing' : '') + (shortReason ? ' shortened' : '');
    if (st.cls !== cls) {
      el.className = cls; st.cls = cls;
      const sym = n.art && ART_INFO[n.art] ? ART_INFO[n.art].sym : null;
      if (sym) el.setAttribute('data-sym', sym); else el.removeAttribute('data-sym');
    }
    if (st.shortReason !== shortReason) {
      st.shortReason = shortReason;
      if (shortReason) el.title = shortReason; else el.removeAttribute('title');
    }
    const lab = rh >= 14 && n.d * p - 1 > 30 ? noteName(n.m, key || getKey(state.project.keyId)) : '';
    if (st.lab !== lab) {
      st.lab = lab;
      if (lab) { if (!el._lab) { el._lab = h('span', {}); el.prepend(el._lab); } el._lab.textContent = lab; }
      else if (el._lab) { el._lab.remove(); el._lab = null; }
    }
  }
  function drawNotes() {
    notesL.style.setProperty('--tc', track() ? track().color : '#e3b25e');
    const live = new Set(notes);
    for (const [n, el] of els) if (!live.has(n)) { el.remove(); els.delete(n); }
    shortenedMap = detectShortenedNotes(notes, len, track());
    const key = getKey(state.project.keyId);
    const rh = rowH(), p = ppb();
    let frag = null;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (!els.has(n) && !frag) frag = document.createDocumentFragment();
      placeNote(n, key, rh, p, frag);
    }
    if (frag) notesL.append(frag);
  }
  function refreshSel() {
    for (const [n, el] of els) {
      if (!el._st) continue;
      const want = sel.has(n);
      const curCls = el._st.cls || '';
      const has = curCls.includes(' sel');
      if (has !== want) {
        el.classList.toggle('sel', want);
        el._st.cls = want ? curCls.replace('pr-note', 'pr-note sel') : curCls.replace(' sel', '');
      }
    }
    for (const [n, st] of stalks) st.classList.toggle('sel', sel.has(n));
  }

  function placeStalk(n, frag = null) {
    let st = stalks.get(n);
    if (!st) { st = h('span', { class: 'pr-stalk' }); st._n = n; stalks.set(n, st); (frag || velInner).append(st); }
    if (st._t !== n.t) { st.style.setProperty('--t', n.t); st._t = n.t; }
    const hgt = Math.round((n.v ?? 0.75) * 100) + '%';
    if (st._h !== hgt) { st.style.height = hgt; st._h = hgt; }
    st.classList.toggle('sel', sel.has(n));
  }
  function drawCcLane(laneId, draftPts = null) {
    const meta = laneMeta(), col = meta.color || '#5ec8e8';
    const t = track(), s0 = clipStart(), s1 = s0 + len, w = Math.max(1, len * ppb()), hh = Math.max(24, velInner.clientHeight || 56);
    const pts = (draftPts || (t ? autoPoints(t, laneId) : [])).filter(p => p.b >= s0 - 1e-4 && p.b <= s1 + 1e-4).sort((a, b) => a.b - b.b);
    const defVal = AUTO_PARAMS[laneId]?.def ?? 0;
    const allPts = draftPts || (t ? autoPoints(t, laneId) : []);
    const isStep = !!AUTO_PARAMS[laneId]?.step;
    laneClearBtn.style.display = pts.length ? '' : 'none';
    laneSmoothBtn.style.display = (!isStep && pts.length >= 3) ? '' : 'none';
    ccSvg.style.display = 'block';
    ccSvg.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    const yOf = v => Math.max(3, Math.min(hh - 3, (1 - Math.max(0, Math.min(1, v))) * (hh - 6) + 3));
    const startVal = allPts.length ? autoValue(allPts, s0, defVal) : defVal;
    const endVal = allPts.length ? autoValue(allPts, s1, defVal) : defVal;
    let d = `M 0 ${yOf(startVal).toFixed(1)}`;
    let prevY = yOf(startVal);
    for (const p of pts) {
      const x = Math.max(0, Math.min(w, (p.b - s0) * ppb()));
      const y = yOf(p.v);
      if (isStep) d += ` L ${x.toFixed(1)} ${prevY.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)}`;
      else d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      prevY = y;
    }
    if (isStep) d += ` L ${w.toFixed(1)} ${prevY.toFixed(1)}`;
    else d += ` L ${w.toFixed(1)} ${yOf(endVal).toFixed(1)}`;
    const fillD = `${d} L ${w.toFixed(1)} ${hh} L 0 ${hh} Z`;
    const circles = pts.map(p => {
      const x = Math.max(0, Math.min(w, (p.b - s0) * ppb()));
      const y = yOf(p.v);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${col}" stroke="#13101a" stroke-width="1.2"/>`;
    }).join('');
    ccSvg.innerHTML = `<path d="${fillD}" fill="${col}" fill-opacity="0.18"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>${circles}`;
  }
  function drawVel() {
    const meta = laneMeta();
    laneBtn.textContent = meta.short;
    laneBtn.style.borderColor = meta.color || '';
    laneBtn.style.color = meta.color || '';
    const isVel = prefs.lane === 'vel';
    velInner.style.setProperty('--tc', track() ? track().color : '#e3b25e');
    if (isVel) {
      laneClearBtn.style.display = 'none';
      laneSmoothBtn.style.display = 'none';
      ccSvg.style.display = 'none';
      const live = new Set(notes);
      for (const [n, st] of stalks) { if (!live.has(n)) { st.remove(); stalks.delete(n); } else st.style.display = ''; }
      let frag = null;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (!stalks.has(n) && !frag) frag = document.createDocumentFragment();
        placeStalk(n, frag);
      }
      if (frag) velInner.append(frag);
    } else {
      for (const st of stalks.values()) st.style.display = 'none';
      drawCcLane(prefs.lane);
    }
  }

  // ---------- Gestes sur la grille ----------
  const posOf = e => {
    const r = gridEl.getBoundingClientRect();
    const x = Math.max(0, e.clientX - r.left), y = Math.max(0, e.clientY - r.top);
    return { x, y, beat: x / ppb(), midi: Math.max(LO, Math.min(HI, HI - Math.floor(y / rowH()))) };
  };

  gridEl.addEventListener('pointerdown', e => {
    if (e.button && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { gridEl.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    e.preventDefault();
    if (pointers.size === 2) {
      // deux doigts : on annule le geste en cours et on fait défiler la vue
      if (gesture && gesture.abort) gesture.abort();
      const pts = [...pointers.values()];
      gesture = { pan: true, mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2, sl: scroller.scrollLeft, st: scroller.scrollTop, width: ppb(), distance: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), rect: scroller.getBoundingClientRect() };
      return;
    }
    if (pointers.size > 2) return;
    const p = posOf(e);
    const noteDom = e.target.closest('.pr-note');
    const n = noteDom ? noteDom._n : null;
    if (n) {
      const r = noteDom.getBoundingClientRect();
      const edge = (e.target.classList.contains('pr-rs') || (e.clientX > r.right - Math.min(14, r.width / 3)))
        ? 'right'
        : (r.width >= 26 && e.clientX < r.left + Math.min(12, r.width / 4))
          ? 'left'
          : null;
      startNoteGesture(n, p, edge);
    } else if (prefs.mode === 'draw') startCreate(p);
    else startBand(p);
  });

  // les mouvements sont regroupés : un seul calcul par image, même si le doigt envoie plus d'événements
  let moveEv = null, moveRaf = 0;
  const flushMove = () => {
    moveRaf = 0;
    const e = moveEv; moveEv = null;
    if (e) handleMove(e);
  };
  gridEl.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    moveEv = { clientX: e.clientX, clientY: e.clientY };
    if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
  });
  function handleMove(e) {
    if (!gesture) return;
    if (gesture.pan) {
      if (gesture.done) return;
      const pts = [...pointers.values()];
      if (pts.length < 2) return;
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const distance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = distance / Math.max(30, gesture.distance);
      // pendant le geste : simple étirement (transform), la vraie mise en page se fait au lâcher
      const s = Math.abs(ratio - 1) > .06 ? Math.max(14, Math.min(400, gesture.width * ratio)) / gesture.width : 1;
      const ox = gesture.sl + gesture.mx - gesture.rect.left - KB_W, tx = mx - gesture.mx;
      gesture.scale = s; gesture.mxLast = mx;
      const tf = `translateX(${tx}px) scaleX(${s})`;
      [gridEl, head].forEach(el => { el.style.transformOrigin = ox + 'px 0'; el.style.transform = tf; });
      velInner.style.transformOrigin = ox + 'px 0';
      velInner.style.transform = `translateX(${-scroller.scrollLeft + tx}px) scaleX(${s})`;
      scroller.scrollTop = gesture.st - (my - gesture.my);
      return;
    }
    gesture.move(posOf(e));
  }

  const endPointer = e => {
    if (!pointers.has(e.pointerId)) return;
    if (moveRaf) { cancelAnimationFrame(moveRaf); flushMove(); }
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.pan) { if (!gesture.done) { endPinch(gesture); gesture.done = true; } if (!pointers.size) gesture = null; return; }
    const g = gesture;
    gesture = null;
    if (e.type === 'pointercancel') { if (g.abort) g.abort(); return; }
    g.up(posOf(e));
  };
  function endPinch(g) {
    [gridEl, head].forEach(el => { el.style.transform = ''; el.style.transformOrigin = ''; });
    velInner.style.transformOrigin = '';
    const anchor = (g.sl + g.mx - g.rect.left - KB_W) / g.width;
    const screenX = (g.mxLast ?? g.mx) - g.rect.left - KB_W;
    const nw = Math.round(g.width * (g.scale || 1));
    if (nw !== ppb()) { prefs.ppb = nw; applyZoom(); }
    scroller.scrollLeft = Math.max(0, anchor * ppb() - screenX);
    velInner.style.transform = `translateX(${-scroller.scrollLeft}px)`;
  }
  gridEl.addEventListener('pointerup', endPointer);
  gridEl.addEventListener('pointercancel', endPointer);

  function startCreate(p) {
    const t = snapF(p.beat);
    if (t >= len) return;
    const n = { t, d: r6(Math.min(defLen(), len - t)), m: snapPitch(scaleView(), p.midi), v: lastVel };
    if (n.d <= 0) return;
    notes.push(n);
    preview(n.m, n.v);
    placeNote(n);
    let stretched = false;
    gesture = {
      move(q) {
        const end = prefs.snap ? r6(Math.ceil(q.beat / grid() - 1e-6) * grid()) : r6(q.beat);
        const d = Math.max(minLen(), r6(end - n.t));
        if (Math.abs(d - n.d) > 1e-6 && Math.abs(q.x - p.x) > 6) { n.d = Math.min(d, r6(len - n.t)); stretched = true; placeNote(n); }
      },
      up() {
        if (stretched) noteLen = LENS.some(l => l.value === n.d) ? n.d : noteLen;
        resolveOverlaps([n]);
        haptic('tap');
        commit();
      },
      abort() { notes = notes.filter(x => x !== n); drawNotes(); },
    };
  }

  function startNoteGesture(n, p, edge) {
    const wasSel = sel.has(n);
    if (prefs.mode === 'select' && !wasSel) { sel = new Set([n]); refreshSel(); syncTop(); }
    const group = sel.has(n) ? [...sel] : [n];
    const orig = group.map(x => ({ x, t: x.t, d: x.d, m: x.m }));
    const o = orig.find(z => z.x === n);
    let moved = false;
    let lastM = n.m;
    gesture = {
      move(q) {
        if (!moved && Math.abs(q.x - p.x) < 6 && Math.abs(q.y - p.y) < 6) return;
        moved = true;
        if (edge === 'right') {
          const end = prefs.snap ? r6(Math.round((o.t + o.d + (q.beat - p.beat)) / grid()) * grid()) : r6(o.t + o.d + (q.beat - p.beat));
          const dd = end - (o.t + o.d);
          orig.forEach(z => { z.x.d = r6(Math.min(len - z.x.t, Math.max(minLen(), z.d + dd))); });
        } else if (edge === 'left') {
          const newStart = prefs.snap ? r6(Math.round((o.t + (q.beat - p.beat)) / grid()) * grid()) : r6(o.t + (q.beat - p.beat));
          const dt = newStart - o.t;
          orig.forEach(z => {
            const endPos = z.t + z.d;
            const clampedT = r6(Math.max(0, Math.min(endPos - minLen(), z.t + dt)));
            z.x.t = clampedT;
            z.x.d = r6(endPos - clampedT);
          });
        } else {
          let dt = snapR(o.t + (q.beat - p.beat)) - o.t;
          const minT = Math.min(...orig.map(z => z.t));
          const maxT = Math.max(...orig.map(z => z.t));
          dt = Math.max(-minT, Math.min(dt, len - grid() - maxT));
          let dm = Math.round(-(q.y - p.y) / rowH());
          const minM = Math.min(...orig.map(z => z.m)), maxM = Math.max(...orig.map(z => z.m));
          dm = Math.max(LO - minM, Math.min(HI - maxM, dm));
          const sv = orig.length === 1 ? scaleView() : null;
          orig.forEach(z => { z.x.t = r6(z.t + dt); z.x.m = sv ? Math.max(LO, Math.min(HI, snapPitch(sv, z.m + dm, dm))) : z.m + dm; });
          if (n.m !== lastM) { lastM = n.m; preview(n.m, n.v ?? 0.7); }
        }
        const key = getKey(state.project.keyId);
        group.forEach(x => placeNote(x, key));
      },
      up() {
        if (!moved) {
          if (prefs.mode === 'draw') {
            notes = notes.filter(x => x !== n);
            sel.delete(n);
            haptic('tap');
            commit();
          } else {
            if (wasSel && sel.size === 1) sel = new Set();
            else sel = new Set([n]);
            preview(n.m, n.v ?? 0.7);
            refreshSel(); syncTop();
          }
          return;
        }
        if (edge === 'right' || edge === 'left') noteLen = LENS.some(l => l.value === n.d) ? n.d : noteLen;
        resolveOverlaps(group);
        haptic('select');
        commit();
      },
      abort() { orig.forEach(z => { z.x.t = z.t; z.x.d = z.d; z.x.m = z.m; }); drawNotes(); },
    };
  }

  function startBand(p) {
    let moved = false;
    const prev = new Set(sel);
    band.style.display = 'none';
    gesture = {
      move(q) {
        if (!moved && Math.abs(q.x - p.x) < 6 && Math.abs(q.y - p.y) < 6) return;
        moved = true;
        const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
        Object.assign(band.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
        const b0 = x0 / ppb(), b1 = x1 / ppb();
        const mHi = HI - Math.floor(y0 / rowH()), mLo = HI - Math.floor(y1 / rowH());
        sel = new Set(notes.filter(n => n.t < b1 && n.t + n.d > b0 && n.m >= mLo && n.m <= mHi));
        for (const [x, el] of els) if (((el._st && el._st.cls) || '').includes(' sel') !== sel.has(x)) placeNote(x);
      },
      up(q) {
        band.style.display = 'none';
        if (!moved) { sel = new Set(); cursor = Math.max(0, Math.min(len, snapR(q.beat))); placeCursor(); }
        refreshSel(); syncTop();
      },
      abort() { band.style.display = 'none'; sel = prev; drawNotes(); },
    };
  }

  // ---------- Vélocité & CC1/CC11/CC64 ----------
  velInner.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { velInner.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    const r = velInner.getBoundingClientRect();
    const beatAt = x => (x - r.left) / ppb();
    if (prefs.lane !== 'vel') {
      const laneId = prefs.lane;
      const isStep = !!AUTO_PARAMS[laneId]?.step;
      const s0 = clipStart(), s1 = s0 + len;
      const t0 = track();
      let pts = (t0 ? autoPoints(t0, laneId) : []).map(p => ({ ...p }));
      const quant = b => r6(Math.max(s0, Math.min(s1, s0 + Math.round(Math.max(0, Math.min(len, b)) * 8) / 8)));
      const valCc = ev => {
        const yRaw = Math.max(0, Math.min(1, 1 - (ev.clientY - r.top) / Math.max(1, r.height)));
        const hasPenPressure = ev.pointerType === 'pen' && Number.isFinite(ev.pressure) && ev.pressure > 0 && ev.pressure < 1;
        const raw = (!isStep && hasPenPressure && laneId !== 'pitch') ? Math.max(0, Math.min(1, yRaw * 0.72 + ev.pressure * 0.28)) : yRaw;
        return isStep ? (raw >= 0.5 ? 1 : 0) : Math.round(raw * 100) / 100;
      };
      const putPoint = ev => {
        const b = quant(beatAt(ev.clientX));
        const v = valCc(ev);
        const tol = 0.09;
        pts = pts.filter(p => Math.abs(p.b - b) > tol);
        pts.push({ b, v });
        pts.sort((a, c) => a.b - c.b);
        drawCcLane(laneId, pts);
      };
      putPoint(e);
      let lastCc = null, vrCc = 0;
      const moveCc = ev => { lastCc = { clientX: ev.clientX, clientY: ev.clientY, pointerType: ev.pointerType, pressure: ev.pressure }; if (!vrCc) vrCc = requestAnimationFrame(() => { vrCc = 0; if (lastCc) putPoint(lastCc); lastCc = null; }); };
      const upCc = () => {
        if (vrCc) { cancelAnimationFrame(vrCc); vrCc = 0; if (lastCc) putPoint(lastCc); lastCc = null; }
        velInner.removeEventListener('pointermove', moveCc);
        velInner.removeEventListener('pointerup', upCc);
        velInner.removeEventListener('pointercancel', upCc);
        // Compact redundant consecutive identical values on step lanes
        const finalPts = isStep ? pts.filter((p, i) => i === 0 || p.v !== pts[i - 1].v) : pts;
        committing = true;
        try {
          update(pr => {
            const f = findClip(pr.song, clipId);
            if (!f) return;
            f.track.auto = f.track.auto || {};
            f.track.auto[laneId] = finalPts;
          });
        } finally { committing = false; }
        drawVel();
        if (transport.playing) { setFocus(focusOf()); refreshScore(song()); }
      };
      velInner.addEventListener('pointermove', moveCc);
      velInner.addEventListener('pointerup', upCc);
      velInner.addEventListener('pointercancel', upCc);
      return;
    }
    const valAt = y => Math.max(0.05, Math.min(1, 1 - (y - r.top) / r.height));
    const pick = x => {
      const b = beatAt(x);
      const tol = 14 / ppb();
      const pool = notes.filter(n => Math.abs(n.t - b) <= tol);
      if (!pool.length) return null;
      pool.sort((a, c) => (sel.has(c) ? 1 : 0) - (sel.has(a) ? 1 : 0) || Math.abs(a.t - b) - Math.abs(c.t - b));
      return pool[0];
    };
    let n = pick(e.clientX);
    // glisser en balayant : chaque note touchée prend la hauteur du doigt (dessin de nuances)
    const sweep = !n || !sel.has(n);
    const group = n && sel.has(n) ? [...sel] : null;
    const base = group ? group.map(x => ({ x, v: x.v ?? 0.75 })) : null;
    const y0 = e.clientY;
    const v0 = n ? (n.v ?? 0.75) : 0;
    const apply = ev => {
      if (group) {
        const dv = valAt(ev.clientY) - valAt(y0);
        base.forEach(z => { z.x.v = Math.round(Math.max(0.05, Math.min(1, z.v + dv)) * 100) / 100; placeStalk(z.x); });
      } else if (sweep) {
        const m = pick(ev.clientX);
        if (m) { m.v = Math.round(valAt(ev.clientY) * 100) / 100; n = m; placeStalk(m); }
      }
    };
    apply(e);
    let last = null, vr = 0;
    const move = ev => { last = { clientX: ev.clientX, clientY: ev.clientY }; if (!vr) vr = requestAnimationFrame(() => { vr = 0; if (last) apply(last); last = null; }); };
    const up = () => {
      if (vr) { cancelAnimationFrame(vr); vr = 0; if (last) apply(last); last = null; }
      velInner.removeEventListener('pointermove', move);
      velInner.removeEventListener('pointerup', up);
      velInner.removeEventListener('pointercancel', up);
      if (n) { lastVel = n.v; preview(n.m, n.v); }
      if (n || group) commit();
      void v0;
    };
    velInner.addEventListener('pointermove', move);
    velInner.addEventListener('pointerup', up);
    velInner.addEventListener('pointercancel', up);
  });

  // position de défilement mémorisée : la boucle de lecture n'a pas à la relire (lecture = mise en page forcée)
  const sv = { x: 0, w: 0 };
  const measureSv = () => { sv.x = scroller.scrollLeft; sv.w = scroller.clientWidth; };
  scroller.addEventListener('scroll', () => { sv.x = scroller.scrollLeft; if (gesture && gesture.pan && !gesture.done) return; velInner.style.transform = `translateX(${-sv.x}px)`; }, { passive: true });
  window.addEventListener('resize', measureSv);
  requestAnimationFrame(measureSv);

  // ---------- Lecture ----------
  const focusOf = () => ({ start: clipStart(), end: clipStart() + len, only: prefs.solo ? trackId : null });
  async function togglePlay() {
    ensureAudio();
    if (transport.playing || pendingPlay) { pendingPlay = false; stopSong(); return; }
    pendingPlay = true;
    setFocus(focusOf());
    playBtn.classList.add('loading');
    try { await playSong(song(), state.project.bpm, clipStart()); }
    catch (e) { toast('Lecture impossible : ' + (e.message || 'moteur audio')); }
    finally { pendingPlay = false; playBtn.classList.remove('loading'); }
  }
  playBtn.addEventListener('click', togglePlay);
  const syncPlay = () => {
    playBtn.innerHTML = '';
    playBtn.append(svg(transport.playing ? ICONS.stop : ICONS.play));
    playBtn.classList.toggle('on', transport.playing);
  };
  document.addEventListener('transport', syncPlay);
  // Pendant la lecture : les touches du clavier de gauche et les notes du clip s'allument quand elles sonnent
  const lit = new Map(); // note → true (notes du clip allumées)
  const litKeys = new Set();
  function lightPlaying(rel) {
    const now = new Set(), midis = new Set();
    if (rel !== null) notes.forEach(n => { if (n.t <= rel + 1e-6 && rel < n.t + n.d) { now.add(n); midis.add(n.m); } });
    for (const n of [...lit.keys()]) if (!now.has(n)) { lit.delete(n); const el = els.get(n); if (el) el.classList.remove('playing'); }
    now.forEach(n => { if (!lit.has(n)) { lit.set(n, true); const el = els.get(n); if (el) el.classList.add('playing'); } });
    for (const m of [...litKeys]) if (!midis.has(m)) { litKeys.delete(m); const k = keyEls.get(m); if (k) k.classList.remove('play-on'); }
    midis.forEach(m => { if (!litKeys.has(m)) { litKeys.add(m); const k = keyEls.get(m); if (k) k.classList.add('play-on'); } });
  }
  // à chaque image pendant la lecture ; au repos, quelques vérifications par seconde seulement
  let raf = 0, idleT = 0, headOn = null, closedLoop = false, lastSync = 0, lastPpb = 0;
  const heads = playheadAnimator();
  const loop = () => {
    if (closedLoop) return;
    const heard = heardPosition();
    lightPlaying(heard >= 0 ? heard - clipStart() : null);
    const pos = songPosition();
    if (pos >= 0) {
      const rel = pos - clipStart();
      if (headOn !== true) { headOn = true; playhead.style.opacity = '1'; lastSync = 0; }
      const nowMs = performance.now();
      if (nowMs - lastSync > 240 || ppb() !== lastPpb) {
        lastSync = nowMs; lastPpb = ppb();
        const ahead = songPositionAhead(PLAYHEAD_AHEAD);
        if (ahead < pos) lastSync = 0;
        heads.sync([[playhead, rel * ppb(), ahead >= pos ? (ahead - clipStart()) * ppb() : null]]);
      }
      const x = KB_W + rel * ppb();
      if (!sv.w) measureSv();
      if (x > sv.x + sv.w - 30 || x < sv.x + KB_W) { scroller.scrollLeft = Math.max(0, x - KB_W - 30); sv.x = scroller.scrollLeft; }
    } else if (headOn !== false) { headOn = false; heads.stop(); playhead.style.opacity = '0'; }
    if (transport.playing) raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const kickLoop = () => { clearTimeout(idleT); idleT = 0; cancelAnimationFrame(raf); lastSync = 0; if (!closedLoop) raf = requestAnimationFrame(loop); };
  document.addEventListener('transport', kickLoop);

  // ---------- Clavier d'ordinateur (tablette avec clavier, Chromebook) ----------
  const onKey = e => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteSel(); e.preventDefault(); }
    else if (mod && e.key.toLowerCase() === 'a') { sel = new Set(notes); refreshSel(); syncTop(); e.preventDefault(); }
    else if (mod && e.key.toLowerCase() === 'c') { copySel(); e.preventDefault(); }
    else if (mod && e.key.toLowerCase() === 'v') { paste(); e.preventDefault(); }
    else if (mod && e.key.toLowerCase() === 'd') { duplicateSel(); e.preventDefault(); }
    else if (mod && e.key.toLowerCase() === 'z') { if (e.shiftKey) redo(); else undo(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && sel.size) { transpose(e.shiftKey ? 12 : 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown' && sel.size) { transpose(e.shiftKey ? -12 : -1); e.preventDefault(); }
    else if (e.key === ' ') { togglePlay(); e.preventDefault(); }
    else if (e.key === 'q' || e.key === 'Q') quantize();
  };
  document.addEventListener('keydown', onKey);

  // ---------- Saisie pas à pas au clavier MIDI ----------
  // À l'arrêt, chaque note jouée se pose au curseur, qui avance de la durée choisie ; un accord se pose d'un bloc.
  let step = { at: 0, t: 0, d: 0 };
  const offMidi = onMidi(msg => {
    if (msg.type !== 'on' || transport.playing || document.querySelector('.sheet.open')) return;
    if (msg.note < LO || msg.note > HI) return;
    const now = performance.now();
    const chord = now - step.at < 90;
    const t = chord ? step.t : cursor;
    if (t >= len) { toast('Curseur au bout du clip : recule-le en touchant la règle'); return; }
    const d = r6(Math.min(defLen(), len - t));
    const n = { t, d, m: Math.max(LO, Math.min(HI, msg.note)), v: Math.round(Math.max(0.15, msg.vel) * 100) / 100 };
    preview(n.m, n.v);
    notes.push(n);
    resolveOverlaps([n]);
    if (!chord) sel = new Set();
    sel.add(n);
    step = { at: now, t, d };
    cursor = Math.min(len, r6(t + d));
    placeCursor();
    commit();
  });

  // ---------- Synchronisation avec l'historique ----------
  let lastScaleSig = JSON.stringify([state.project.song.scale, state.settings.scaleView, state.project.keyId]);
  const off = onChange(() => {
    if (committing) return;
    const f = cur();
    if (!f) { close(); return; }
    if (sig(f.clip.notes) !== sig(notes) || f.clip.len !== len) {
      const keepSel = sel.size;
      load();
      layout();
      if (keepSel) syncTop();
    } else { syncTop(); const sc = JSON.stringify([state.project.song.scale, state.settings.scaleView, state.project.keyId]); if (sc !== lastScaleSig) { lastScaleSig = sc; drawBg(); drawKeys(); scaleBtn.lastChild.textContent = scaleTitle(); } }
  });

  // ---------- Retour Android et fermeture ----------
  const prevBack = window.pupitreBack;
  const prevToggle = window.pupitreTogglePlay;
  window.pupitreBack = () => {
    if (document.querySelector('.sheet.open')) return prevBack ? prevBack() : false;
    close();
    return true;
  };
  window.pupitreTogglePlay = () => togglePlay();

  function close() {
    if (closed || !overlay.isConnected) return;
    closed = true;
    stopSong();
    setFocus(null);
    off();
    cancelAnimationFrame(raf); clearTimeout(idleT); closedLoop = true; heads.stop(); window.removeEventListener('resize', measureSv); document.removeEventListener('transport', kickLoop);
    document.removeEventListener('transport', syncPlay);
    document.removeEventListener('keydown', onKey);
    offMidi();
    window.pupitreBack = prevBack;
    window.pupitreTogglePlay = prevToggle;
    overlay.classList.remove('open');
    setTimeout(() => overlay.remove(), 180);
    active = null;
    document.body.classList.remove('pr-open');
    refreshScore(song());
  }
  active = close;
  document.body.classList.add('pr-open'); // le studio caché derrière n'est plus dessiné

  drawKeys();
  layout();
  overlay.classList.toggle('mode-select', prefs.mode === 'select');
  // vue centrée sur les notes du clip (ou autour du Do central)
  requestAnimationFrame(() => {
    const ms = notes.map(n => n.m);
    if (closed || !track()) return;
    const center = ms.length ? (Math.min(...ms) + Math.max(...ms)) / 2 : (inst(track().inst).comfort ? (inst(track().inst).comfort[0] + inst(track().inst).comfort[1]) / 2 : 60);
    scroller.scrollTop = Math.max(0, (HI - center) * rowH() + TOP_H - scroller.clientHeight / 2);
  });
  if (prefs.hint) {
    prefs.hint = false;
    setTimeout(() => toast('Touche pour poser une note, glisse pour l\'allonger. Deux doigts pour déplacer la vue ou zoomer.'), 300);
  }
  return close;
}
