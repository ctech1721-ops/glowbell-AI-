import React, {useMemo, useState, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, PieChart, Pie, Cell, Legend, AreaChart, Area, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ScatterChart, Scatter, Treemap, FunnelChart, Funnel, LabelList} from 'recharts';
import {Upload, Sparkles, LayoutDashboard, FileSpreadsheet, Download, ChartNoAxesColumn, TrendingUp, Users, DollarSign, Database, WandSparkles, CheckCircle2, Filter, X, Eye, Table2, Trash2} from 'lucide-react';
import './style.css';

const colors=['#8b7cff','#35c6a5','#ffb86b','#54a8ff','#f477a8','#d58cff','#d8bd65'];
const chartNames={bar:'Bar Chart',stackedBar:'Stacked Bar Chart',column:'Clustered Column Chart',line:'Line Chart',area:'Area Chart',stackedArea:'Stacked Area Chart',pie:'Pie Chart',donut:'Donut Chart',scatter:'Scatter Chart',radar:'Radar Chart',treemap:'Treemap',funnel:'Funnel Chart',histogram:'Histogram',waterfall:'Waterfall Chart'};
const chartChoices=Object.keys(chartNames);
const moneyKeys=/revenue|sales|amount|total|profit|value|price|cost|income|salary/i;
const numeric = rows => Object.keys(rows[0]||{}).filter(k=>rows.some(r=>r[k]!=='' && r[k]!==null && r[k]!==undefined && Number.isFinite(Number(r[k]))));
const isNum = v => v!=='' && v!==null && v!==undefined && Number.isFinite(Number(v));
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n||0);
function getRequestedCharts(text){
 const p=String(text||'').toLowerCase().replace(/[–—]/g,'-'),found=[];
 const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 // Match the full display names first, including names in comma/newline-separated lists.
 const ordered=Object.entries(chartNames).sort((a,b)=>b[1].length-a[1].length);
 for(const [type,name] of ordered){
   const escaped=escapeRegex(name.toLowerCase());
   if(new RegExp('(^|[^a-z0-9])'+escaped+'([^a-z0-9]|$)','i').test(p)) found.push(type);
 }
 // Accept common ways people write chart names in prompts, with or without the word "chart".
 const aliases={
  bar:['bar graph','bar charts','bar chart','horizontal bar','bar'],
  stackedBar:['stacked bar','stacked bars'],
  column:['column graph','column chart','clustered column','vertical bar chart'],
  line:['line graph','line charts','line chart','trend line'],
  area:['area graph','area charts','area chart'],
  stackedArea:['stacked area'],
  pie:['pie graph','pie charts','pie chart','pie'],
  donut:['doughnut chart','doughnut graph','doughnut','donut charts','donut chart','donut'],
  scatter:['scatter plot','scatter graph','scatter charts','scatter chart','scatter'],
  radar:['spider chart','spider plot','radar charts','radar chart','radar'],
  treemap:['tree map','treemaps','treemap'],
  funnel:['funnel graph','funnel charts','funnel chart'],
  histogram:['histograms','histogram'],
  waterfall:['waterfall graph','waterfall charts','waterfall chart']
 };
 for(const [type,terms] of Object.entries(aliases)){
   if(terms.some(term=>new RegExp('(^|[^a-z0-9])'+escapeRegex(term)+'([^a-z0-9]|$)','i').test(p))) found.push(type);
 }
 // Keep the user's requested order as it appears in the prompt and remove duplicates.
 const unique=[...new Set(found)];
 return unique.sort((a,b)=>{
   const ai=Math.min(...[chartNames[a], ...(aliases[a]||[])].map(t=>{const i=p.indexOf(t.toLowerCase());return i<0?Infinity:i;}));
   const bi=Math.min(...[chartNames[b], ...(aliases[b]||[])].map(t=>{const i=p.indexOf(t.toLowerCase());return i<0?Infinity:i;}));
   return ai-bi;
 });
}

function promptOptions(prompt){
 const p=String(prompt||'').toLowerCase();
 const showFilters=/(\bfilters?\b|filter by|filter on|interactive filter|slicers?)/i.test(p) && !/(no filters?|without filters?|don't use filters?|do not use filters?)/i.test(p);
 const showCards=/(\bkpi\b|\bkpis\b|cards?|metric cards?|summary cards?)/i.test(p) && !/(no cards?|without cards?|don't use cards?|do not use cards?|no kpis?)/i.test(p);
 const raw=String(prompt||'');
 const titleMatch=raw.match(/(?:dashboard\s+title|title)\s*[:=-]\s*["']?([^\n"']+)/i)||raw.match(/(?:create|build|make|generate)\s+(?:a\s+)?dashboard\s+titled\s+([^\n.]+)/i);
 return {showFilters,showCards,title:titleMatch?.[1]?.trim().replace(/[.]+$/,'')||''};
}
function chooseCharts(rows,prompt){
 const requested=getRequestedCharts(prompt);
 if(requested.length)return {charts:requested,mode:'prompt'};
 const keys=Object.keys(rows[0]||{}),nums=numeric(rows),dims=keys.filter(k=>!nums.includes(k));
 const selected=[];
 const time=dims.find(k=>/date|month|year|week|day|quarter|time/i.test(k));
 const category=dims.find(k=>/category|product|region|type|status|name|department|segment/i.test(k))||dims[0];
 if(category&&nums.length)selected.push('bar');
 if(time&&nums.length)selected.push('line');
 if(category&&nums.length&&new Set(rows.map(r=>String(r[category]??''))).size<=12)selected.push('donut');
 if(nums.length>=2&&rows.length>=5)selected.push('scatter');
 if(!selected.length&&dims.length)selected.push('bar');
 return {charts:[...new Set(selected)].slice(0,4),mode:'auto'};
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function standaloneHTML({title,rows,charts,chartConfigs,chartLayouts,includePreview=true,showFilters=false,showCards=false}){
 const specs=charts.map((type,index)=>type?({
  type,
  title:(chartConfigs[index]?.title||`${chartNames[type]} · ${chartConfigs[index]?.yField||''} by ${chartConfigs[index]?.xField||''}`).trim(),
  xField:chartConfigs[index]?.xField||Object.keys(rows[0]||{})[0]||'',
  yField:chartConfigs[index]?.yField||numeric(rows)[0]||'',
  legendField:chartConfigs[index]?.legendField||'',
  layout:chartLayouts[index]||null
 }):null).filter(Boolean);
 const data=JSON.stringify(rows).replace(/</g,'\\u003c');
 const chartJSON=JSON.stringify(specs).replace(/</g,'\\u003c');
 const ttl=JSON.stringify(title).replace(/</g,'\\u003c');
 const columns=JSON.stringify(Object.keys(rows[0]||{}));
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
 *{box-sizing:border-box}body{margin:0;background:#080d18;color:#edf1fb;font:14px Arial,sans-serif}.wrap{max-width:1500px;margin:auto;padding:26px}.top{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}.muted{color:#8b98ae}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:20px 0}.card,.panel{background:#111b2b;border:1px solid #29364c;border-radius:10px;padding:16px;min-width:0}.card small{color:#91a0b6}.card b{display:block;font-size:22px;margin-top:9px}.charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}.panel h3{font-size:14px;margin:0 0 14px;color:#f0f2fb}.chart-svg{width:100%;height:300px;display:block;overflow:visible}.axis{stroke:#526078;stroke-width:1}.gridline{stroke:#29364c;stroke-dasharray:4 4}.tick{fill:#a2aec1;font-size:11px}.bar{fill:#8b7cff}.line{fill:none;stroke:#8b7cff;stroke-width:3}.dot{fill:#8b7cff}.pager{display:flex;align-items:center;justify-content:center;gap:18px;margin:18px 0}.pager button,.filters input,.filters select,button{background:#111b2b;color:#fff;border:1px solid #344158;border-radius:7px;padding:10px}.pager button{cursor:pointer}.pager button:disabled{opacity:.35;cursor:not-allowed}.filters{display:flex;gap:8px;flex-wrap:wrap}.table-panel{margin-top:16px}.scroll{overflow:auto;margin-top:12px;max-height:65vh}table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:12px}td,th{padding:9px 11px;border-bottom:1px solid #29364c;text-align:left}th{position:sticky;top:0;background:#172338;color:#aebbd0}td{color:#d0d8e6}.table-count{color:#8b98ae;font-size:11px}.empty{color:#8b98ae;padding:30px;text-align:center}@media(max-width:850px){.charts{grid-template-columns:1fr}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap{padding:14px}}
 </style></head><body><main class="wrap"><div class="top"><div><small class="muted">PROMPT DASHBOARD STUDIO · INTERACTIVE EXPORT</small><h1 id="title"></h1><p class="muted">Standalone dashboard · Works offline</p></div>${showFilters?'<div class="filters"><input id="q" placeholder="Search all fields"><select id="cat"><option value="">All categories</option></select></div>':''}</div>${showCards?'<div class="grid" id="kpis"></div>':''}<div class="charts" id="charts"></div><div class="pager" id="pager"></div>${includePreview?'<section class="panel table-panel"><h3>Full dataset preview · All columns</h3><div class="table-count" id="count"></div><div class="scroll"><table><thead id="head"></thead><tbody id="body"></tbody></table></div></section>':''}</main><script>
 const DATA=${data},CHARTS=${chartJSON},COLS=${columns},TITLE=${ttl},SHOW_FILTERS=${showFilters},SHOW_CARDS=${showCards};
 let rows=DATA.slice(),page=0;const PAGE_SIZE=4,$=id=>document.getElementById(id);
 const fmt=v=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(Number(v)||0);
 const escHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 $('title').textContent=TITLE;
 function aggregate(spec){
  const groups=new Map(),x=spec.xField,y=spec.yField,legend=spec.legendField;
  rows.forEach((r,i)=>{const label=String(r[x]??('Row '+(i+1))),series=legend?String(r[legend]??'Unspecified'):y;const value=Number(r[y])||0;if(!groups.has(label))groups.set(label,{});const obj=groups.get(label);obj[series]=(obj[series]||0)+value;});
  const seriesNames=legend?[...new Set(rows.map(r=>String(r[legend]??'Unspecified')))]:[y];
  return [...groups.entries()].map(([label,vals])=>({label,vals,total:seriesNames.reduce((sum,k)=>sum+(vals[k]||0),0)})).filter(d=>Number.isFinite(d.total));
 }
 function chartSVG(spec){
  const data=aggregate(spec);if(!data.length)return '<div class="empty">No data available for this chart</div>';
  const W=720,H=310,L=62,R=18,T=14,B=75,plotW=W-L-R,plotH=H-T-B,max=Math.max(1,...data.map(d=>d.total)),ticks=4;
  const grid=Array.from({length:ticks+1},(_,i)=>{const v=max*i/ticks,y=T+plotH-(plotH*i/ticks);return '<line class="gridline" x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'"/><text class="tick" x="'+(L-9)+'" y="'+(y+4)+'" text-anchor="end">'+fmt(v)+'</text>'}).join('');
  const step=plotW/data.length,bw=Math.max(3,Math.min(48,step*.62));
  const bars=data.map((d,i)=>{const x=L+i*step+(step-bw)/2,y=T+plotH-(d.total/max)*plotH,h=plotH-y;return '<rect class="bar" x="'+x+'" y="'+y+'" width="'+bw+'" height="'+h+'" rx="4"><title>'+escHTML(d.label)+' · '+escHTML(spec.yField)+': '+fmt(d.total)+'</title></rect><text class="tick" x="'+(x+bw/2)+'" y="'+Math.max(10,y-6)+'" text-anchor="middle">'+fmt(d.total)+'</text><text class="tick" transform="translate('+(x+bw/2)+','+(T+plotH+13)+') rotate(35)" text-anchor="start">'+escHTML(d.label.slice(0,18))+'</text>'}).join('');
  const points=data.map((d,i)=>({x:L+i*step+step/2,y:T+plotH-(d.total/max)*plotH}));
  const line=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
  const circles=points.map((p,i)=>'<circle class="dot" cx="'+p.x+'" cy="'+p.y+'" r="4"><title>'+escHTML(data[i].label)+': '+fmt(data[i].total)+'</title></circle>').join('');
  let marks=bars;
  if(['line','area','stackedArea','scatter'].includes(spec.type)){marks=(spec.type==='area'||spec.type==='stackedArea'?'<path d="'+line+' L'+points[points.length-1].x+' '+(T+plotH)+' L'+points[0].x+' '+(T+plotH)+' Z" fill="#8b7cff" opacity=".18"/>':'')+'<path class="line" d="'+line+'"/>'+circles}
  if(['pie','donut'].includes(spec.type)){
   const total=data.reduce((a,d)=>a+d.total,0)||1;let angle=-Math.PI/2;
   const paths=data.slice(0,12).map((d,i)=>{const next=angle+Math.max(0,d.total)/total*Math.PI*2,x1=360+105*Math.cos(angle),y1=145+105*Math.sin(angle),x2=360+105*Math.cos(next),y2=145+105*Math.sin(next),large=next-angle>Math.PI?1:0,path=spec.type==='donut'?'M'+(360+55*Math.cos(angle))+' '+(145+55*Math.sin(angle))+' L'+x1+' '+y1+' A105 105 0 '+large+' 1 '+x2+' '+y2+' L'+(360+55*Math.cos(next))+' '+(145+55*Math.sin(next))+' A55 55 0 '+large+' 0 '+(360+55*Math.cos(angle))+' '+(145+55*Math.sin(angle))+' Z':'M360 145 L'+x1+' '+y1+' A105 105 0 '+large+' 1 '+x2+' '+y2+' Z';angle=next;return '<path d="'+path+'" fill="'+['#8b7cff','#35c6a5','#ffb86b','#54a8ff','#f477a8','#d58cff'][i%6]+'"><title>'+escHTML(d.label)+': '+fmt(d.total)+'</title></path>'}).join('');
   return '<svg class="chart-svg" viewBox="0 0 720 290">'+paths+'</svg>';
  }
  return '<svg class="chart-svg" viewBox="0 0 '+W+' '+H+'">'+grid+'<line class="axis" x1="'+L+'" y1="'+(T+plotH)+'" x2="'+(W-R)+'" y2="'+(T+plotH)+'"/>'+marks+'</svg>';
 }
 function render(){
  if(SHOW_CARDS){const m=CHARTS[0]?.yField||'';const total=rows.reduce((s,r)=>s+(Number(r[m])||0),0);$('kpis').innerHTML=[['Total '+m,fmt(total)],['Average per row',fmt(rows.length?total/rows.length:0)],['Records',fmt(rows.length)],['Columns',COLS.length]].map(v=>'<div class="card"><small>'+escHTML(v[0])+'</small><b>'+escHTML(v[1])+'</b></div>').join('')}
  const count=Math.max(1,Math.ceil(CHARTS.length/PAGE_SIZE));page=Math.min(page,count-1);
  $('charts').innerHTML=CHARTS.slice(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE).map(spec=>'<section class="panel"><h3>'+escHTML(spec.title)+'</h3><div class="muted" style="font-size:11px;margin:-6px 0 8px">X-axis: '+escHTML(spec.xField)+' · Y-axis: '+escHTML(spec.yField)+(spec.legendField?' · Legend: '+escHTML(spec.legendField):'')+'</div>'+chartSVG(spec)+'</section>').join('');
  $('pager').innerHTML=count>1?'<button '+(page===0?'disabled':'')+' id="prev">← Previous</button><span>Page '+(page+1)+' of '+count+'</span><button '+(page>=count-1?'disabled':'')+' id="next">Next →</button>':'';
  if(count>1){$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()}}
  if(${includePreview}){
   $('head').innerHTML='<tr>'+COLS.map(k=>'<th>'+escHTML(k)+'</th>').join('')+'</tr>';
   $('body').innerHTML=rows.map(r=>'<tr>'+COLS.map(k=>'<td>'+escHTML(r[k])+'</td>').join('')+'</tr>').join('');
   $('count').textContent=rows.length.toLocaleString('en-IN')+' rows · '+COLS.length+' columns · all dataset fields';
  }
 }
 if(SHOW_FILTERS){const cat=CHARTS[0]?.xField||COLS[0];[...new Set(DATA.map(r=>String(r[cat]??'')))].filter(Boolean).forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;$('cat').appendChild(o)});function filter(){const q=$('q').value.toLowerCase(),c=$('cat').value;rows=DATA.filter(r=>(!c||String(r[cat]??'')===c)&&JSON.stringify(r).toLowerCase().includes(q));page=0;render()}$('q').addEventListener('input',filter);$('cat').addEventListener('change',filter)}
 render();
 </script></body></html>`;
}
function App(){
 const [rows,setRows]=useState([]);
 const [fileName,setFileName]=useState('');
 const [fileType,setFileType]=useState('csv');
 const [prompt,setPrompt]=useState('Create a professional dashboard from this dataset. Choose the most suitable charts automatically.');
 const [title,setTitle]=useState('Data insights dashboard');
 const [charts,setCharts]=useState([]);
 const [generated,setGenerated]=useState(false);
 const [chartMode,setChartMode]=useState('auto');
 const [downloaded,setDownloaded]=useState(false);
 const [filterValue,setFilterValue]=useState('');
 const [showDataset,setShowDataset]=useState(false);
 const [currentPage,setCurrentPage]=useState(0);
 const [manualPageCount,setManualPageCount]=useState(1);
 const [showFilters,setShowFilters]=useState(false);
 const [showCards,setShowCards]=useState(false);
 const [chartLayouts,setChartLayouts]=useState({});
 const [chartConfigs,setChartConfigs]=useState({});
 const [fieldMessage,setFieldMessage]=useState('');
 const canvasRef=useRef(null);
 const keys=Object.keys(rows[0]||{}),nums=useMemo(()=>numeric(rows),[rows]),dims=keys.filter(k=>!nums.includes(k));
 const filterKey=dims[0]||keys[0]||'';
 const visibleRows=useMemo(()=>filterValue?rows.filter(r=>String(r[filterKey]??'')===filterValue):rows,[rows,filterValue,filterKey]);
 const measure=nums.find(k=>moneyKeys.test(k))||nums[0]||'';
 const category=dims.find(k=>/month|date|day|week|year|category|product|region|name|type/i.test(k))||dims[0]||keys[0]||'';
 const secondaryMeasure=nums.find(k=>k!==measure)||measure;
 const total=visibleRows.reduce((s,r)=>s+(Number(r[measure])||0),0),avg=visibleRows.length?total/visibleRows.length:0;
 const grouped=useMemo(()=>{const m={};visibleRows.forEach(r=>{const k=String(r[category]??'Unspecified');m[k]=(m[k]||0)+(Number(r[measure])||0)});return Object.entries(m).map(([name,value])=>({name,value})).slice(0,12)},[visibleRows,category,measure]);
 // Pie/donut charts use a meaningful categorical field (Category, Product, Region, etc.),
 // rather than Month/Date, so each slice represents a useful group.
 const pieCategory=dims.find(k=>/category|product|region|type|status|department|segment/i.test(k))||category;
 const pieGrouped=useMemo(()=>{const totals={};visibleRows.forEach(r=>{const name=String(r[pieCategory]??'Unspecified');totals[name]=(totals[name]||0)+(Number(r[measure])||0)});const sorted=Object.entries(totals).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);const top=sorted.slice(0,6);const rest=sorted.slice(6).reduce((sum,item)=>sum+item.value,0);if(rest>0)top.push({name:'Other',value:rest});return top},[visibleRows,pieCategory,measure]);
 const trendData=visibleRows.slice(0,40).map((r,i)=>({...r,_label:String(r[category]??`Row ${i+1}`),_value:Number(r[measure])||0}));
 const pageCount=Math.max(1,Math.ceil(charts.length/4),manualPageCount);const pageCharts=charts.slice(currentPage*4,currentPage*4+4);
 function defaultLayout(index){const local=index%4;const col=local%2,row=Math.floor(local/2);return {x:col*50+1,w:48,y:row*450+8,h:420};}
 function layoutFor(index){return chartLayouts[index]||defaultLayout(index);}
 function changeChart(index,next){setCharts(old=>old.map((c,i)=>i===index?next:c));}
 function setField(index,slot,field){
  // An empty legendField is the explicit 'None' option; allow it to clear the legend.
  if(slot==='legendField' && field===''){
   setChartConfigs(old=>({...old,[index]:{...(old[index]||{}),legendField:''}}));
   return;
  }
  if(!keys.includes(field))return;
  if(slot==='yField'&&!nums.includes(field))return;
  setChartConfigs(old=>({...old,[index]:{...(old[index]||{}),[slot]:field}}));
 }
 function removeChart(index){
  setCharts(old=>old.filter((_,i)=>i!==index));
  setChartConfigs(old=>{const next={};Object.entries(old).forEach(([key,value])=>{const n=Number(key);if(n<index)next[n]=value;else if(n>index)next[n-1]=value;});return next;});
  setChartLayouts(old=>{const next={};Object.entries(old).forEach(([key,value])=>{const n=Number(key);if(n<index)next[n]=value;else if(n>index)next[n-1]=value;});return next;});
  setCurrentPage(0);
 }
 function startMove(e,index){if(e.target.closest('button,select,input'))return;e.preventDefault();const startX=e.clientX,startY=e.clientY,base=layoutFor(index),canvasWidth=canvasRef.current?.clientWidth||1000;const move=ev=>setChartLayouts(old=>({...old,[index]:{...base,x:Math.max(0,Math.min(99-base.w,base.x+(ev.clientX-startX)/canvasWidth*100)),y:Math.max(0,base.y+(ev.clientY-startY))}}));const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);};window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);}
 function startResize(e,index,edge){e.preventDefault();e.stopPropagation();const startX=e.clientX,startY=e.clientY,base=layoutFor(index),canvasWidth=canvasRef.current?.clientWidth||1000;const move=ev=>{const dx=(ev.clientX-startX)/canvasWidth*100,dy=ev.clientY-startY;setChartLayouts(old=>{let x=base.x,w=base.w,y=base.y,h=base.h;if(edge.includes('e'))w=Math.max(28,Math.min(99-base.x,base.w+dx));if(edge.includes('s'))h=Math.max(300,base.h+dy);if(edge.includes('w')){w=Math.max(28,Math.min(base.x+base.w,base.w-dx));x=Math.max(0,base.x+base.w-w);}if(edge.includes('n')){h=Math.max(300,base.h-dy);y=Math.max(0,base.y+base.h-h);}return {...old,[index]:{x,w,y,h}};});};const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);};window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);}
 function addChartFromField(field){const index=Math.max(charts.length,currentPage*4);const isNumeric=nums.includes(field);const xField=isNumeric?(dims[0]||keys[0]||field):field;const yField=isNumeric?field:(measure||nums[0]||field);setCharts(old=>{const next=old.slice();while(next.length<index)next.push(null);next.push('bar');return next;});setChartConfigs(old=>({...old,[index]:{xField,yField,legendField:''}}));setCurrentPage(currentPage);setManualPageCount(old=>Math.max(old,currentPage+1));setGenerated(true);}
 function handleCanvasDrop(e){e.preventDefault();const field=e.dataTransfer.getData('text/plain');if(field)addChartFromField(field);} 
 function handleWellDrop(e,index,slot){
  e.preventDefault();e.stopPropagation();const field=e.dataTransfer.getData('text/plain');if(!field)return;
  if(slot==='yField'&&!nums.includes(field)){setFieldMessage('Y-axis needs a numeric field. Choose a number column such as Revenue, Profit or Orders.');return;}
  setField(index,slot,field);setFieldMessage('');
 }
 function generate(){
  if(!rows.length){alert('Please upload a dataset first.');return;}
  const selected=chooseCharts(rows,prompt),opts=promptOptions(prompt);
  setCharts(selected.charts);setChartLayouts({});setChartConfigs({});setChartMode(selected.mode);setShowFilters(opts.showFilters);setShowCards(opts.showCards);setFilterValue('');setCurrentPage(0);setManualPageCount(1);
  if(opts.title)setTitle(opts.title);
  else{const match=prompt.match(/(?:create|build|make|generate)\s+(?:a\s+)?(.+?)(?:\s+dashboard|\.)/i);setTitle((match?.[1]||'Data insights').replace(/^./,c=>c.toUpperCase())+' dashboard');}
  setGenerated(true);setDownloaded(false);
 }
 async function loadFile(file){if(!file)return;try{let data=[],type=file.name.toLowerCase().endsWith('.xlsx')||file.name.toLowerCase().endsWith('.xls')?'xlsx':file.name.toLowerCase().endsWith('.json')?'json':'csv';if(type==='xlsx'){const buffer=await file.arrayBuffer();const wb=XLSX.read(buffer,{type:'array'});const sheet=wb.Sheets[wb.SheetNames[0]];data=XLSX.utils.sheet_to_json(sheet,{defval:''});}else if(type==='json'){const parsed=JSON.parse(await file.text());data=Array.isArray(parsed)?parsed:parsed.data;}else{const parsed=Papa.parse(await file.text(),{header:true,dynamicTyping:true,skipEmptyLines:true});if(parsed.errors.length)throw new Error(parsed.errors[0].message);data=parsed.data;}if(!Array.isArray(data)||!data.length||!Object.keys(data[0]||{}).length)throw new Error('No tabular rows or headers found');setRows(data);setFileName(file.name);setFileType(type);setCharts([]);setChartLayouts({});setChartConfigs({});setManualPageCount(1);setGenerated(false);setDownloaded(false);setShowDataset(false);setShowFilters(false);setShowCards(false);setFilterValue('');setCurrentPage(0);setTitle('Data insights dashboard');}catch(e){alert('Upload failed: '+(e.message||'Please use a valid Excel, CSV or JSON dataset.'));}}
 function downloadDashboard(includePreview=false){if(!rows.length){alert('Please upload a dataset first.');return;}if(!charts.length){alert('No chart type selected or suitable chart found. Add a chart name to your prompt.');return;}const html=standaloneHTML({title,rows,charts,chartConfigs,chartLayouts,includePreview,showFilters,showCards});const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(title.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'dashboard')+'.html';a.click();URL.revokeObjectURL(url);setDownloaded(true);}
 const tooltip={contentStyle:{background:'#111a2b',border:'1px solid #29354b',borderRadius:10,color:'#fff'}};
 function renderChart(type,chartIndex){
  const cfg=chartConfigs[chartIndex]||{};const xField=cfg.xField||category;const yField=cfg.yField||measure;const legendField=cfg.legendField||'';
  const rowsForChart=visibleRows;
  const groupedMap={};const seriesNames=legendField?[...new Set(rowsForChart.map(r=>String(r[legendField]??'Unspecified')))]:[yField];rowsForChart.forEach((r,i)=>{const name=String(r[xField]??`Row ${i+1}`);if(!groupedMap[name])groupedMap[name]={_label:name};const series=legendField?String(r[legendField]??'Unspecified'):yField;groupedMap[name][series]=(groupedMap[name][series]||0)+(Number(r[yField])||0);});
  const chartData=Object.values(groupedMap).map(item=>({...item,_value:seriesNames.reduce((sum,key)=>sum+(Number(item[key])||0),0),name:item._label,value:seriesNames.reduce((sum,key)=>sum+(Number(item[key])||0),0)}));
  const pieMap={};rowsForChart.forEach(r=>{const name=String(r[legendField||xField]??'Unspecified');pieMap[name]=(pieMap[name]||0)+(Number(r[yField])||0);});
  const pieData=Object.entries(pieMap).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);const top=pieData.slice(0,7);const rest=pieData.slice(7).reduce((sum,item)=>sum+item.value,0);if(rest>0)top.push({name:'Other',value:rest});
  const chartGrouped=chartData.map(d=>({name:d._label,value:d._value}));
  const axis=<><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#263044"/><XAxis dataKey="_label" tick={{fill:'#8994a8',fontSize:10}} axisLine={false} tickLine={false}/><YAxis tick={{fill:'#8994a8',fontSize:10}} axisLine={false} tickLine={false}/><Tooltip {...tooltip} formatter={v=>[money(v),yField]}/></>;
  if(type==='pie'||type==='donut')return <PieChart margin={{top:12,right:18,bottom:22,left:18}}><Pie data={top} dataKey="value" nameKey="name" innerRadius={type==='donut'?'48%':0} outerRadius="68%" paddingAngle={2} labelLine={{stroke:'#aeb9ca',strokeWidth:1}} label={({name,percent})=>`${name} ${(percent*100).toFixed(1)}%`} labelStyle={{fill:'#e7edf7',fontSize:10}}>{top.map((e,i)=><Cell key={e.name} fill={colors[i%colors.length]}/>)}</Pie><Tooltip {...tooltip} formatter={(value,name)=>[money(value),name]}/>{legendField&&<Legend verticalAlign="bottom" height={30} iconType="circle" formatter={v=><span style={{color:'#c4cede',fontSize:10}}>{v}</span>}/>}</PieChart>;
  if(type==='bar'||type==='column'||type==='histogram'||type==='waterfall'||type==='stackedBar')return <BarChart data={chartData} layout={type==='bar'||type==='stackedBar'?'vertical':'horizontal'}>{type==='bar'||type==='stackedBar'?<><CartesianGrid strokeDasharray="3 3" stroke="#263044"/><XAxis type="number" tick={{fill:'#8994a8',fontSize:10}}/><YAxis type="category" dataKey="_label" width={75} tick={{fill:'#8994a8',fontSize:10}}/><Tooltip {...tooltip} formatter={v=>[money(v),yField]}/></>:axis}{seriesNames.map((series,i)=><Bar key={series} dataKey={series} name={series} fill={colors[i%colors.length]} radius={[5,5,0,0]}/>)}{legendField&&<Legend/>}</BarChart>;
  if(type==='scatter')return <ScatterChart><CartesianGrid stroke="#263044"/><XAxis type="number" dataKey="_index" name="Record" tick={{fill:'#8994a8',fontSize:10}}/><YAxis type="number" dataKey="_value" name={yField} tick={{fill:'#8994a8',fontSize:10}}/><Tooltip {...tooltip}/><Scatter data={chartData.map((d,i)=>({...d,_index:i+1}))} fill="#8b7cff"/></ScatterChart>;
  if(type==='radar')return <RadarChart data={chartData}><PolarGrid stroke="#344158"/><PolarAngleAxis dataKey="_label" tick={{fill:'#aab5c8',fontSize:9}}/><PolarRadiusAxis tick={{fill:'#8994a8',fontSize:8}}/><Radar dataKey="_value" stroke="#8b7cff" fill="#8b7cff" fillOpacity={.3}/><Tooltip {...tooltip}/></RadarChart>;
  if(type==='treemap')return <Treemap data={chartGrouped} dataKey="value" nameKey="name" stroke="#101a2a" fill="#8b7cff"><Tooltip {...tooltip}/></Treemap>;
  if(type==='funnel')return <FunnelChart><Tooltip {...tooltip}/><Funnel data={chartGrouped.slice(0,8)} dataKey="value" nameKey="name" fill="#8b7cff"><LabelList position="right" fill="#dce5f4" stroke="none" dataKey="name"/></Funnel></FunnelChart>;
  if(type==='area'||type==='stackedArea')return <AreaChart data={chartData}>{axis}{seriesNames.map((series,i)=><Area key={series} type="monotone" dataKey={series} name={series} stroke={colors[i%colors.length]} fill={colors[i%colors.length]} fillOpacity={.12} strokeWidth={2}/>)}{legendField&&<Legend/>}</AreaChart>;
  return <LineChart data={chartData}>{axis}{seriesNames.map((series,i)=><Line key={series} type="monotone" dataKey={series} name={series} stroke={colors[i%colors.length]} strokeWidth={3} dot={{fill:colors[i%colors.length],r:3}}/>)}{legendField&&<Legend/>}</LineChart>;
 }

 return <div className="app"><aside className="sidebar"><div className="brand"><div className="brandmark"><WandSparkles size={20}/></div><div><b>Prompt Studio</b><small>VISUAL DASHBOARDS</small></div></div><div className="side-label">WORKSPACE</div><div className="nav active"><LayoutDashboard size={17}/> Dashboard builder</div><div className="sidebar-bottom"><div className="avatar">PD</div><div><b>Personal workspace</b><small>Local session</small></div></div></aside>
 <main className="main"><header className="topbar"><div className="crumb">Workspace <span>/</span> <b>Dashboard builder</b></div><div className="top-actions"><span className="saved"><i/> All changes local</span></div></header>
 <section className="content"><div className="heading"><div><div className="eyebrow"><Sparkles size={14}/> PROMPT-TO-DASHBOARD</div><h1>Turn your data into <em>insight.</em></h1><p>Upload your dataset, describe your requirements, and build the right dashboard.</p></div><div className="heading-icon"><ChartNoAxesColumn size={29}/></div></div>
 <div className="dataset-file-panel">
  {rows.length > 0 && fileName && (
   <div className="dataset-file-main" role="button" tabIndex={0}
    onClick={()=>setShowDataset(true)}
    onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setShowDataset(true);}}}>
    <div className="dataset-file-icon"><FileSpreadsheet size={21}/></div>
    <div className="dataset-file-info">
     <b>{fileName}</b>
     <small>{rows.length.toLocaleString('en-IN')} rows · {keys.length} columns · Click to view dataset</small>
    </div>
    <span className="dot"/>
   </div>
  )}
  {!rows.length && (
   <div className="dataset-empty">
    <FileSpreadsheet size={25}/>
    <b>No dataset uploaded</b>
    <small>Upload a CSV, Excel or JSON file to get started.</small>
   </div>
  )}
  <label className="upload-file-button">
   <Upload size={16}/> Upload dataset
   <input type="file" accept=".csv,.json,.xlsx,.xls"
    onChange={e=>{loadFile(e.target.files[0]);e.target.value='';}}/>
  </label>
 </div>
 {rows.length > 0 && <>

 <div className="builder"><div className="builder-top"><div className="builder-title"><div className="prompt-icon"><WandSparkles size={17}/></div><div><b>Describe your dashboard</b><small>Name chart types if you want exact charts; otherwise charts are suggested from your data</small></div></div><span className="step">STEP 01</span></div><textarea value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Example: Create a dashboard with Bar Chart and Line Chart only."/>{getRequestedCharts(prompt).length>0&&<div className="prompt-hint" style={{marginTop:8}}>Detected {getRequestedCharts(prompt).length} chart types: {getRequestedCharts(prompt).map(t=>chartNames[t]).join(', ')}</div>}<div className="builder-bottom"><div className="prompt-hint"><Sparkles size={14}/> Mention chart names in your prompt, or leave them out for automatic chart selection</div><button className="generate" onClick={generate}><Sparkles size={16}/> Analyse & Generate</button></div></div>

 <div className="dash-head"><div><div className="live-label"><span/> GENERATED VIEW</div><input className="dashboard-title-input" aria-label="Dashboard title" value={title} onChange={e=>setTitle(e.target.value)} /><p>Mapped from <b>{fileName}</b></p></div></div>
 {!generated&&<div className="notice"><Database size={16}/> Dataset loaded. Click <b>Analyse & Generate</b> to build your dashboard.</div>}
 {showCards&&<div className="metrics"><Metric icon={<DollarSign/>} label={`Total ${measure||'numeric value'}`} value={money(total)} note="Across loaded records" color="violet"/><Metric icon={<TrendingUp/>} label="Average per record" value={money(avg)} note="Mean metric value" color="green"/><Metric icon={<Users/>} label="Total records" value={visibleRows.length.toLocaleString('en-IN')} note="Rows in your dataset" color="blue"/><Metric icon={<Database/>} label="Data fields" value={keys.length} note="Available columns" color="orange"/></div>}
 <div className="chart-picker"><b>Chart types · Manual control</b><small>Prompt-la sonna chart types create aagum. Inga add/remove pannalam; ovvoru chart-um keezhe dropdown-la change pannalam.</small><div>{chartChoices.map(t=><button key={t} className={charts.includes(t)?'selected':''} onClick={()=>{setCharts(old=>old.includes(t)?old.filter(x=>x!==t):[...old,t]);setChartLayouts({});setChartConfigs({});setCurrentPage(0);}}>{charts.includes(t)?'✓ ': '+ '}{chartNames[t]}</button>)}</div></div>
 <div className="display-options"><b>Dashboard options</b><button onClick={()=>{setCharts(old=>[...old,old[0]||'bar']);setCurrentPage(Math.floor(charts.length/4));}}>+ Add chart</button><button className={showCards?'active':''} onClick={()=>setShowCards(v=>!v)}>{showCards?'✓':'+'} KPI Cards</button><button className={showFilters?'active':''} onClick={()=>setShowFilters(v=>{if(v)setFilterValue('');return !v;})}>{showFilters?'✓':'+'} Filters</button></div>
 {showFilters&&<div className="filter-toolbar"><div><Filter size={15}/><b>Dashboard filter</b><small>Filter every KPI and chart by {filterKey||'category'}</small></div><select value={filterValue} onChange={e=>setFilterValue(e.target.value)}><option value="">All data</option>{[...new Set(rows.map(r=>String(r[filterKey]??'')))].filter(Boolean).map(v=><option key={v} value={v}>{v}</option>)}</select>{filterValue&&<button onClick={()=>setFilterValue('')}>Clear filter</button>}</div>}
 <div className="chart-resize-help">Each chart has its own X-axis and Y-axis. Select a field or drag it from Data Fields into the matching well. Y-axis accepts numeric columns only.</div>{fieldMessage&&<div className="field-message">{fieldMessage}</div>}<div className="dashboard-workspace"><aside className="fields-panel"><div className="fields-title"><Database size={15}/><b>Data fields</b><span>{keys.length}</span></div><div className="fields-file" title={fileName}><FileSpreadsheet size={13}/>{fileName}</div><p className="fields-hint">Drag a field onto the canvas to add a chart, or drop it into an axis well.</p><div className="field-list">{keys.map(field=>{const numericField=nums.includes(field);const examples=[...new Set(rows.slice(0,30).map(r=>String(r[field]??'')))].filter(Boolean).slice(0,3);return <div className="field-item" key={field} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',field);e.dataTransfer.effectAllowed='copy';}}><span className={numericField?'field-type number':'field-type text'}>{numericField?'∑':'ABC'}</span><div><b>{field}</b><small>{numericField?'Numeric':'Text / category'} · {examples.join(', ')}</small></div><span className="field-grip">⠿</span></div>})}</div></aside><div className="dashboard-canvas" ref={canvasRef} onDragOver={e=>e.preventDefault()} onDrop={handleCanvasDrop} style={{minHeight:Math.max(850,...pageCharts.map((_,i)=>{const l=layoutFor(currentPage*4+i);return l.y+l.h+25;}))+'px'}}>{pageCharts.some(Boolean)?pageCharts.map((type,localIndex)=>{if(!type)return null;const chartIndex=currentPage*4+localIndex;const layout=layoutFor(chartIndex);const cfg=chartConfigs[chartIndex]||{};return <div className="panel main-chart" key={chartIndex} style={{left:layout.x+'%',top:layout.y+'px',width:layout.w+'%',height:layout.h+'px'}}><div className="panel-head chart-drag-head" onPointerDown={e=>startMove(e,chartIndex)}><div className="chart-title-wrap"><input className="chart-title-input" aria-label={`Chart ${chartIndex+1} title`} value={cfg.title??`${chartNames[type]} · ${cfg.yField||measure} by ${cfg.xField||category}`} onChange={e=>setChartConfigs(old=>({...old,[chartIndex]:{...(old[chartIndex]||{}),title:e.target.value}}))} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} /><p>Drag header to move this chart</p></div><div className="chart-head-actions"><select className="chart-type-select" aria-label="Change chart type" value={type} onChange={e=>changeChart(chartIndex,e.target.value)}>{chartChoices.map(t=><option key={t} value={t}>{chartNames[t]}</option>)}</select><button className="remove-chart-btn" title="Remove this chart" aria-label="Remove this chart" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();removeChart(chartIndex);}}><Trash2 size={14}/></button></div></div><div className="field-wells">
 <label className="field-well" onDragOver={e=>{e.preventDefault();e.currentTarget.classList.add('drag-over');}} onDragLeave={e=>e.currentTarget.classList.remove('drag-over')} onDrop={e=>{e.currentTarget.classList.remove('drag-over');handleWellDrop(e,chartIndex,'xField');}}>
  <small>X-axis · Category / Date</small><select value={cfg.xField||category} onChange={e=>setField(chartIndex,'xField',e.target.value)} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>{keys.map(k=><option key={k} value={k}>{k}</option>)}</select><span className="well-drop-hint">Drag any field here</span>
 </label>
 <label className="field-well y-well" onDragOver={e=>{e.preventDefault();e.currentTarget.classList.add('drag-over');}} onDragLeave={e=>e.currentTarget.classList.remove('drag-over')} onDrop={e=>{e.currentTarget.classList.remove('drag-over');handleWellDrop(e,chartIndex,'yField');}}>
  <small>Y-axis · Numeric value</small><select value={nums.includes(cfg.yField)?cfg.yField:measure} onChange={e=>setField(chartIndex,'yField',e.target.value)} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>{nums.map(k=><option key={k} value={k}>{k}</option>)}</select><span className="well-drop-hint">Drag a number field here</span>
 </label>
 <label className="field-well legend-well" onDragOver={e=>{e.preventDefault();e.currentTarget.classList.add('drag-over');}} onDragLeave={e=>e.currentTarget.classList.remove('drag-over')} onDrop={e=>{e.currentTarget.classList.remove('drag-over');handleWellDrop(e,chartIndex,'legendField');}}>
  <small>Legend · Optional</small><select value={cfg.legendField||''} onChange={e=>setField(chartIndex,'legendField',e.target.value)} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}><option value="">None</option>{keys.map(k=><option key={k} value={k}>{k}</option>)}</select><span className="well-drop-hint">Drag a field here</span>
 </label>
</div><div className="chart-area"><ResponsiveContainer width="100%" height="100%">{renderChart(type,chartIndex)}</ResponsiveContainer></div>{['n','s','e','w','ne','nw','se','sw'].map(edge=><span key={edge} className={'resize-handle '+edge} onPointerDown={e=>startResize(e,chartIndex,edge)} />)}</div>}) : <div className="canvas-empty"><Database size={22}/><b>Drag a data field here to create your first chart</b><span>Drop a column from the Data fields panel.</span></div>}</div></div><div className="page-add-control"><button className="add-page-button" onClick={()=>{const nextPage=pageCount;setManualPageCount(nextPage+1);setCurrentPage(nextPage);}}>+ Add Page</button></div>{pageCount>1&&<div className="page-navigation"><button disabled={currentPage===0} onClick={()=>setCurrentPage(p=>Math.max(0,p-1))}>← Previous</button><span>Page <b>{currentPage+1}</b> of <b>{pageCount}</b> · {charts.filter(Boolean).length} charts</span><button disabled={currentPage>=pageCount-1} onClick={()=>setCurrentPage(p=>Math.min(pageCount-1,p+1))}>Next →</button></div>}
 <div className="download-panel"><div><b>Download your interactive dashboard</b><small>Exports a standalone HTML dashboard with charts, chart titles, axis labels and values. The full dataset preview stays in the workspace and is excluded from the download. Works offline in your browser.</small></div><button className="generate" onClick={()=>downloadDashboard(false)}><Download size={16}/> Download Dashboard (.html)</button></div>{downloaded&&<div className="download-success"><CheckCircle2 size={16}/> Dashboard downloaded. Open the HTML file in Chrome or Edge.</div>}
 {showDataset&&<div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)setShowDataset(false);}}><div className="modal dataset-modal"><div className="modal-head"><div><b>{fileName}</b><small>{rows.length.toLocaleString('en-IN')} rows · {keys.length} columns · uploaded dataset</small></div><button className="icon-close" onClick={()=>setShowDataset(false)}><X size={18}/></button></div><div className="modal-table"><table><thead><tr>{keys.map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{keys.map(k=><td key={k}>{String(r[k]??'')}</td>)}</tr>)}</tbody></table></div><div className="modal-foot"><button className="export" onClick={()=>setShowDataset(false)}>Close</button></div></div></div>}
  </>}
 <footer>Prompt Dashboard Studio <span>·</span> Visualisation workspace · Data stays in your browser</footer></section></main></div>
}
function Metric({icon,label,value,note,color}){return <div className="metric"><div className={`metric-icon ${color}`}>{React.cloneElement(icon,{size:18})}</div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></div>}
createRoot(document.getElementById('root')).render(<App/>);
