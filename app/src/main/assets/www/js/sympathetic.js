// Time intervals are note gates, not voice tails. Multiple sample layers and
// repeated copies of one pitch count as one held key.
export function sympatheticChanges(notes, pedal, from) {
  const points=new Set([from]);
  for(const note of notes.values()){
    if(note.start>from)points.add(note.start);
    if(note.end>from)points.add(note.end);
  }
  for(const p of pedal)if(p.at>from)points.add(p.at);
  const out=[];
  for(const at of [...points].sort((a,b)=>a-b)){
    const held=new Set();
    for(const n of notes.values())if(n.start<=at&&n.end>at)held.add(n.midi);
    const down=pedal.findLast(p=>p.at<=at)?.down??false;
    const gain=down?.042:held.size>=3?.027:0;
    const root=held.size?Math.min(...held):null;
    if(!out.length||out.at(-1).gain!==gain||(gain&&root!==null&&out.at(-1).root!==root))
      out.push({at,gain,root});
  }
  return out;
}
