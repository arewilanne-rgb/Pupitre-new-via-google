// Feuille « Mixage automatique » : rôles des pistes, analyse de tout le morceau, proposition détaillée, application
// (annulable). 3.29.34 : suivi par passage, masquages, placement sur la scène, renfort local, analyse suivie.
import { h, svg, ICONS, haptic, toast, sheet } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import {matchLevels} from '../mix-check.js';
import {analyzeBuffer} from './automaster.js';
import {renderOffline} from '../audio.js';
import {audioEvents} from './audioclip.js';
import {songEvents,autoEvents} from './song.js';
import { stopSong, syncBuses, songTimeMap } from './engine.js';
import { ROLES, SEATINGS, guessRoles, analyzeSong, proposeMix, applyMix } from './automix.js';

const dbOf = v => (v <= 0.001 ? '−∞' : (20 * Math.log10(v)).toFixed(1).replace('-', '−').replace('.', ','));
const dbTxt = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace('.', ',');
const panTxt = p => (Math.abs(p) < 0.04 ? 'C' : (p < 0 ? 'G ' : 'D ') + Math.round(Math.abs(p) * 100));
const depthTxt = d => d == null ? '' : d < 0.25 ? 'devant' : d < 0.55 ? 'milieu' : 'au fond';

export function openAutoMix({ onApplied = () => {} } = {}) {
  stopSong();
  const song = () => state.project.song;
  let roles = guessRoles(song()), meas = null, prop = null, busy = false, stop = false, progress = null;
  const opts = { pans: true, seating: state.settings.autoMixSeating || 'americaine', depth: true, space: true, follow: true, masking: true, localLift: true };
  const skipped = new Set(); // masquages décochés
  const locked = new Set(); // pistes verrouillées par l'utilisateur (5.5)
  let player=null;
  const silence=()=>{player?.close().catch(()=>{});player=null;};
  sheet('Mixage automatique', (body, close) => {
    const selection=()=>{
          const per = {};
          for (const [id, p] of Object.entries(prop.per)) per[id] = { ...p, eq: (p.eq || []).filter(e => !prop.masks.some(mk => mk.victim === id && mk.keeper === e.keeper && skipped.has(mk.id))),
            melodyCut:p.melodyKeeper&&prop.masks.some(mk=>mk.victim===id&&mk.keeper===p.melodyKeeper&&skipped.has(mk.id))?null:p.melodyCut };
      return per;
    };
    async function compare(){
      if(busy)return;
      stopSong();silence();stop=false;
      const bpm=state.project.bpm,a=structuredClone(song()),b=structuredClone(a);
      applyMix(b,selection(),{eq:opts.masking});
      const all=[...songEvents(a),...audioEvents(a,bpm)];
      const from=all.reduce((v,x)=>Math.min(v,x.beat),Infinity),to=Math.min(from+24,all.reduce((v,x)=>Math.max(v,x.beat+x.dur),0));
      if(!(to>from))return toast('Aucun passage à comparer');
      const render=async s=>{
        await syncBuses(s);
        const ev=[...songEvents(s,{from,to}),...audioEvents(s,bpm,{from,to})].map(e=>({...e,beat:e.beat-from})).concat(autoEvents(s,from,to));
        return renderOffline(ev,bpm,to-from,44100,songTimeMap(s,bpm,from),{tailSeconds:.4});
      };
      busy=true;draw();
      try{
        const c=player=new AudioContext();await c.resume().catch(()=>{});
        const x=await render(a);if(stop||c!==player||c.state==='closed'){silence();return;}const y=await render(b);
        if(stop||c!==player||c.state==='closed'||!body.isConnected){silence();return;}
        const {ga,gb}=matchLevels(analyzeBuffer(x),analyzeBuffer(y));
        const start=c.currentTime+.12;
        const gains=[x,y].map((buffer,i)=>{
          const src=c.createBufferSource(),g=c.createGain();src.buffer=buffer;src.loop=true;
          src.connect(g);g.connect(c.destination);g.gain.value=i?0:ga;src.start(start);return g.gain;
        });
        sheet('A/B à sonie égale',(box,end)=>{
          const choose=i=>{if(c.state==='closed')return;gains[0].setTargetAtTime(i?0:ga,c.currentTime,.009);gains[1].setTargetAtTime(i?gb:0,c.currentTime,.009);};
          box.append(h('p',{class:'fine'},'Extrait en boucle · A au départ'),...['A · Avant','B · AutoMix'].map((name,i)=>h('button',{class:'btn',onclick:()=>choose(i)},name)),h('button',{class:'btn',onclick:end},'Arrêter'));
        },{onClose:silence});
      }catch(e){silence();toast(e.message);}finally{await syncBuses(song());busy=false;if(body.isConnected)draw();}
    }
    const recompute = () => { if (meas) prop = proposeMix(song(), roles, meas, { ...opts, locked }); };
    const run = async () => {
      if (busy) return;
      busy = true; stop = false; progress = { text: 'Préparation…', p: 0 }; draw();
      const t0 = performance.now();
      try {
        const m = await analyzeSong(song(), state.project.bpm, { onStep: s => { progress = { ...s, t: performance.now() - t0 }; paintProgress(); }, shouldStop: () => stop });
        if (m.stopped) toast('Analyse arrêtée : rien n’a changé'); else { meas = m; recompute(); }
      } catch (e) { toast(e.message || 'Analyse impossible'); }
      syncBuses(song());
      busy = false; progress = null; draw();
    };
    const bar = h('progress', { max: '1', style: 'width:100%' }), barText = h('p', { class: 'amx-status fine' });
    const paintProgress = () => { if (!progress) return; bar.value = progress.p || 0; barText.textContent = `${progress.text}${progress.n ? ` (${Math.min(progress.i + 1, progress.n)}/${progress.n})` : ''} · ${Math.round((progress.p || 0) * 100)} %${progress.t ? ' · ' + Math.round(progress.t / 1000) + ' s' : ''}`; };
    const toggle = (label, key, help) => h('button', { class: 'rg-toggle' + (opts[key] ? ' on' : ''), 'aria-pressed': String(!!opts[key]), title: help || '', onclick: () => { opts[key] = !opts[key]; recompute(); draw(); } }, h('span', { class: 'rg-box' }), label);
    const draw = () => {
      body.innerHTML = '';
      body.append(h('p', { class: 'sheet-text' }, 'Indique le rôle de chaque piste. L’appli analyse les pistes MIDI et audio sur tout le morceau, mesure par mesure, puis règle les volumes, place l’orchestre sur la scène, fait reculer l’accompagnement là où il couvre la mélodie et sépare les pistes qui se masquent.'));
      const tracks = song().tracks.filter(t => t.clips.length);
      const list = h('div', { class: 'amx-list' });
      tracks.forEach(t => {
        const p = prop && prop.per[t.id];
        const lines = p ? [
          `${dbOf(t.vol)} → ${dbOf(p.vol)} dB · ${panTxt(t.pan || 0)} → ${panTxt(p.pan)}${p.depth !== undefined ? ' · ' + depthTxt(p.depth) : ''}`,
          p.leadReduction>.1 ? 'Recul de '+dbTxt(-p.leadReduction)+' dB pour laisser passer la mélodie' : null,
          p.makeup ? 'Renfort local de '+dbTxt(p.makeup)+' dB' : null,
          p.rideBars ? `Recule jusqu’à −${String(p.rideMax).replace('.', ',')} dB sur ${p.rideBars} mesure${p.rideBars > 1 ? 's' : ''} où il couvre la mélodie` : null,
          p.eq?.length ? `Égaliseur : −${Math.abs(p.eq[0].g)} dB vers ${p.eq.map(e => prop.bandNames[e.k]||e.f+' Hz').join(' et ')} pour laisser la place à ${song().tracks.find(x => x.id === p.eq[0].keeper)?.name || 'une autre piste'}` : null,
        ].filter(Boolean) : [];
        const isLock = locked.has(t.id);
        list.append(h('div', { class: 'amx-row', style: { '--tc': t.color } },
          h('div', { class: 'amx-name' }, h('b', {}, t.name), ...(isLock ? [h('small', {}, 'Verrouillée : conservée telle quelle')] : lines.length ? lines.map(x => h('small', { class: 'mono', style: 'display:block' }, x)) : [h('small', {}, roles[t.id] ? '' : 'Pas de notes : laissée telle quelle')])),
          h('button', { class: 'snd-var' + (isLock ? ' on' : ''), title: 'Verrouiller cette piste pour que le mixage automatique ne la modifie pas', onclick: () => { if (locked.has(t.id)) locked.delete(t.id); else locked.add(t.id); recompute(); draw(); } }, isLock ? 'Verrouillée' : 'Verrouiller'),
          roles[t.id] !== null || t.type === 'audio' ? h('div', { class: 'snd-vars compact amx-roles' }, ROLES.map(r => h('button', {
            class: 'snd-var' + (roles[t.id] === r.id ? ' on' : ''), title: r.aide,
            onclick: () => { if (r.id === 'lead') Object.keys(roles).forEach(k => { if (roles[k] === 'lead') roles[k] = 'counter'; }); roles[t.id] = r.id; recompute(); draw(); },
          }, r.nom))) : null));
      });
      const seat = h('div', { class: 'snd-vars compact' }, SEATINGS.map(x => h('button', { class: 'snd-var' + (opts.seating === x.id ? ' on' : ''), title: x.aide, onclick: () => { opts.seating = x.id; updateSettings(s => { s.autoMixSeating = x.id; }); recompute(); draw(); } }, x.nom)));
      body.append(list,
        h('p', { class: 'sheet-label' }, 'Ce que fait le mixage'),
        h('div', { class: 'row-gap wrap amx-opts' },
          toggle('Suivre les passages', 'follow', 'Mesure par mesure : l’accompagnement recule là où il couvre la mélodie, et seulement là'),
          toggle('Séparer les masquages', 'masking', 'Petites coupures d’égaliseur là où deux pistes se cachent l’une l’autre'),
          toggle('Placer sur la scène', 'pans', 'Panoramique selon le plan d’orchestre choisi'),
          toggle('Profondeur', 'depth', 'Cordes devant, bois au milieu, cuivres et percussions au fond ; banques importées comprises'),
          toggle('Même espace pour tous', 'space', 'Réverbération selon le rôle'),
          toggle('Renfort local', 'localLift', 'Jusqu’à +10 dB (+12 dB banques importées) avec protection des crêtes et présence préservée.')),
        opts.pans ? h('div', {}, h('p', { class: 'fine' }, 'Plan d’orchestre'), seat) : null);
      if (busy) { body.append(bar, barText, h('div', { class: 'row-end' }, h('button', { class: 'btn', onclick: () => { stop = true; barText.textContent = 'Arrêt après la piste en cours…'; } }, 'Annuler'))); paintProgress(); }
      if (prop?.masks?.length && opts.masking) {
        const names = id => song().tracks.find(t => t.id === id)?.name || '?';
        body.append(h('p', { class: 'sheet-label' }, 'Masquages repérés'), ...prop.masks.slice(0, 8).map(mk => h('label', { class: 'fine', style: 'display:flex;gap:8px;align-items:center' },
          (() => { const c = h('input', { type: 'checkbox', checked: !skipped.has(mk.id) }); c.addEventListener('change', () => { if (c.checked) skipped.delete(mk.id); else skipped.add(mk.id); }); return c; })(),
          h('span', {}, `${names(mk.victim)} couvre ${names(mk.keeper)} vers ${mk.bands.map(k => prop.bandNames[k]).join(' et ')} sur ${Math.round(mk.share * 100)} % des ${mk.bars} mesures communes`))));
      }
      if (prop && prop.tips.length) body.append(h('p', { class: 'sheet-label' }, 'Conseils'), ...prop.tips.map(t => h('p', { class: 'composer-advice' }, t)));
      if(prop)body.append(h('button',{class:'btn',disabled:busy,onclick:compare},'Comparer A/B à sonie égale'));
      body.append(h('div', { class: 'row-end' },
        h('button', { class: 'btn' + (prop ? '' : ' primary'), disabled: busy ? true : null, onclick: run }, svg(ICONS.wave), prop ? 'Réanalyser' : 'Analyser le morceau'),
        prop ? h('button', { class: 'btn primary', disabled: busy ? true : null, onclick: () => {
          const per=selection();
          update(pr => { applyMix(pr.song, per, { eq: opts.masking }); });
          syncBuses(song());
          haptic('success'); close(); onApplied();
          toast('Mixage appliqué · Annuler restaure les pistes', 'gold');
        } }, 'Appliquer le mixage') : null));
    };
    draw();
  },{onClose:()=>{stop=true;silence();}});
}
