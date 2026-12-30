import { needsReview } from './report.js';

// Only fixed markup, escaped user text and coordinates computed from MoonBit
// integer pairs are emitted. No embedded script, fonts or remote resources.
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const issueNames={misplaced:'错位',boundary:'边界',overlap:'重叠',outside:'外部'};
const issueColor={misplaced:'#b74122',boundary:'#915d08',overlap:'#915d08',outside:'#724491',matched:'#126960'};
const clipName=s=>Array.from(s).length<=14?s:Array.from(s).slice(0,12).join('')+'…';

export const paperCSS=`
@page{size:A4 portrait;margin:13mm 14mm}
.lc-paper{font:10pt/1.55 "Microsoft YaHei",system-ui,sans-serif;color:#183440;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.lc-paper *{box-sizing:border-box}
.lc-paper article+article{break-before:page}
.lc-paper .mast{display:flex;align-items:baseline;justify-content:space-between;padding-bottom:2.4mm;border-bottom:2px solid #08766c;color:#08766c;font-size:9pt}
.lc-paper .mast strong{font-size:14pt;letter-spacing:-.35pt}
.lc-paper .heading{font-size:19pt;margin:4mm 0 1mm;font-weight:700;line-height:1.25}
.lc-paper .source,.lc-paper .hint{color:#4b646d;font-size:9pt;margin:1mm 0 3mm}
.lc-paper .totals{display:grid;grid-template-columns:repeat(4,1fr);background:#f0f6f5;padding:3mm 1mm;border:1px solid #cfdfdf;margin:4mm 0;break-inside:avoid}
.lc-paper .total{padding:0 3mm;border-left:1px solid #c3d7d6;display:flex;flex-direction:column;color:#49646b;font-size:9pt}
.lc-paper .total:first-child{border:none}
.lc-paper .total b{color:#104d4b;font-size:18pt;line-height:1.25}
.lc-paper .total b.warn,.lc-paper .warn{color:#ad3e21}
.lc-paper .subhead{font-weight:700;font-size:12pt;margin:4mm 0 2mm;break-after:avoid}
.lc-paper .pair{display:flex;gap:3mm;break-inside:avoid;margin-bottom:2mm}
.lc-paper figure{margin:0;flex:1 1 0;border:1px solid #c8d9d8;padding:2mm 3mm;min-width:0}
.lc-paper figcaption{font-size:10pt;font-weight:bold;display:flex;justify-content:space-between;gap:3mm}
.lc-paper figcaption span{font-size:8.5pt;color:#4c656e;font-weight:400}
.lc-paper svg{width:100%;height:48mm;background:white;margin:1mm 0 0;border-radius:0;display:block}
.lc-paper .key{font-size:8.5pt;color:#415d63;display:flex;flex-wrap:wrap;gap:1mm 5mm;margin:2mm 0}
.lc-paper .key b{margin-right:1mm}
.lc-paper table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:left;font-size:9pt}
.lc-paper tr{break-inside:avoid}
.lc-paper thead{display:table-header-group}
.lc-paper td,.lc-paper th{border-bottom:1px solid #d5e2e1;padding:1.8mm;vertical-align:top}
.lc-paper th{background:#e7f1ef;color:#214f51;font-size:8.5pt}
.lc-paper .sourcerow{color:#516970;font-size:8pt;display:block}
.lc-paper .pass{padding:3mm 0;color:#096659;font-weight:bold}
.lc-paper .end{margin:4mm 0 0;border-top:1px solid #bfd2d1;padding-top:2mm;font-size:8.5pt;color:#4b646d;break-inside:avoid}
@media screen{.lc-paper{max-width:196mm;padding:0 5mm;margin:6mm auto}.lc-paper article+article{margin-top:16mm}}
`;

function floorMap(name,{rooms,points,missing}) {
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  function bound([x,y]) {x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  rooms.forEach(r=>r.vertices.forEach(bound));
  points.forEach(p=>bound([p.x_mm,p.y_mm]));
  const s=Math.min(320/Math.max(1,x1-x0),176/Math.max(1,y1-y0));
  const fix=n=>Number(n.toFixed(2));
  const pos=([x,y])=>[fix(180+(x-(x0+x1)/2)*s),fix(106-(y-(y0+y1)/2)*s)];
  const shapes=[],names=[],marks=[];
  for (const r of rooms) {
    const coords=r.vertices.map(pos), absent=missing.has(r.id);
    shapes.push(`<polygon points="${coords.join(' ')}" stroke="${absent?'#a34721':'#476b6f'}" stroke-width="1.4" fill="${absent?'#fff1df':'#edf6f4'}" ${absent?'stroke-dasharray="5 3"':''}/>`);
    let l=Infinity,t=Infinity,right=-Infinity,b=-Infinity;
    for (const [x,y] of coords) {l=Math.min(l,x);t=Math.min(t,y);right=Math.max(right,x);b=Math.max(b,y);}
    if (right-l>Math.max(45,clipName(r.id).length*13) && b-t>36)
      names.push(`<text x="${fix((l+right)/2)}" y="${fix(t+17)}" font-size="13" fill="#254e54" text-anchor="middle">${esc(clipName(r.id))}</text>`);
  }
  const dense=points.length>45;
  for (const d of points) {
    const [x,y]=pos([d.x_mm,d.y_mm]);
    const fill=needsReview(d) && d.status==='matched'?'#ad3e21':issueColor[d.status];
    const rad=dense?2.1:5.8;
    marks.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" stroke="white" stroke-width="1"/>`);
    if (!dense && d.label_id.length<=8) {
      marks.push(`<text x="${x}" y="${y+17}" font-size="12" fill="${fill}" font-weight="bold" text-anchor="middle">${esc(d.label_id)}</text>`);
    }
  }
  return `<figure><figcaption>${esc(name)} <span>${rooms.length} 间房　${points.filter(needsReview).length} 条待复查</span></figcaption><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 216" aria-label="${esc(name)} 平面图">${shapes.join('')}${names.join('')}${marks.join('')}</svg></figure>`;
}

function reportPage({rooms,labels,report:r},i,n) {
  const mast=`<div class="mast"><strong>LayerCheck</strong><span>0.2.0　/　房号标注核对　　${i+1} / ${n}</span></div>`;
  const file=rooms===labels?rooms:rooms+'　/　'+labels;
  if (!r.ok) return mast+`<div class="heading warn">文件核对失败</div><div class="source">${esc(file)}</div><p>${esc(r.error)}</p>`;
  const unit=r.dxf?'DXF 实体起始行':'CSV 逻辑记录号';
  const verdict=r.review_count || r.unclaimed.length?'待复查':'核对通过';
  const counts=[['标注总数',r.decisions.length],['待复查标注',r.review_count],['缺标房间',r.unclaimed.length],['疑似互换',r.possible_swaps.length]];
  const floors=new Map();
  function floor(id) {
    if(!floors.has(id)) floors.set(id,{rooms:[],points:[],missing:new Set(),swaps:new Map(),sources:new Map()});
    return floors.get(id);
  }
  r.outlines.forEach(a=>floor(a.sheet).rooms.push(a));
  r.room_sources.forEach(a=>floor(a.sheet).sources.set(a.room,a.source_records));
  r.decisions.forEach(a=>floor(a.sheet).points.push(a));
  r.unclaimed.forEach(a=>floor(a.sheet).missing.add(a.room));
  for (const a of r.possible_swaps) {
    const map=floor(a.sheet).swaps;
    map.set(a.first_label,a.second_label);map.set(a.second_label,a.first_label);
  }
  const maps=[...floors].map(([id,group])=>floorMap(id,group));
  let figures='';
  for(let j=0;j<maps.length;j+=2) figures+='<div class="pair">'+maps.slice(j,j+2).join('')+'</div>';
  const rows=[];
  for(const d of r.decisions) {
    if(!needsReview(d)) continue;
    const swap=floor(d.sheet).swaps.get(d.label_id);
    const notes=[issueNames[d.status],d.claim_count>1?'重复声明':null,!d.known_room?'声明房号不存在':null,swap?'与 '+swap+' 疑似互换':null].filter(Boolean);
    rows.push(`<tr><td>${esc(d.sheet)}</td><td>${esc(d.label_id)}<span class="sourcerow">标注 #${d.source_record}</span></td><td>${esc(d.claimed_room)}</td><td>${d.candidates.map(esc).join(' / ')||'—'}</td><td>${esc(notes.join('，'))}</td></tr>`);
  }
  for(const a of r.unclaimed) {
    const source=floor(a.sheet).sources.get(a.room);
    rows.push(`<tr><td>${esc(a.sheet)}</td><td>—<span class="sourcerow">轮廓 #${source.join('、#')}</span></td><td>${esc(a.room)}</td><td>—</td><td>缺标，无文字声明该房号</td></tr>`);
  }
  const info=r.dxf?`图纸单位 ${esc(r.dxf.drawing_unit)}，忽略 ${r.dxf.ignored_entities} 个非目标实体。`:'表头为第 1 条。';
  return mast+`<div class="heading">${verdict}</div><div class="source">${esc(file)}</div>
  <div class="totals">${counts.map(([title,k],j)=>`<div class="total">${title}<b class="${j&&k?'warn':''}">${k}</b></div>`).join('')}</div>
  <div class="subhead">楼层定位</div>${figures}
  <div class="key"><span><b style="color:#126960">●</b>相符</span><span><b style="color:#b74122">●</b>错位或重复声明</span><span><b style="color:#915d08">●</b>边界或重叠</span><span><b style="color:#724491">●</b>外部</span><span>虚线框为缺标房间</span></div>
  <div class="subhead">复查明细</div>
  ${rows.length?`<table><colgroup><col style="width:12%"><col style="width:20%"><col style="width:15%"><col style="width:19%"><col style="width:34%"></colgroup><thead><tr><th>楼层</th><th>标注 / 来源</th><th>声明或缺标房号</th><th>候选房号</th><th>复查原因</th></tr></thead><tbody>${rows.join('')}</tbody></table>`:'<div class="pass">所有标注的插入点均位于声明房间内部，无重复声明或缺标。</div>'}
  <div class="end"># 表示${unit}。${info}待复查标注按条统计，每条仅计一次。缺标房间单独统计。<br>位置判定以文字插入点为准。点位旁显示标注 ID，密集区域省略文字。请结合原图复核。</div>`;
}
export function reportBody(jobs) {
  return '<div class="lc-paper">'+jobs.map((job,i)=>'<article>'+reportPage(job,i,jobs.length)+'</article>').join('')+'</div>';
}
export function reportHTML(jobs) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>LayerCheck 0.2.0 · 房号标注核对报告</title><style>${paperCSS}</style><body>${reportBody(jobs)}</body></html>`;
}
