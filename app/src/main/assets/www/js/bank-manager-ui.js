import {h, sheet, toast, confirmSheet, haptic} from './ui.js';
import {state, updateSettings} from './state.js';
import {installedPacks, removePack, removePacks} from './packs.js';
import {sampleCacheSummary, releaseUnusedSamples, configureSampleCache, sampleLoadingStats} from './samples.js';
import {transport, audioStats} from './audio.js';
import {openBankCheck} from './bank-check.js';
import {openBankConfig, classifyBlock, duplicatesBlock, levelBlock} from './bank-config-ui.js';
import {inst} from './instruments.js';
import {bankConfOf, familyName} from './bank-config.js';
import {updateDecentPack, decentUpdatable, decentOutdated} from './decent-staged.js';
import {installAnyBank} from './bank-import.js';
import {openFolderScan, openStorageScan} from './folder-scan.js';
import {bridge} from './ui.js';
import {triagePacks, collectPackUsage} from './bank-triage.js';
import {previewInstrument} from './sons.js';
import {openStorageCleanupSheet} from './storage-cleanup-ui.js';

// 3.29.28 : mise à jour d'une banque Decent déjà installée avec le lecteur actuel : mêmes instruments (les projets, pistes,
// réglages et préréglages restent valables), boutons de même nom gardés. Sans fichier pour les banques importées depuis
// la 3.29.28 ; pour les plus anciennes, une fois depuis le fichier ou le dossier d'origine.
let updating=false;
const progressToast=name=>{let last=-1;return x=>{const n=Math.floor(x*10);if(n!==last&&n<10){last=n;toast(`Mise à jour · ${name} · ${n*10} %`);}};};
async function runUpdate(p,job){
  if(updating){toast('Une mise à jour est déjà en cours');return null;}
  if(!idle())return null;updating=true;
  try{const r=await job(progressToast(p.nom||p.id));return r;}
  catch(e){return {error:e.message};}
  finally{updating=false;}
}
const afterUpdate=(r,many=false)=>{if(!r)return false;if(r.error){if(!many)toast(r.error);return false;}if(r.updated){if(!many){toast('Banque mise à jour : redémarrage');setTimeout(()=>location.reload(),900);}return true;}if(r.unchanged||r.skipped)toast(r.reason||'Déjà à jour');return false;};
function pickOriginal(p){
  const input=h('input',{type:'file',accept:'.zip,.dslibrary,application/zip',style:{display:'none'}});
  input.addEventListener('change',async()=>{const file=input.files?.[0];input.remove();if(!file)return;afterUpdate(await runUpdate(p,progress=>installAnyBank(file,progress,{replaceId:p.id})));});
  document.body.append(input);input.click();
}
export function updateBankSheet(p){
  // 3.29.28 : d'abord sans fichier (sons déjà copiés, correspondance retrouvée pour les anciennes banques) ; le fichier
  // ou le dossier d'origine n'est demandé que si des sons ne sont pas reconnus avec certitude
  if(decentUpdatable(p)){runUpdate(p,progress=>updateDecentPack(p,progress)).then(r=>{if(r?.error&&!p.decentSource?.files)sourceSheet(p,r.error);else afterUpdate(r);});return;}
  sourceSheet(p);
}
function sourceSheet(p,reason=''){
  sheet('Mettre à jour « '+(p.nom||p.id)+' »',(body,close)=>{
    body.append(h('p',{class:'sheet-text'},(reason?reason+' ':'')+'Pupitre doit relire une fois les fichiers d’origine de cette banque. Les instruments gardent leur identité : projets, pistes et réglages restent valables. Ensuite, les mises à jour se feront sans fichier.'),
      h('button',{class:'btn primary',onclick:()=>{close();if(bridge?.scanStorage)openStorageScan(false,true,true);else openFolderScan(true,true,true);}},bridge?.scanStorage?'Rechercher et mettre à jour':'Choisir son dossier et mettre à jour'),
      h('button',{class:'btn',onclick:()=>{close();pickOriginal(p);}},'Choisir son fichier ZIP d’origine'),
      h('p',{class:'fine'},'Le fichier choisi doit contenir les mêmes presets ; sinon rien n’est remplacé. La banque actuelle reste intacte tant que la nouvelle version n’est pas complète.'));
  });
}
function updateAllBlock(draw){
  const decent=installedPacks().filter(p=>p.externalType==='decent'),old=decent.filter(decentOutdated);
  if(!old.length)return null;
  const ready=old.filter(decentUpdatable),manual=old.length-ready.length;
  return h('section',{class:'pack-card bank-tool-card'},h('b',{},'Mettre à jour les banques Decent'),
    h('p',{class:'fine'},`${old.length} banque(s) lue(s) par une version plus ancienne de Pupitre. La mise à jour applique les derniers progrès (effets, couches, interface de l’auteur…) sans toucher aux projets.`+(manual?` ${manual} demande(nt) une relecture de leur dossier ou fichier d’origine.`:'')),
    h('div',{class:'row-gap wrap'},
      ready.length?h('button',{class:'btn small primary',onclick:async()=>{let n=0;const failed=[];for(const p of ready){const r=await runUpdate(p,progress=>updateDecentPack(p,progress));if(r===null)break;if(r.error)failed.push(p.nom||p.id);else if(afterUpdate(r,true))n++;}
        const done=()=>{if(n){toast(n+' banque(s) mise(s) à jour : redémarrage');setTimeout(()=>location.reload(),900);}else draw();};
        if(failed.length)sheet('Mise à jour des banques',(body,close)=>{body.append(h('p',{class:'sheet-text'},`${n} banque(s) mise(s) à jour. ${failed.length} demande(nt) leur dossier ou fichier d’origine : ${failed.join(', ')}.`),h('button',{class:'btn primary',onclick:()=>{close();done();}},n?'Redémarrer':'Fermer'));});else done();}},`Tout mettre à jour (${ready.length})`):null,
      manual?h('button',{class:'btn small',onclick:()=>{if(bridge?.scanStorage)openStorageScan(false,true,true);else openFolderScan(true,true,true);}},bridge?.scanStorage?'Rechercher et mettre à jour les autres':'Choisir leur dossier et mettre à jour'):null));
}

const mib = n => (n / 1048576).toFixed(n >= 100 * 1048576 ? 0 : 1) + ' Mio';
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const studioTracks = p => {const ids=new Set(p.instruments.map(I=>I.id));return (state.project.song?.tracks || []).filter(t=>ids.has(t.inst)||Object.values(t.artMap || {}).some(id=>ids.has(id)));};
const packPreviewInst = p => (p.instruments || []).map(I => inst(I.id)).find(x => x && !x.missing) || null;
const currentTriage = () => triagePacks(installedPacks(), {
  project: state.project,
  carnet: state.carnet,
  qualityChoices: state.settings.instrumentQuality || {},
});

function idle() {
  const s = audioStats(false), jobs = sampleLoadingStats();
  if (transport.playing || s.voices || s.resources.auxiliaryVoices || jobs.active || jobs.pending || s.cache.preloads.activeGroups || s.cache.loading.active || s.cache.persistentPCM.writeActive) {
    toast('Arrête la lecture et attends la fin des notes et chargements'); return false;
  }
  return true;
}
function free(names, refresh) {
  if (!idle()) return;
  const r = releaseUnusedSamples(names);
  toast(mib(r.releasedBytes) + ' de cache libérés · les sons du morceau restent protégés'); refresh();
}

let batchDeleting = false;
function confirmBatchRemoval(selectedPacks, { title = 'Supprimer les banques choisies', onDone = () => {} } = {}) {
  const packs = (selectedPacks || []).filter(Boolean);
  if (!packs.length) { toast('Sélectionne au moins une banque'); return; }
  if (batchDeleting) { toast('Une suppression est déjà en cours'); return; }
  if (!idle()) return;

  const totalBytes = packs.reduce((sum, p) => sum + (p.bytes || 0), 0);
  const usedList = packs
    .map(p => ({ p, usage: collectPackUsage(p, { project: state.project, carnet: state.carnet }) }))
    .filter(x => x.usage.inUse);

  sheet(title, (body, close) => {
    const busy = h('p', { class: 'fine', role: 'status' });
    const confirmBtn = h('button', {
      class: 'btn danger',
      onclick: async () => {
        if (batchDeleting) return;
        if (!idle()) return;
        batchDeleting = true;
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        try {
          const ids = packs.map(p => p.id);
          const res = await removePacks(ids, (done, total) => {
            busy.textContent = `Suppression ${done} / ${total}…`;
          });
          close();
          if (res.removed.length && !res.failed.length) {
            toast(`${res.removed.length} banque(s) supprimée(s) · ${mib(totalBytes)} libérés : redémarrage`);
            onDone(res);
            setTimeout(() => location.reload(), 750);
          } else if (res.removed.length) {
            toast(`${res.removed.length} supprimée(s), ${res.failed.length} en échec : redémarrage`);
            onDone(res);
            setTimeout(() => location.reload(), 950);
          } else {
            toast(res.failed[0]?.error || 'Suppression impossible');
          }
        } finally {
          batchDeleting = false;
        }
      },
    }, `Supprimer définitivement (${packs.length})`);
    const cancelBtn = h('button', { class: 'btn ghost', onclick: close }, 'Annuler');

    body.append(
      h('p', { class: 'sheet-text' }, `Tu vas supprimer ${packs.length} banque${packs.length > 1 ? 's' : ''} (${mib(totalBytes)} libérés). Tes projets et leurs réglages sont conservés ; il faudra réinstaller une banque pour retrouver ses sons.`),
      usedList.length
        ? h('div', { class: 'bank-warn-box' },
            h('b', {}, `Attention : ${usedList.length} banque${usedList.length > 1 ? 's sont utilisées' : ' est utilisée'} dans tes projets`),
            h('p', { class: 'fine' }, usedList.map(({ p, usage }) => {
              const parts = [];
              if (usage.currentTracks > 0) parts.push(`${usage.currentTracks} piste(s) du studio`);
              else if (usage.inCurrent) parts.push('projet ouvert');
              if (usage.carnetProjects.length) parts.push(`carnet : ${usage.carnetProjects.slice(0, 2).join(', ')}`);
              return `« ${p.nom || p.id} » (${parts.join(' · ')})`;
            }).join(' · ')))
        : null,
      h('ul', { class: 'bank-confirm-list fine' },
        ...packs.slice(0, 20).map(p => h('li', {}, `${p.nom || p.id} · ${p.instruments.length} inst. · ${mib(p.bytes || 0)}`)),
        packs.length > 20 ? h('li', {}, `… et ${packs.length - 20} autre(s)`) : null),
      busy,
      h('div', { class: 'row-end' }, cancelBtn, confirmBtn));
  });
}

// Feuille dédiée au tri intelligent des banques importées (à valider par l'utilisateur)
export function openBankTriageSheet(onDone = () => {}) {
  const result = currentTriage();
  if (!result.items.length) {
    toast('Aucune banque importée à trier');
    return;
  }
  const selectedIds = new Set(result.items.filter(x => x.preselected).map(x => x.id));

  sheet('Tri des banques inutiles', (body, close) => {
    const content = h('div', { class: 'triage-sheet' });
    const draw = () => {
      const keepScroll = body.scrollTop;
      content.replaceChildren();
      const checkedItems = result.items.filter(x => selectedIds.has(x.id));
      const selectedBytes = checkedItems.reduce((s, x) => s + x.bytes, 0);

      // En-tête de synthèse
      content.append(
        h('section', { class: 'pack-card bank-tool-card triage-summary' },
          h('div', { class: 'triage-summary-text' },
            h('b', {}, `${result.summary.total} banque${result.summary.total > 1 ? 's' : ''} analysée${result.summary.total > 1 ? 's' : ''}`),
            h('p', { class: 'fine' }, 'Pupitre repère les doublons, les banques cassées ou très pauvres (peu de notes enregistrées, fort étirement, basse fréquence, prises courtes sans boucle). Rien n’est supprimé sans ta validation.'),
            h('div', { class: 'triage-kpis' },
              h('span', { class: 'triage-kpi bad' }, `${result.summary.recommendedCount} conseillée${result.summary.recommendedCount > 1 ? 's' : ''}`),
              h('span', { class: 'triage-kpi warn' }, `${result.summary.reviewCount} à vérifier`),
              h('span', { class: 'triage-kpi good' }, `${result.summary.keepCount} à conserver`),
              result.summary.reclaimableBytes > 0 ? h('span', { class: 'triage-kpi' }, `${mib(result.summary.reclaimableBytes)} récupérables`) : null),
            h('div', { class: 'row-gap wrap' },
              result.recommended.length ? h('button', {
                class: 'btn small',
                onclick: () => {
                  haptic('select');
                  selectedIds.clear();
                  for (const x of result.recommended) selectedIds.add(x.id);
                  draw();
                },
              }, `Cocher les conseillées (${result.recommended.length})`) : null,
              checkedItems.length ? h('button', {
                class: 'btn small ghost',
                onclick: () => { haptic('tap'); selectedIds.clear(); draw(); },
              }, 'Tout décocher') : null))));

      const renderCard = item => {
        const checked = selectedIds.has(item.id);
        const toggle = () => {
          haptic('select');
          if (selectedIds.has(item.id)) selectedIds.delete(item.id);
          else selectedIds.add(item.id);
          draw();
        };
        const previewI = packPreviewInst(item.pack);
        const tierCls = item.tier === 'recommended' ? 'bad' : item.tier === 'review' ? 'warn' : 'good';
        const cb = h('input', {
          type: 'checkbox',
          class: 'bank-check-input',
          checked,
          'aria-label': `Sélectionner ${item.name} pour suppression`,
        });
        cb.addEventListener('change', e => { e.stopPropagation(); toggle(); });

        return h('section', { class: `pack-card triage-card triage-${item.tier}${checked ? ' selected' : ''}` },
          h('div', { class: 'triage-card-main', onclick: e => { if (e.target.closest('button,input')) return; toggle(); } },
            h('div', { class: 'triage-card-head' },
              cb,
              h('div', { class: 'triage-card-title' },
                h('b', {}, item.name),
                h('div', { class: 'triage-badges' },
                  h('span', { class: `triage-badge ${tierCls}` }, `${item.badge} · ${item.score}/100`),
                  h('span', { class: 'triage-meta' }, `${item.stats.instruments} inst. · ${mib(item.bytes)}`),
                  item.usage.inUse ? h('span', { class: 'triage-badge used' }, 'Utilisée') : null))),
            h('ul', { class: 'triage-reasons fine' }, ...item.reasons.map(r => h('li', {}, r))),
            h('div', { class: 'row-gap wrap' },
              previewI ? h('button', {
                class: 'btn small',
                onclick: e => { e.stopPropagation(); haptic('tap'); previewInstrument(previewI); },
              }, 'Écouter') : null,
              h('button', {
                class: 'btn small ghost',
                onclick: e => { e.stopPropagation(); bankDetails(item.pack); },
              }, 'Détails'))));
      };

      // 1. À supprimer conseillé
      content.append(h('p', { class: 'sheet-label' }, `À supprimer conseillé (${result.recommended.length})`));
      if (result.recommended.length) {
        for (const item of result.recommended) content.append(renderCard(item));
      } else {
        content.append(h('p', { class: 'fine' }, 'Aucune banque clairement inutile ou cassée détectée automatiquement.'));
      }

      // 2. À vérifier
      if (result.review.length) {
        content.append(
          h('p', { class: 'sheet-label' }, `À vérifier par toi (${result.review.length})`),
          h('p', { class: 'fine' }, 'Qualité moyenne ou banque utilisée dans un morceau : non cochées d’office, écoute-les avant de décider.'));
        for (const item of result.review) content.append(renderCard(item));
      }

      // 3. À conserver (repliable si d'autres sections ont du contenu)
      if (result.keep.length) {
        const keepDetails = h('details', { class: 'triage-keep-group', open: result.recommended.length === 0 && result.review.length === 0 },
          h('summary', { class: 'sheet-label' }, `À conserver · bonne qualité (${result.keep.length})`),
          h('p', { class: 'fine' }, 'Banques riches ou validées par toi. Tu peux quand même en cocher si tu veux faire de la place.'),
          ...result.keep.map(renderCard));
        content.append(keepDetails);
      }

      // Barre de validation explicite
      content.append(
        h('div', { class: 'bank-batch-bar triage-footer' },
          h('div', { class: 'bank-batch-info' },
            h('b', {}, checkedItems.length ? `${checkedItems.length} banque${checkedItems.length > 1 ? 's' : ''} validée${checkedItems.length > 1 ? 's' : ''} pour suppression` : 'Aucune banque sélectionnée'),
            h('span', { class: 'fine' }, checkedItems.length ? `${mib(selectedBytes)} seront libérés sur l’appareil` : 'Coche les banques que tu veux supprimer puis valide.')),
          h('div', { class: 'row-gap wrap' },
            h('button', { class: 'btn small ghost', onclick: close }, 'Fermer'),
            h('button', {
              class: 'btn small danger',
              disabled: !checkedItems.length,
              onclick: () => confirmBatchRemoval(checkedItems.map(x => x.pack), {
                title: 'Valider le tri et supprimer',
                onDone: res => { close(); onDone(res); },
              }),
            }, checkedItems.length ? `Valider et supprimer (${checkedItems.length})` : 'Valider et supprimer'))));

      body.scrollTop = keepScroll;
    };

    body.append(content);
    draw();
  });
}

// Feuille directe de suppression par sélection (pratique depuis « Mes banques » dans le choix des sons)
export function openBankBatchDeleteSheet(onDone = () => {}) {
  const packs = installedPacks();
  if (!packs.length) {
    toast('Aucune banque importée à supprimer');
    return;
  }
  const selectedIds = new Set();
  const usageMap = new Map(packs.map(p => [p.id, collectPackUsage(p, { project: state.project, carnet: state.carnet })]));
  const search = h('input', { class: 'field', type: 'search', placeholder: 'Filtrer une banque ou un instrument…', 'aria-label': 'Filtrer les banques à supprimer' });

  sheet('Supprimer par sélection', (body, close) => {
    const wrap = h('div', { class: 'triage-sheet' });
    const draw = () => {
      wrap.replaceChildren();
      const q = norm(search.value);
      const visible = packs.filter(p => !q || norm([p.nom, p.id, ...p.instruments.map(I => I.nom)].join(' ')).includes(q));
      const picked = packs.filter(p => selectedIds.has(p.id));
      const pickedBytes = picked.reduce((s, p) => s + (p.bytes || 0), 0);

      wrap.append(
        h('div', { class: 'bank-batch-bar' },
          h('div', { class: 'bank-batch-info' },
            h('b', {}, picked.length ? `${picked.length} banque${picked.length > 1 ? 's' : ''} sélectionnée${picked.length > 1 ? 's' : ''}` : 'Coche les banques à retirer'),
            h('span', { class: 'fine' }, picked.length ? `${mib(pickedBytes)} libérés` : `${packs.length} banque(s) installée(s)`)),
          h('div', { class: 'row-gap wrap' },
            h('button', {
              class: 'btn small ghost',
              onclick: () => {
                haptic('select');
                const allIn = visible.length > 0 && visible.every(p => selectedIds.has(p.id));
                for (const p of visible) allIn ? selectedIds.delete(p.id) : selectedIds.add(p.id);
                draw();
              },
            }, visible.length > 0 && visible.every(p => selectedIds.has(p.id)) ? 'Tout désélectionner' : `Tout sélectionner (${visible.length})`),
            h('button', {
              class: 'btn small danger',
              disabled: !picked.length,
              onclick: () => confirmBatchRemoval(picked, {
                title: 'Supprimer la sélection',
                onDone: res => { close(); onDone(res); },
              }),
            }, picked.length ? `Supprimer (${picked.length})` : 'Supprimer'))));

      for (const p of visible) {
        const checked = selectedIds.has(p.id);
        const usage = usageMap.get(p.id);
        const previewI = packPreviewInst(p);
        const toggle = () => {
          haptic('select');
          if (selectedIds.has(p.id)) selectedIds.delete(p.id);
          else selectedIds.add(p.id);
          draw();
        };
        const cb = h('input', { type: 'checkbox', class: 'bank-check-input', checked, 'aria-label': `Sélectionner ${p.nom || p.id}` });
        cb.addEventListener('change', e => { e.stopPropagation(); toggle(); });
        wrap.append(
          h('section', { class: `pack-card bank-manage-card selectable${checked ? ' selected' : ''}`, onclick: e => { if (e.target.closest('button,input')) return; toggle(); } },
            h('div', { class: 'bank-select-row' },
              cb,
              h('div', { class: 'bank-select-body' },
                h('b', {}, p.nom || p.id),
                h('p', { class: 'fine' }, `${p.instruments.length} instrument(s) · ${mib(p.bytes || 0)}${usage?.inUse ? ' · Utilisée dans tes projets' : ''}`),
                h('p', { class: 'fine' }, p.instruments.slice(0, 3).map(I => I.nom).join(' · ') + (p.instruments.length > 3 ? '…' : ''))),
              previewI ? h('button', { class: 'btn small ghost', onclick: e => { e.stopPropagation(); haptic('tap'); previewInstrument(previewI); } }, 'Écouter') : null)));
      }
      if (!visible.length) wrap.append(h('p', { class: 'fine' }, 'Aucune banque ne correspond à ce filtre.'));
    };

    let typing = 0;
    search.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(draw, 60); });
    body.append(search, wrap);
    draw();
  });
}

export function bankDetails(meta) {
  sheet(meta.nom || meta.id, body => {
    const memory = h('p',{class:'fine'}), refresh = () => {const c=sampleCacheSummary(Object.keys(meta.manifest));memory.textContent='Cache audio : '+mib(c.bytes)+' · '+mib(c.protectedBytes)+' protégés pour le morceau ou l’export.';};
    refresh();
    body.append(h('p',{class:'sheet-text'},meta.description || 'Banque installée sur cet appareil.'),
      h('p',{class:'fine'},`${meta.instruments.length} instruments · ${mib(meta.bytes || 0)} stockés${meta.logicalBytes>meta.bytes ? ' · '+mib(meta.logicalBytes-meta.bytes)+' économisés par les échantillons partagés' : ''}`), memory,
      h('button',{class:'btn small ghost',onclick:()=>free(Object.keys(meta.manifest),refresh)},'Libérer ses sons inutilisés'));
    const search = h('input',{class:'field',type:'search',placeholder:'Chercher dans cette banque', 'aria-label':'Chercher dans cette banque'}), list = h('div'), more = h('button',{class:'btn small ghost'},'Afficher la suite');
    let limit=40;
    const draw = () => {
      list.replaceChildren(); const q=norm(search.value), found=meta.instruments.filter(I=>norm(I.nom).includes(q));
      list.append(h('p',{class:'fine',role:'status'},found.length+' instrument(s)'));
      for(const I of found.slice(0,limit)) {
        const e=meta.manifest[I.sample], regions=e?.regions || [], arts=new Set(regions.map(r=>r.art || 'sus'));
        list.append(h('section',{class:'pack-card bank-manage-card'},h('b',{},I.nom),
          h('p',{class:'fine'},I.stack ? 'Superposition de '+I.stack.length+' instruments' : `${regions.length || e?.keys?.length || 0} zones · ${arts.size || 1} articulation(s) · ${I.controls?.length || 0} boutons`),
          h('p',{class:'fine'},'Tessiture MIDI '+(I.range || I.comfort || []).join('–')),
          h('p',{class:'fine'},'Famille : '+familyName(inst(I.id)?.fam)+(bankConfOf(inst(I.id)).db?' · volume '+(bankConfOf(inst(I.id)).db>0?'+':'')+String(bankConfOf(inst(I.id)).db).replace('.',',')+' dB':'')+(bankConfOf(inst(I.id)).rev?' · réverbération : '+(bankConfOf(inst(I.id)).rev==='room'?'salle partagée':'coupée'):'')),
          h('div',{class:'row-gap wrap'},I.stack?null:h('button',{class:'btn small primary',onclick:()=>openBankConfig(I.id,draw)},'Régler'),
          h('button',{class:'btn small',onclick:()=>openBankCheck(meta,I.id)},'Tester cet instrument'))));
      }
      more.hidden=found.length<=limit;
    };
    let typing=0;search.addEventListener('input',()=>{limit=40;clearTimeout(typing);typing=setTimeout(draw,60);}); /* 3.29.40 : redessin une fois la frappe posée */more.addEventListener('click',()=>{limit+=40;draw();});
    body.append(search,list,more);draw();
  });
}

export function bankManagerSection() {
  const box=h('section'), memory=h('p',{class:'fine',role:'status'}), list=h('div'), extras=h('div'), toolsBar=h('div'), batchBar=h('div'), count=h('p',{class:'fine',role:'status'});
  const search=h('input',{class:'field',type:'search',placeholder:'Banque ou instrument…','aria-label':'Chercher une banque installée'});
  const sort=h('select',{class:'field','aria-label':'Trier les banques'},
    h('option',{value:'recent'},'Ajout récent'),h('option',{value:'az'},'Nom A → Z'),h('option',{value:'size'},'Taille sur l’appareil'),h('option',{value:'used'},'Utilisées dans le studio'));
  sort.value=state.settings.bankSort || 'recent';
  const budget=h('select',{class:'field','aria-label':'Budget du cache audio'},
    h('option',{value:'192'},'192 Mio — mémoire réduite'),h('option',{value:'384'},'384 Mio — conseillé'),h('option',{value:'512'},'512 Mio — conserver plus de sons'));
  budget.value=String(state.settings.sampleCacheMiB || 384);
  budget.addEventListener('change',()=>{
    if(!idle()){budget.value=String(state.settings.sampleCacheMiB || 384);return;}
    const value=Number(budget.value);configureSampleCache(value);updateSettings(s=>{s.sampleCacheMiB=value;});draw();
  });
  let selectMode = false;
  const selectedIds = new Set();
  const searchIndex=new WeakMap();
  const draw=()=>{
    const packs=installedPacks(), c=sampleCacheSummary(), q=norm(search.value);
    const validIds = new Set(packs.map(p => p.id));
    for (const id of [...selectedIds]) if (!validIds.has(id)) selectedIds.delete(id);
    if (!packs.length) selectMode = false;

    memory.textContent=`Cache des échantillons : ${mib(c.bytes)} / ${mib(c.budgetBytes)} · ${c.samples} sons · ${mib(c.protectedBytes)} protégés.`;
    for(const p of packs)if(!searchIndex.has(p))searchIndex.set(p,norm([p.nom,p.id,...p.instruments.map(I=>I.nom)].join(' ')));
    const usage=new Map(packs.map(p=>[p,studioTracks(p)]));
    const found=packs.filter(p=>searchIndex.get(p).includes(q));
    found.sort((a,b)=>sort.value==='az' ? (a.nom || a.id).localeCompare(b.nom || b.id,'fr') : sort.value==='size' ? (b.bytes || 0)-(a.bytes || 0) : sort.value==='used' ? usage.get(b).length-usage.get(a).length || (b.installedAt || 0)-(a.installedAt || 0) : (b.installedAt || 0)-(a.installedAt || 0));
    count.textContent=`${found.length} / ${packs.length} banque(s) · ${mib(packs.reduce((n,p)=>n+(p.bytes || 0),0))} stockés`;

    // Barre d'outils : suppression par sélection + tri intelligent + nettoyage du stockage
    toolsBar.replaceChildren();
    const recN = packs.length ? currentTriage().summary.recommendedCount : 0;
    toolsBar.append(
      h('div', { class: 'row-gap wrap bank-cleanup-actions' },
        packs.length ? h('button', {
          class: 'btn small' + (selectMode ? ' primary' : ''),
          'aria-pressed': String(selectMode),
          onclick: () => {
            haptic('select');
            selectMode = !selectMode;
            if (!selectMode) selectedIds.clear();
            draw();
          },
        }, selectMode ? 'Quitter la sélection' : 'Supprimer par sélection') : null,
        packs.length ? h('button', {
          class: 'btn small' + (recN ? ' warn' : ''),
          onclick: () => { haptic('tap'); openBankTriageSheet(() => draw()); },
        }, recN ? `Tri des banques inutiles (${recN})` : 'Tri des banques inutiles') : null,
        h('button', {
          class: 'btn small',
          onclick: () => { haptic('tap'); openStorageCleanupSheet({ onDone: () => draw() }); },
        }, 'Nettoyage du stockage')));

    // Barre d'actions groupées quand le mode sélection est actif
    batchBar.replaceChildren();
    if (selectMode && packs.length) {
      const picked = packs.filter(p => selectedIds.has(p.id));
      const pickedBytes = picked.reduce((s, p) => s + (p.bytes || 0), 0);
      const allFilteredSelected = found.length > 0 && found.every(p => selectedIds.has(p.id));
      batchBar.append(
        h('div', { class: 'bank-batch-bar' },
          h('div', { class: 'bank-batch-info' },
            h('b', {}, picked.length ? `${picked.length} banque${picked.length > 1 ? 's' : ''} sélectionnée${picked.length > 1 ? 's' : ''}` : 'Mode sélection actif'),
            h('span', { class: 'fine' }, picked.length ? `${mib(pickedBytes)} à libérer` : 'Touche les banques à retirer puis clique sur Supprimer.')),
          h('div', { class: 'row-gap wrap' },
            h('button', {
              class: 'btn small ghost',
              onclick: () => {
                haptic('select');
                for (const p of found) allFilteredSelected ? selectedIds.delete(p.id) : selectedIds.add(p.id);
                draw();
              },
            }, allFilteredSelected ? 'Tout désélectionner' : `Tout sélectionner (${found.length})`),
            picked.length ? h('button', {
              class: 'btn small ghost',
              onclick: () => { haptic('tap'); selectedIds.clear(); draw(); },
            }, 'Aucun') : null,
            h('button', {
              class: 'btn small danger',
              disabled: !picked.length,
              onclick: () => confirmBatchRemoval(picked, {
                title: 'Supprimer la sélection',
                onDone: () => { selectedIds.clear(); selectMode = false; draw(); },
              }),
            }, picked.length ? `Supprimer la sélection (${picked.length})` : 'Supprimer la sélection'))));
    }

    list.replaceChildren();
    extras.replaceChildren(classifyBlock(draw));{const u=updateAllBlock(draw);if(u)extras.prepend(u);}{const d=duplicatesBlock();if(d)extras.append(d);}
    if(!packs.length)list.append(h('p',{class:'fine'},'Aucune banque supplémentaire installée.'));
    for(const p of found){
      const used=usage.get(p), names=p.instruments.slice(0,3).map(I=>I.nom).join(' · ');
      const checked = selectMode && selectedIds.has(p.id);
      const togglePick = () => {
        haptic('select');
        if (selectedIds.has(p.id)) selectedIds.delete(p.id);
        else selectedIds.add(p.id);
        draw();
      };
      const cb = selectMode ? h('input', {
        type: 'checkbox',
        class: 'bank-check-input',
        checked,
        'aria-label': `Sélectionner ${p.nom || p.id}`,
      }) : null;
      if (cb) cb.addEventListener('change', e => { e.stopPropagation(); togglePick(); });

      const cardContent = h('div', { class: 'bank-card-content' },
        h('div', { class: 'bank-card-head' },
          cb,
          h('b', {}, p.nom || p.id)),
        h('p',{class:'fine'},`${p.instruments.length} instruments · ${mib(p.bytes || 0)} · ${used.length} piste(s) du studio${p.version ? ' · version '+p.version : ''}`),
        h('p',{class:'fine'},names+(p.instruments.length>3 ? '…' : '')),
        selectMode ? null : h('div',{class:'row-gap wrap'},
          h('button',{class:'btn small',onclick:()=>bankDetails(p)},'Instruments et détails'),
          h('button',{class:'btn small',onclick:()=>openBankCheck(p)},'Tester'),
          p.externalType==='decent'?h('button',{class:'btn small'+(decentOutdated(p)?' primary':''),onclick:()=>updateBankSheet(p)},decentOutdated(p)?'Mettre à jour':'Relire la banque'):null,
          h('button',{class:'btn small ghost danger',onclick:()=>{
            if(!idle())return;
            confirmSheet('Retirer la banque',`Retirer « ${p.nom || p.id} » ? ${used.length} piste(s) du studio y font référence. Les projets et leurs réglages sont conservés ; il faudra réinstaller la banque pour retrouver ses sons.`, 'Retirer',async()=>{
              if(!idle())return;
              try{await removePack(p.id);toast('Banque retirée : redémarrage');setTimeout(()=>location.reload(),700);}catch(e){toast(e.message);}
            });
          }},'Retirer')));

      list.append(h('section',{
        class:'pack-card bank-manage-card' + (selectMode ? ' selectable' : '') + (checked ? ' selected' : ''),
        onclick: selectMode ? e => { if (e.target.closest('button,input')) return; togglePick(); } : null,
      }, cardContent));
    }
  };
  let typing=0;search.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(draw,60);}); /* 3.29.40 : résumé du cache et liste recalculés une fois la frappe posée (avant : à chaque lettre) */sort.addEventListener('change',()=>{updateSettings(s=>{s.bankSort=sort.value;});draw();});
  const packs0=installedPacks().length;
  box.append(h('p',{class:'sheet-label'},'Mémoire des échantillons'), memory,
    h('label',{},'Conserver en cache',budget),h('p',{class:'fine'},'Ce budget concerne les échantillons décodés, pas toute la mémoire de l’application. Les sons du morceau peuvent le dépasser pour préserver la lecture. Une limite plus basse demande davantage de rechargements ; la résolution audio reste identique.'),
    h('div',{class:'row-gap wrap'},h('button',{class:'btn small ghost',onclick:()=>free(null,draw)},'Libérer les sons inutilisés'),h('button',{class:'btn small ghost',onclick:draw},'Actualiser la mémoire')),
    h('p',{class:'sheet-label'},'Banques installées'),toolsBar,batchBar,extras,packs0?levelBlock(draw):null,search,sort,count,list);
  draw();return box;
}



