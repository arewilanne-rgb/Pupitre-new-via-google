// 3.26.26 / 5.7.0 : choix et réglages directs de la salle partagée du morceau (St Paul’s mesurée,
// IR utilisateur importées, préréglages Studio & Cinéma, bypass A/B en direct).
import { h, sheet, haptic, toast } from '../ui.js';
import { state, update } from '../state.js';
import { effectPresets } from '../fx-presets.js';
import { ensureAudio, setSendRoom, setSendRoomBypass, sendRoomBypassed } from '../audio.js';
import { prepareStudioReverb } from '../fx-studio.js';
import { defaultParams } from '../fxrack.js';
import { listCustomIRs, importCustomIR, deleteCustomIR } from '../custom-ir.js';

const STPAULS_PARAMS = {
  irSource: 'stpauls',
  customIrId: '',
  decay: 2.1,
  pre: 22,
  lowcut: 160,
  highcut: 9500,
  width: 1.15,
  duck: 2,
};

const DIRECT_SLIDERS = [
  { key: 'pre', label: 'Pré-délai', min: 0, max: 100, step: 1, fmt: v => Math.round(v) + ' ms' },
  { key: 'decay', label: 'Durée', min: 0.4, max: 8, step: 0.1, fmt: v => Number(v).toFixed(1).replace('.', ',') + ' s' },
  { key: 'highDecay', label: 'Aigus', min: 0.2, max: 1.0, step: 0.05, fmt: v => Number(v).toFixed(2).replace('.', ',') + ' ×' },
  { key: 'lowcut', label: 'Coupe-bas', min: 60, max: 400, step: 5, fmt: v => Math.round(v) + ' Hz' },
  { key: 'width', label: 'Largeur', min: 0.5, max: 1.3, step: 0.05, fmt: v => Math.round(v * 100) + ' %' },
  { key: 'duck', label: 'Ducking', min: 0, max: 8, step: 0.5, fmt: v => Number(v).toFixed(1).replace('.', ',') + ' dB' },
];

export const sendRoomLabel = song => song?.sendRoom ? (song.sendRoom.name || 'Studio') : 'D’origine';

function roomParamsOf(room) {
  const { mix, ...base } = defaultParams('spaceverb');
  if (!room?.params) return base;
  const { mix: _ignored, ...rest } = room.params;
  return { ...base, ...rest };
}

function sectionTitle(text) {
  return h('h4', { style: 'margin:14px 0 6px;font-size:12.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--faint)' }, text);
}

export function openSendRoom(onDone = () => {}) {
  sheet('Salle partagée', body => {
    let customIRs = [];
    let drawToken = 0;

    const refreshIRs = async () => {
      const tok = drawToken;
      const list = await listCustomIRs();
      if (tok !== drawToken || !body.isConnected) return;
      customIRs = list;
      draw();
    };

    const pick = (room, label) => async () => {
      haptic('select');
      if (sendRoomBypassed()) setSendRoomBypass(false);
      if (room) {
        try { await prepareStudioReverb(ensureAudio(), room.params); } catch (_) { /* calculée à la volée */ }
      }
      update(pr => { pr.song.sendRoom = room; });
      void setSendRoom(room?.params || null);
      toast('Salle partagée : ' + label);
      draw();
      onDone();
    };

    const draw = () => {
      const myToken = ++drawToken;
      body.innerHTML = '';
      const cur = state.project.song.sendRoom;
      const bypassed = sendRoomBypassed();
      const users = (state.project.song.tracks || []).filter(t => (t.tone?.rev || 0) > 0.02).length;

      // Barre A/B Bypass en direct
      const abRow = h('div', { class: 'row-gap wrap', style: 'margin-bottom:10px' },
        h('button', {
          class: 'btn small' + (!bypassed ? ' primary' : ' ghost'),
          'aria-pressed': String(!bypassed),
          onclick: () => { haptic('select'); setSendRoomBypass(false); draw(); },
        }, 'A · Salle active'),
        h('button', {
          class: 'btn small' + (bypassed ? ' primary' : ' ghost'),
          'aria-pressed': String(bypassed),
          onclick: () => { haptic('select'); setSendRoomBypass(true); draw(); },
        }, 'B · Sans salle')
      );
      body.append(abRow);

      body.append(h('p', { class: 'fine', style: 'margin-top:0' },
        'Toutes les pistes qui envoient de la réverbération partagent cette salle : un seul calcul pour tout l’orchestre, et des instruments qui sonnent dans la même pièce. '
        + (users ? `${users} piste${users > 1 ? 's' : ''} y envoie${users > 1 ? 'nt' : ''} déjà du son.` : 'Aucune piste n’y envoie encore de son : monte « Réverbération » dans les réglages fins d’une piste.')
      ));

      // Section 1 — Salles mesurées & IR personnalisées
      body.append(sectionTitle('Salles mesurées & IR personnalisées'));
      const isStPauls = cur?.params?.irSource === 'stpauls' || cur?.preset === 'stpauls';
      const stPaulsRoom = {
        preset: 'stpauls',
        name: 'St Paul’s Concert Hall',
        params: { ...roomParamsOf(null), ...STPAULS_PARAMS },
      };

      const fileInput = h('input', {
        type: 'file',
        accept: '.wav,.flac,audio/wav,audio/x-wav,audio/flac',
        style: 'display:none',
        onchange: async e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            toast('Import de la réponse impulsionnelle…');
            const meta = await importCustomIR(file, ensureAudio());
            customIRs = await listCustomIRs();
            const customRoom = {
              preset: 'custom:' + meta.id,
              name: meta.name,
              params: {
                ...roomParamsOf(null),
                irSource: 'custom',
                customIrId: meta.id,
                decay: Math.max(0.4, Math.min(8, meta.duration || 2.1)),
                pre: 18,
                lowcut: 140,
                highcut: 11000,
                width: 1.1,
                duck: 2,
              },
            };
            await pick(customRoom, meta.name)();
          } catch (err) {
            toast(err?.message || 'Impossible d’importer cette IR');
          }
        },
      });

      const measuredRow = h('div', { class: 'row-gap wrap' },
        h('button', {
          class: 'btn small' + (isStPauls ? ' primary' : ' ghost'),
          onclick: pick(stPaulsRoom, 'St Paul’s Concert Hall'),
        }, 'St Paul’s Concert Hall (IR mesurée · 2,1 s)'),
        h('button', {
          class: 'btn small ghost',
          onclick: () => fileInput.click(),
        }, '+ Importer une IR (.wav / .flac)'),
        fileInput
      );
      body.append(measuredRow);

      if (customIRs.length) {
        const irList = h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-top:8px' });
        for (const ir of customIRs) {
          const sel = cur?.params?.irSource === 'custom' && cur?.params?.customIrId === ir.id;
          const durTxt = Number(ir.duration || 0).toFixed(1).replace('.', ',') + ' s';
          const irRoom = {
            preset: 'custom:' + ir.id,
            name: ir.name,
            params: {
              ...roomParamsOf(null),
              irSource: 'custom',
              customIrId: ir.id,
              decay: Math.max(0.4, Math.min(8, ir.duration || 2.1)),
              pre: 18,
              lowcut: 140,
              highcut: 11000,
              width: 1.1,
              duck: 2,
            },
          };
          irList.append(h('div', { class: 'row-gap', style: 'justify-content:space-between' },
            h('button', {
              class: 'btn small' + (sel ? ' primary' : ' ghost'),
              style: 'flex:1;justify-content:flex-start;text-align:left',
              onclick: pick(irRoom, ir.name),
            }, `${ir.name} (${durTxt} · ${ir.channels === 1 ? 'mono' : 'stéréo'})`),
            h('button', {
              class: 'btn small ghost',
              title: 'Supprimer cette IR',
              'aria-label': 'Supprimer ' + ir.name,
              onclick: async () => {
                haptic('select');
                await deleteCustomIR(ir.id);
                customIRs = await listCustomIRs();
                if (sel) {
                  update(pr => { pr.song.sendRoom = null; });
                  void setSendRoom(null);
                  onDone();
                }
                toast('IR supprimée : ' + ir.name);
                draw();
              },
            }, 'Suppr.')
          ));
        }
        body.append(irList);
      }

      // Section 2 — Salles Studio & Cinéma
      body.append(sectionTitle('Salles Studio & Cinéma'));
      const presetGrid = h('div', { class: 'row-gap wrap' });
      presetGrid.append(h('button', {
        class: 'btn small' + (!cur ? ' primary' : ' ghost'),
        onclick: pick(null, 'd’origine'),
      }, 'D’origine (salle légère, 3 s)'));
      for (const p of effectPresets('spaceverb').filter(x => x.id !== 'default' && !x.byInstrument)) {
        const { mix, ...params } = p.params;
        const sel = cur && cur.preset === p.id && params.irSource !== 'stpauls' && params.irSource !== 'custom';
        presetGrid.append(h('button', {
          class: 'btn small' + (sel ? ' primary' : ' ghost'),
          onclick: pick({ preset: p.id, name: p.name, params: { ...params, irSource: 'procedural', customIrId: '' } }, p.name),
        }, p.name));
      }
      body.append(presetGrid);
      if (cur && !cur.preset) {
        body.append(h('p', { class: 'fine' }, 'Salle actuelle : ' + (cur.name || 'personnalisée') + ' (reprise d’une réverbération de piste).'));
      }

      // Section 3 — Réglages directs de la salle
      body.append(sectionTitle('Réglages directs de la salle'));
      const liveParams = roomParamsOf(cur);
      const isExtIR = liveParams.irSource === 'stpauls' || liveParams.irSource === 'custom';
      const slidersWrap = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 16px' });

      const buildRoom = params => {
        const prev = state.project.song.sendRoom;
        return prev
          ? { ...prev, params: { ...params } }
          : { preset: 'custom-room', name: 'Salle personnalisée', params: { ...params } };
      };

      for (const s of DIRECT_SLIDERS) {
        const valSpan = h('span', { class: 'fine', style: 'margin-left:auto' }, s.fmt(liveParams[s.key]));
        const input = h('input', {
          type: 'range',
          min: String(s.min),
          max: String(s.max),
          step: String(s.step),
          value: String(liveParams[s.key]),
          style: 'width:100%;accent-color:var(--brass)',
          oninput: e => {
            const v = Number(e.target.value);
            liveParams[s.key] = v;
            valSpan.textContent = s.fmt(v);
            if (sendRoomBypassed()) setSendRoomBypass(false);
            const room = buildRoom(liveParams);
            state.project.song.sendRoom = room;
            void setSendRoom(room.params);
          },
          onchange: () => {
            const room = buildRoom(liveParams);
            update(pr => { pr.song.sendRoom = room; });
            void setSendRoom(room.params);
            onDone();
          },
        });
        slidersWrap.append(h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-size:13px' },
          h('div', { class: 'row-gap', style: 'justify-content:space-between' }, h('span', {}, s.label), valSpan),
          input
        ));
      }
      body.append(slidersWrap);
      if (isExtIR) {
        body.append(h('p', { class: 'fine', style: 'margin-top:8px' },
          'IR mesurée/personnalisée active : le pré-délai, le coupe-bas, la largeur et le ducking s’appliquent en direct par-dessus la vraie réponse.'
        ));
      }

      if (myToken === 1) void refreshIRs();
    };

    draw();
  });
}
