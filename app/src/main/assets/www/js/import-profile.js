// Infer a presentation role from the name, recorded roots and measured spectrum.
// The result does not replace the reader's authored zone parameters.
export function classifyImportedBank(label, regions, measurements = []) {
  const text = String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const roots = [...new Set(regions.filter(r => !r.trigger || r.trigger === 'attack').map(r => r.root))]
    .filter(Number.isFinite).sort((a, b) => a - b);
  const mid = roots[Math.floor(roots.length / 2)] ?? 60;
  const brightness = measurements.map(m => m.spectralHz).filter(Number.isFinite).sort((a, b) => a - b);
  const hz = brightness[Math.floor(brightness.length / 2)];
  if (/\b(drum|drums|kit|kick|snare|taiko|percussion|cymbal)\b/.test(text)) return 'percussion';
  if (/\b(organ|orgue)\b/.test(text)) return 'organ';
  if (/\b(piano|kawai|rhodes|keyboard|clavier|harpsichord)\b/.test(text)) return 'keys';
  if (/\b(choir|choeur|voices|vocals)\b/.test(text)) return 'choir';
  if (/\b(strings?|cordes|violin|violon|cello|violoncelle|bowed|viola|pads?|nappe)\b/.test(text)) return 'sustain';
  if (/\b(flute|clarinet|oboe|horn|cor|trumpet|brass|trombone|bassoon|saxophone|lead|wind)\b/.test(text)) return 'wind';
  if (/\b(harp|harpe|guitar|guitare|pluck|pizzicato)\b/.test(text)) return 'plucked';
  if (/\b(bass|basse|sub)\b/.test(text) || (mid < 48 && hz < 500)) return 'bass';
  if (roots.length >= 15 && roots.at(-1) - roots[0] >= 50) return 'keys';
  return 'unknown';
}

const profiles = {
  percussion: ['percu', 'Rythmique'], organ: ['claviers', 'Harmonie'],
  keys: ['claviers', 'Harmonie'], choir: ['voix', 'Arrière-plan'],
  sustain: ['cordes', 'Arrière-plan'], wind: ['bois', 'Mélodie'],
  plucked: ['pincees', 'Harmonie'], bass: ['pincees', 'Basse'],
  unknown: ['rares', 'Sound Design'],
};
export function importPresentation(role) {
  const [fam, cinematic] = profiles[role] || profiles.unknown;
  return { fam, cinematic };
}

const velocityLayers = new WeakMap();
export function mappedVelocityLayers(meta, region) {
  if (!meta?.regions) return 1;
  let groups = velocityLayers.get(meta);
  if (!groups) {
    groups = new Map();
    for (const r of meta.regions) {
      if (r.trigger && r.trigger !== 'attack') continue;
      const key = r.art + ':' + r.root + ':' + (r.micBus ?? '');
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add((r.lovel ?? 0) + ':' + (r.hivel ?? 127));
    }
    velocityLayers.set(meta, groups);
  }
  return groups.get(region.art + ':' + region.root + ':' + (region.micBus ?? ''))?.size || 1;
}

const trimPolicies=new WeakMap();
export function bankAllowsAutoTrim(meta, name) {
  if(!meta || typeof meta!=='object')return false;
  if(!trimPolicies.has(meta)){
    const role=meta.importRole||classifyImportedBank(meta.source||name,[]);
    const multiMic=meta.regions?.some(region=>region.micBus>=0);
    trimPolicies.set(meta,!multiMic&&['percussion','plucked','keys','bass'].includes(role));
  }
  return trimPolicies.get(meta);
}

export const importedEnvelopeFields = ['attack','decay','sustain','release'];
export function authoredEnvelopeMask(attributes, keys) {
  return keys.reduce((mask, aliases, i) => mask | (aliases.some(key => attributes[key] !== undefined) ? 1 << i : 0),0);
}
const VOICING = {
  bass:       {attack:.006,decay:.15,sustain:.95,release:.10,minHz:3300},
  keys:       {attack:.002,decay:.12,sustain:1,release:.14,minHz:4900},
  organ:      {attack:.012,decay:.12,sustain:1,release:.12,minHz:6300},
  plucked:    {attack:.002,decay:.18,sustain:1,release:.16,minHz:4400},
  sustain:    {attack:.035,decay:.26,sustain:.96,release:.28,minHz:5200},
  choir:      {attack:.045,decay:.29,sustain:.96,release:.30,minHz:5700},
  wind:       {attack:.02,decay:.20,sustain:.96,release:.19,minHz:5100},
  percussion: {attack:.001,decay:.08,sustain:1,release:.055,minHz:18000},
};
const voicingCache=new WeakMap();
export function importedVoicing(meta) {
  if(!meta?.pack||!meta.mapped||meta.recordedLegato)return null;
  if(!voicingCache.has(meta)){
    const role=meta.importRole ?? classifyImportedBank(meta.source,meta.regions||[]);
    voicingCache.set(meta,VOICING[role]||null);
  }
  return voicingCache.get(meta);
}
export function importedEnvelope(envelope, region, voicing) {
  if(!voicing||region.authorAdsr===undefined||region.ampEnvelope===false||region.art==='__ir'||
     region.trigger&&region.trigger!=='attack'||region.ctl?.some(c=>/^ENV_/.test(c.p)))return envelope;
  const result={...envelope};
  for(const [i,key] of importedEnvelopeFields.entries())if(!(region.authorAdsr&(1<<i))) result[key]=voicing[key];
  return result;
}
