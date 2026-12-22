export function groupResults(rows, codes=[], names={}) {
  const blind=codes.length>0, groups=new Map();
  for (const code of codes) groups.set(code,{label:names[code] ? code+' · '+names[code] : code,rows:[]});
  for (const row of rows) {
    const key=blind?row.sampleCode:(row.sampleName||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
    if(!groups.has(key))groups.set(key,{label:blind?key:row.sampleName,rows:[]});
    groups.get(key).rows.push(row);
  }
  return groups;
}
export function ratingStats(rows, section, attr) {
  const intensity=section==='descriptive';
  const values=rows.map(r=>r[section]?.[(intensity?'int':'aff')+attr])
    .filter(v=>Number.isFinite(v)&&(intensity?v>=0&&v<=15:Number.isInteger(v)&&v>=1&&v<=9));
  return {n:values.length, mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null};
}
export function recordCounts(rows) {
  return {records:rows.length,participants:new Set(rows.map(r=>r.ownerUid)).size};
}
