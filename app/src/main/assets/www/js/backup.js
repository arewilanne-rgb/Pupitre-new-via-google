// Sauvegarde complète de l'appli dans un seul fichier : morceau en cours, toutes les versions du carnet,
// sons importés (pistes audio) et presets perso. Sert à changer de téléphone ou à passer de l'APK
// installé à la main à la version du Play Store (qui ne peut pas reprendre les données de l'autre).
import { state, importBackup } from './state.js';
import { parseProject } from './daw/projectfile.js';
import { referencedAssets, getAsset, restoreAssets, MAX_FILE } from './daw/assets.js';
import { toBase64 } from './midi.js';
import { zipBlob } from './zip-write.js';
import { openZipBlob } from './zip-blob.js';

const MAX_AUDIO = 64 * 1024 * 1024;
const MAX_ZIP_AUDIO = 256 * 1024 * 1024;
const songIds = p => (p && p.song && Array.isArray(p.song.tracks) ? referencedAssets(p.song) : []);
const checked = p => parseProject(JSON.stringify({ format: 'pupitre-project', version: 1, project: p }));
const safeAssetId = id => typeof id === 'string' && id.length > 0 && id.length <= 128 && !id.includes('/') && !id.includes('\\') && !id.includes('..');

function validateBackupManifest(data, allowV2 = false) {
  if (data && data.format === 'pupitre-project') throw new Error('C’est un projet seul : ouvre-le avec « Ouvrir un projet Pupitre » (menu du morceau)');
  const validVersion = data && (data.version === 1 || (allowV2 && data.version === 2));
  if (!data || data.format !== 'pupitre-backup' || !validVersion) throw new Error('Ce fichier n’est pas une sauvegarde Pupitre');
}

function collectBackupProjects(data, offered) {
  const list = [];
  if (data.project) list.push({ p: data.project, current: true });
  (Array.isArray(data.carnet) ? data.carnet : []).slice(0, 500).forEach(p => list.push({ p }));
  const ok = []; let skipped = 0;
  for (const { p, current } of list) {
    try {
      if (!p || !p.song) throw new Error('vide');
      const v = checked(p);
      if (songIds(v).some(id => !offered.has(id))) throw new Error('son manquant');
      const day = new Date(data.created || Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      if (current) { v.name = (v.name + ' · en cours le ' + day).slice(0, 40); v.uid = 'b' + Number(data.created || 0).toString(36); v.saved = data.created || Date.now(); }
      else { v.uid = typeof p.uid === 'string' ? p.uid.slice(0, 40) : undefined; v.saved = +p.saved || +p.created || Date.now(); }
      ok.push(v);
    } catch (_) { skipped++; }
  }
  return { ok, skipped };
}

function isZipMagic(bytes) {
  return bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export async function backupBytes() {
  const projects = [state.project, ...state.carnet];
  const ids = [...new Set(projects.flatMap(songIds))];
  const assets = []; let total = 0, missing = 0;
  for (const id of ids) {
    const a = await getAsset(id);
    if (!a) { missing++; continue; }
    total += a.bytes.byteLength;
    if (total > MAX_AUDIO) throw new Error('Trop de sons importés pour une seule sauvegarde (64 Mo maximum)');
    assets.push({ id: a.id, name: a.name, mime: a.mime, data: toBase64(new Uint8Array(a.bytes)) });
  }
  const s = state.settings;
  const text = JSON.stringify({ format: 'pupitre-backup', version: 1, created: Date.now(), project: state.project, carnet: state.carnet,
    settings: { userFx: s.userFx || [], instPresets: s.instPresets || {}, fxPresets: s.fxPresets || {} }, assets });
  return { bytes: new TextEncoder().encode(text), count: projects.length, missing };
}

export async function backupZipBlob() {
  const projects = [state.project, ...state.carnet];
  const ids = [...new Set(projects.flatMap(songIds))];
  const assets = [];
  const entries = [];
  let total = 0, missing = 0;
  for (const id of ids) {
    if (!safeAssetId(id)) { missing++; continue; }
    const a = await getAsset(id);
    if (!a) { missing++; continue; }
    const size = a.bytes.byteLength;
    total += size;
    if (total > MAX_ZIP_AUDIO) throw new Error('Trop de sons importés pour une seule sauvegarde ZIP (256 Mo maximum)');
    const path = 'assets/' + a.id;
    assets.push({ id: a.id, name: a.name, mime: a.mime, size, path });
    entries.push({ name: path, data: new Blob([a.bytes]) });
  }
  const s = state.settings;
  const manifest = JSON.stringify({
    format: 'pupitre-backup',
    version: 2,
    container: 'zip',
    created: Date.now(),
    project: state.project,
    carnet: state.carnet,
    settings: { userFx: s.userFx || [], instPresets: s.instPresets || {}, fxPresets: s.fxPresets || {} },
    assets,
  });
  entries.unshift({ name: 'manifest.json', data: new Blob([manifest], { type: 'application/json' }) });
  const blob = await zipBlob(entries);
  return { blob, count: projects.length, missing, bytes: blob.size };
}

export async function restoreBackup(text, context) {
  if (text.length > 160 * 1024 * 1024) throw new Error('Sauvegarde trop volumineuse');
  let data;
  try { data = JSON.parse(text); } catch (_) { throw new Error('Ce fichier n’est pas une sauvegarde Pupitre'); }
  validateBackupManifest(data, false);
  const offered = new Map((Array.isArray(data.assets) ? data.assets : []).filter(a => a && typeof a.id === 'string').map(a => [a.id, a]));
  const { ok, skipped } = collectBackupProjects(data, offered);
  // sons : tout est vérifié avant d'écrire quoi que ce soit
  const need = new Set(ok.flatMap(songIds));
  const records = []; let total = 0;
  for (const id of need) {
    const a = offered.get(id);
    if (typeof a.data !== 'string' || a.data.length > MAX_FILE * 4 / 3 + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(a.data)) throw new Error('Un son de la sauvegarde est illisible');
    const raw = atob(a.data), bytes = Uint8Array.from(raw, c => c.charCodeAt(0)).buffer;
    total += bytes.byteLength; if (total > MAX_AUDIO) throw new Error('Trop de sons dans la sauvegarde');
    records.push({ id, name: String(a.name || 'Son'), mime: String(a.mime || ''), bytes });
  }
  if (records.length) await restoreAssets(records, context);
  const added = importBackup(ok, data.settings || {});
  return { added, found: ok.length, skipped };
}

export async function restoreBackupAuto(input, context) {
  if (typeof input === 'string') return restoreBackup(input, context);
  let header;
  let blob;
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    blob = input;
    header = new Uint8Array(await input.slice(0, 4).arrayBuffer());
  } else if (input instanceof ArrayBuffer) {
    header = new Uint8Array(input, 0, Math.min(4, input.byteLength));
    blob = new Blob([input]);
  } else if (ArrayBuffer.isView(input)) {
    header = new Uint8Array(input.buffer, input.byteOffset, Math.min(4, input.byteLength));
    blob = new Blob([input]);
  } else {
    throw new Error('Format de sauvegarde non reconnu');
  }
  if (!isZipMagic(header)) {
    const text = await blob.text();
    return restoreBackup(text, context);
  }
  const zip = await openZipBlob(blob, { maxBytes: MAX_ZIP_AUDIO + 160 * 1024 * 1024, maxEntries: 4096 });
  if (!zip.entries.has('manifest.json')) throw new Error('Ce fichier ZIP n’est pas une sauvegarde Pupitre (manifest.json manquant)');
  let data;
  try {
    const rawManifest = await zip.read('manifest.json', 160 * 1024 * 1024);
    data = JSON.parse(new TextDecoder().decode(rawManifest));
  } catch (_) {
    throw new Error('Ce fichier n’est pas une sauvegarde Pupitre');
  }
  validateBackupManifest(data, true);
  const offered = new Map();
  for (const a of (Array.isArray(data.assets) ? data.assets : [])) {
    if (!a || !safeAssetId(a.id)) continue;
    const entryPath = 'assets/' + a.id;
    if (a.path !== undefined && a.path !== entryPath) continue;
    if (!zip.entries.has(entryPath)) continue;
    offered.set(a.id, { ...a, path: entryPath });
  }
  const { ok, skipped } = collectBackupProjects(data, offered);
  // sons : tout est lu et vérifié avant d'écrire quoi que ce soit
  const need = new Set(ok.flatMap(songIds));
  const records = [];
  let total = 0;
  for (const id of need) {
    const a = offered.get(id);
    if (!a) throw new Error('Un son de la sauvegarde est manquant');
    const bytes = await zip.read(a.path, MAX_FILE);
    total += bytes.byteLength;
    if (total > MAX_ZIP_AUDIO) throw new Error('Trop de sons dans la sauvegarde ZIP (256 Mo maximum)');
    records.push({ id, name: String(a.name || 'Son'), mime: String(a.mime || ''), bytes });
  }
  if (records.length) await restoreAssets(records, context);
  const added = importBackup(ok, data.settings || {});
  return { added, found: ok.length, skipped };
}
