// Shared by the offline page and Node CLI. An issue is one label, not one reason.
export function needsReview(d) {
  return d.status !== 'matched' || !d.known_room || d.claim_count > 1;
}

// Treat all filenames and identifiers as untrusted spreadsheet text.
// JSON remains the lossless interchange format.
function csvCell(value) {
  if (typeof value === 'number') return String(value);
  const raw = String(value ?? '');
  const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""') + '"';
}

export function reviewCSV(jobs) {
  const dxf=jobs.some(job=>job.report.dxf);
  const rows = [['任务','轮廓文件','标注文件','类别','楼层',dxf?'标注实体行号':'标注记录号','标注ID','声明房号',
    '横坐标mm','纵坐标mm','位置','声明次数','房号存在','候选房号',dxf?'声明轮廓实体行号':'声明轮廓记录号',
    dxf?'候选轮廓实体行号':'候选轮廓记录号','疑似互换对象','备注']];
  const states = {matched:'相符',misplaced:'错位',boundary:'边界',overlap:'重叠',outside:'外部'};
  for (const [i,{rooms,labels,report:r}] of jobs.entries()) {
    const prefix = [i+1,rooms,labels];
    const note = (kind,msg) => rows.push([...prefix,kind,...Array(13).fill(''),msg]);
    if (!r.ok) {
      note('失败',r.error);
      continue;
    }
    note('汇总','标注 '+r.decisions.length+'，待复查 '+r.review_count+'，缺标 '+r.unclaimed.length+'，疑似互换 '+r.possible_swaps.length);
    const key = (sheet,id) => JSON.stringify([sheet,id]);
    const sources = new Map(r.room_sources.map(s=>[key(s.sheet,s.room),s.source_records]));
    const swaps = new Map();
    for (const s of r.possible_swaps) {
      swaps.set(key(s.sheet,s.first_label),s.second_label);
      swaps.set(key(s.sheet,s.second_label),s.first_label);
    }
    for (const d of r.decisions) {
      if (!needsReview(d)) continue;
      const records = id => sources.get(key(d.sheet,id)) ?? [];
      const reasons = [];
      if (d.claim_count > 1) reasons.push('同号重复');
      if (!d.known_room) reasons.push('声明房号不存在');
      rows.push([...prefix,'待复查',d.sheet,d.source_record,d.label_id,d.claimed_room,
        d.x_mm,d.y_mm,states[d.status],d.claim_count,d.known_room?'是':'否',
        JSON.stringify(d.candidates),records(d.claimed_room).join(' '),
        JSON.stringify(d.candidates.map(records)),swaps.get(key(d.sheet,d.label_id)),reasons.join('、')]);
    }
    for (const u of r.unclaimed) {
      rows.push([...prefix,'缺标',u.sheet,'','',u.room,'','','','','是','',
        sources.get(key(u.sheet,u.room)).join(' '),'','','没有标注声明此房号']);
    }
  }
  return '\uFEFF' + rows.map(row=>row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
