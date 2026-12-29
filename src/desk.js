"use strict";
const screen = $("desk");
const cn = {
  shift:"整体偏移与校速",cut:"剪辑后校时",jump:"只从某一段开始错位？试试剪辑后校时 →",
  title:"剪辑后，字幕该从哪一秒开始改？",
  lead:"对照同一语言的长短两版字幕，找出删减范围，再检查译文会受什么影响。",
  demo:"试用气球示例",clear:"清空",infer:"对照两版字幕",known:"使用保留清单",local:"本机处理 · UTF-8 · 每份 6 MiB 以内",
  full:"原版参考字幕",short:"短版参考字幕",third:"待处理的字幕",csv:"保留清单",units:"CSV 时间单位",ms:"Cutline · 毫秒",
  seconds:"LosslessCut · 秒",rules:"参考字幕 A、B 的保留台词和时长须一致。支持 SRT 或 WebVTT。C 可以是另一种语言。",
  csvRules:"按文件顺序保留片段。请核对单位及跳过的标记。LosslessCut 请选秒数格式，不支持帧数文件。",
  csvDemo:"试用秒数 CSV",endButton:"设置原片时长",apply:"应用",until:"原片截止时间（毫秒）",
  endHint:"留空则取原版参考或待处理字幕的最后结束时间。给视频用的 CSV 请计入片尾无字幕的时段。",
  original:"原片",current:"剪后",cutWhich:"切点",start:"删减起点",exact:"起点（毫秒）",
  affected:"只看受影响",every:"全部字幕",explain:"对照最早、最晚和当前选择。即使两端的结果相同，中间某个切点仍可能把一句话拆开。",
  prev:"上一页",next:"下一页",output:"导出",confirm:"我已对照片源，核对了所选切点。",
  download:"保存字幕",audit:"时间对照表",windows:"候选范围",
  privacy:"字幕文件含台词。CSV 和 JSON 不含台词和文件名，但时间分布仍可能让人辨认出片源。",
  limits:"在什么条件下能推断切点？",
  limitsA:"两条参考轨须按时间排列，内部无交叠。开头时间相同，首尾字幕相同。每个连续片段至少有两条未改动的参考字幕。可以删除整句和无字幕的间隔。",
  limitsB:"每次偏移跳变按一段连续删减处理。仅凭字幕无法确定视频的精确剪切帧。语速变化、参考台词被截断、新增片段或重复句有歧义时请使用已知的保留清单。",
  limitsC:"导出 WebVTT 会略去 NOTE 注释，保留样式、区域、标识和字幕设置。不支持外部时间映射或行内卡拉 OK 时间码。",
  evidence:"查看切点前后的参考台词",preview:"对照本地剪辑版视频或音频试听",
  watchHint:"请打开短版媒体，定位到剪接处或保留的台词，用播放器控制播放。字幕只在当前页面显示。",
  attach:"打开剪辑版媒体",toJoin:"定位到剪接处",release:"移除媒体",
  noVideo:"只处理字幕，不上传或修改视频。",source:"项目源码与指南 · MIT"
};
const labels=Array.from(document.querySelectorAll("[data-ui]"),el=>[el,el.textContent]);
let lang=navigator.language.toLowerCase().startsWith("zh"), known=false;
let data={},sampleFiles=false,active=null,choice=0,only=true,page=0,warning=null;
let player=null,mediaURL="",mediaFailed=false;
let pending=new Set(),serial={Full:0,Edit:0,Target:0,CSV:0},frame=0;
const sides=Object.keys(serial);
const tr=(en,zh)=>lang?zh:en;
const msec=ms=>Cuts.msStamp(ms).replace(/^00:/,"");
const range=(a,b)=>msec(a)+"–"+msec(b);
const dur=ms=> (ms/1000).toFixed(3).replace(/\.?0+$/,"")+tr(" s"," 秒");
const node=(kind,text,cls)=>{
  const el=document.createElement(kind);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
const pressed=(id,state)=>$(id).setAttribute("aria-pressed",String(state));
const required=()=>known?["Target","CSV"]:["Full","Edit","Target"];
function language() {
  for(const [item,en] of labels)item.textContent=tr(en,cn[item.dataset.ui]);
  $("cutLang").textContent=tr("中文","English");
  $("cutLang").lang=tr("zh-CN","en");
  document.documentElement.lang=tr("en","zh-CN");
  $("studio").lang="en";
}
function message() {
  const status=$("cutStatus");
  status.classList.toggle("problem",!!warning);
  if(warning) status.textContent=tr(warning.message,warning.zh||warning.message);
  else if(pending.size) status.textContent=tr("Reading local files…","正在读取本地文件…");
  else if(required().some(x=>!data[x])) status.textContent=tr(
    "Choose a file for each empty slot or try the sample.","请点击空位选择文件，也可以拖入文件或载入示例。");
  else status.textContent="";
}
function inputs() {
  $("drops").classList.toggle("known",known);
  pressed("known",known);pressed("infer",!known);
  for(const id of ["unitsWrap","csvRules","csvDemo"])$(id).hidden=!known;
  for(const id of ["rules","endButton"])$(id).hidden=known;
  $("endOptions").hidden=known||$("endButton").getAttribute("aria-expanded")!=="true";
  for(const side of sides) {
    const value=data[side];
    $("load"+side).hidden=!required().includes(side);
    const field=$("name"+side);
    field.textContent=value ? value.name : pending.has(side) ? "…" : tr("Choose or drop","选择或拖入");
    field.title=value?.name||"";
  }
  message();
}

function clearResults() {
  cancelAnimationFrame(frame);frame=0;
  if(player)player.pause();
  releaseCaptions();
  $("anchorLines").replaceChildren();
  $("watchText").textContent="";
  active=null;warning=null;page=choice=0;
  $("cutOutput").hidden=true;$("agreed").checked=false;
  $("cueRows").replaceChildren();$("cutWhich").replaceChildren();$("join").replaceChildren();
  for(const id of ["saveTrack","saveKeep","saveMap","saveSeconds","saveWindows"])$(id).disabled=true;
}
function resetFiles() {
  detachMedia();
  for(const key of sides)serial[key]++;
  data={};pending.clear();sampleFiles=false;
  $("endMs").value="";
  $("endButton").setAttribute("aria-expanded","false");
  clearResults();
}
function preview(target,ranges) {
  const result=Cuts.conform(target,ranges,false);
  const bySource=new Map();
  for(const row of result.audit.rows) {
    const k=row.source_cue;
    if(!bySource.has(k)) bySource.set(k,[]);
    bySource.get(k).push(row.after);
  }
  return {ranges,audit:result.audit,bySource,ext:result.ext};
}
function evaluateInputs() {
  clearResults(); inputs();
  if(pending.size||required().some(x=>!data[x]))return;
  const target=data.Target.track;
  try {
    if(known) {
      const {items,markers}=Cuts.edits(data.CSV.raw,$("units").value);
      active={target,markers,now:preview(target,items),report:null,positions:[]};
    } else {
      const raw=$("endMs").value.trim();
      if($("endMs").validity.badInput||(raw&&!/^\d{1,11}$/.test(raw))) {
        throw {message:"Use an integer end time in milliseconds.",zh:"请用整数毫秒填写截止时间。"};
      }
      const report=Cuts.analyze(data.Full.track,data.Edit.track,target,raw?Number(raw):undefined);
      const early=preview(target,Cuts.choose(report,"earliest"));
      const late=report.windows.some(x=>x.low!==x.high)?preview(target,Cuts.choose(report,"latest")):early;
      active={target,report,early,late,now:early,positions:report.windows.map(w=>w.low)};
    }
    only=!!active.report?.affected.length;
    render();
  } catch(e) {clearResults();warning=e;message();}
}
function demo(useCSV) {
  resetFiles();sampleFiles=true;known=useCSV;
  const [all,edited,translation,list]=SAMPLE;
  data.Target={name:"translation.srt",track:Cuts.track(translation)};
  if(known){
    data.CSV={name:"segments.csv",raw:list};
    $("units").value="seconds";
  } else {
    data.Full={name:"full.srt",track:Cuts.track(all)};
    data.Edit={name:"edited.srt",track:Cuts.track(edited)};
    $("units").value="ms";
  }
  evaluateInputs();
}

async function upload(side,files) {
  if(!files.length)return;
  if(sampleFiles)resetFiles();
  const ticket=++serial[side];
  delete data[side];
  pending.add(side);
  clearResults();inputs();
  try {
    if(files.length!==1||files[0].size>Cuts.MAX) throw Error();
    const raw=new TextDecoder("utf-8",{fatal:true}).decode(await files[0].arrayBuffer());
    if (ticket!==serial[side])return;
    data[side]=side==="CSV"?{raw,name:files[0].name}:{track:Cuts.track(raw),name:files[0].name};
    pending.delete(side);
    evaluateInputs();
  }catch(e) {
    if(ticket!==serial[side])return;
    pending.delete(side);
    warning=e.zh?e:{message:"Choose one UTF-8 file up to 6 MiB.",zh:"每次请用一份 UTF-8 文件，最大 6 MiB。"};
    inputs();
  }
}

function drawing() {
  const svg=$("join"), {now,report}=active;
  const ranges=now.ranges;
  const span=report?.end||Math.max(...ranges.map(pair=>pair[1]));
  const scale=Math.max(span,now.audit.duration);
  $("duration").textContent=known ? tr("Output ","输出 ")+msec(now.audit.duration) :
    msec(span)+" → "+msec(now.audit.duration);
  svg.replaceChildren();
  $("graphic").hidden=ranges.length>250;
  if ($("graphic").hidden)return;
  const toX=ms=>1000*ms/scale;
  function graphic(tag,attrs,cls) {
    const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
    el.setAttribute("class",cls);
    for (const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    svg.append(el);
  }
  const bar=(start,end,y,cls)=>graphic("rect",{x:toX(start),y,width:Math.max(.4,toX(end-start)),height:30,rx:3},cls);
  bar(0,span,0,known?"bed":"removed");
  bar(0,now.audit.duration,100,"bed");
  let time=0;
  for (const [a,b] of ranges) {
    const end=time+b-a;
    graphic("polygon",{points:[toX(a)+",29",toX(b)+",29",toX(end)+",101",toX(time)+",101"].join(" ")},"ribbon");
    bar(a,b,0,"kept");bar(time,end,100,"kept");
    time=end;
  }
  if(report) {
    for(const [side,y] of [[data.Full.track,8],[data.Edit.track,108]]) {
      if (side.cues.length>450)continue;
      for(const r of side.cues)graphic("rect",{x:toX(r.start),y,width:Math.max(.7,toX(r.end-r.start)),height:14,rx:2},"tick");
    }
    if (report.windows.length) {
      const start=active.positions[choice],remove=report.windows[choice].duration;
      graphic("rect",{x:toX(start),y:2,width:Math.max(.6,toX(remove)),height:26,rx:3},"focus");
    }
  }
  $("axis").replaceChildren(...[0,1,2,3,4].map(k=>node("span",dur(Math.round(scale*k/4)))));
}

function controls(reset) {
  const r=active.report,n=active.now.audit;
  $("adjust").hidden=!r?.windows.length;
  if(!r) {
    $("resultTitle").textContent=tr(n.edits+" kept ranges · "+n.output_cues+" output cues",
      "保留 "+n.edits+" 段 · 输出 "+n.output_cues+" 条字幕");
    $("clipSummary").textContent=tr("Playback follows CSV row order. Skipped markers · "+active.markers,
      "按 CSV 的行序播放，已跳过 "+active.markers+" 个没有结束时间的标记。");
    return;
  }
  $("resultTitle").textContent=r.windows.length ?
    tr("Shorter by "+dur(r.removed)+" · "+r.windows.length+(r.windows.length===1?" cut":" cuts"),
       "缩短 "+dur(r.removed)+" · "+r.windows.length+" 处删减") :
    tr("No timing change between reference cues","参考字幕之间未发现时间跳变");
  $("clipSummary").textContent=tr("Green · kept    /    Orange · removed    /    Inset bars · reference captions",
    "绿色为保留片段，橙色为删减片段，内部短条标记参考字幕。");
  if(data.Full.track.cues.length>450) $("clipSummary").textContent=tr("Green · kept    /    Orange · removed","绿色为保留片段，橙色为删减片段。");
  if(n.edits>250)$("clipSummary").textContent=tr("Timeline preview is limited to 250 ranges. All edits are included below.",
    "超过 250 个区间时不绘制示意图。下方仍按完整清单处理。");
  if(!r.windows.length)return;
  const w=r.windows[choice], t=active.positions[choice], fixed=w.low===w.high;
  const selector=$("cutWhich");
  if(reset) {
    const opts=document.createDocumentFragment();
    r.windows.forEach((cut,i)=>{
      opts.append(new Option((i+1)+" / "+r.windows.length+" · A"+cut.from+" → A"+cut.to,i));
    });
    selector.replaceChildren(opts);
  }
  selector.value=String(choice);
  selector.disabled=r.windows.length===1;
  $("removeLength").textContent=tr("Remove ","删去 ")+dur(w.duration);
  const slider=$("cutStart"), manual=$("exact");
  for(const field of [slider,manual]) {
    field.min=w.low;field.max=w.high;field.value=t;field.disabled=fixed;
  }
  $("readout").textContent=range(t,t+w.duration);
  slider.setAttribute("aria-valuetext",msec(t));
  for (const [id,v,en,zh] of [["early",w.low,"Earliest","最早"],["late",w.high,"Latest","最晚"]]) {
    $(id).textContent=tr(en,zh)+" "+msec(v);
    $(id).disabled=fixed;pressed(id,v===t);
  }
  $("setExact").disabled=fixed;
  $("joinNote").textContent=(fixed ? tr("Only one millisecond start fits. ","只有一个可行的毫秒起点。") :
    tr("Any start inside this range fits the reference. ","范围内的任一起点都符合参考字幕。"))+
    tr("Target cues affected by this cut · "+w.affected.length+". Confirm against the actual video.",
       "当前这一处有 "+w.affected.length+" 条待处理字幕可能改变，请对照片源确认。");
  $("joinNote").classList.remove("problem");
  const around=$("anchorLines");
  around.replaceChildren();
  for(const [name,cues,index] of [["A",data.Full.track.cues,w.from],["A",data.Full.track.cues,w.to],
      ["B",data.Edit.track.cues,w.afterReference],["B",data.Edit.track.cues,w.afterReference+1]]) {
    const cue=cues[index-1],row=node("div");
    row.append(node("b",name+index),node("code",range(cue.start,cue.end)),
               node("span",cue.body.length>400?cue.body.slice(0,400)+"…":cue.body));
    around.append(row);
  }
}
function cell(view,i,label,current) {
  const box=node("div",null,current?"chosen":"");
  box.append(node("small",label));
  const spans=view.bySource.get(i);
  if (!spans) box.append(node("span",tr("Removed","不保留"),"gone"));
  else {
    for(const interval of spans.slice(0,6)) box.append(node("code",range(...interval)));
    if(spans.length>6) box.append(node("span",tr((spans.length-6)+" more · see timing map",
      "另有 "+(spans.length-6)+" 段，详见时间对照表"),"more"));
  }
  return box;
}
function cues() {
  const {now,early,late,report:r,target}=active;
  const result=$("cueRows");
  result.replaceChildren();
  $("filterSet").hidden=!r?.affected.length;
  $("diffExplanation").hidden=!r?.windows.length;
  $("affectedTitle").textContent=r ?
    tr(r.affected.length+" of "+r.target+" target cues may change",
       r.target+" 条待处理字幕中有 "+r.affected.length+" 条受切点选择影响") :
    tr("Review each source cue","按原字幕逐条复核");
  pressed("atRisk",only);pressed("everyCue",!only);
  const subset=only?r.affected:null;
  const count=subset?subset.length:target.cues.length;
  const start=page*8,stop=Math.min(start+8,count);
  for(let j=start;j<stop;j++) {
    const index=subset?subset[j]:j+1, source=target.cues[index-1];
    const row=node("div",null,r?.windows.length?"cue":"cue direct");
    row.dataset.cue=index;
    const left=node("div");
    left.append(node("small",tr("Cue ","第 ")+index+tr(""," 条")),
                node("strong",source.body.length>240?source.body.slice(0,240)+"…":source.body),
                node("code",range(source.start,source.end)));
    row.append(left);
    if (r?.windows.length) row.append(cell(early,index,tr("Earliest","最早"),false),cell(late,index,tr("Latest","最晚"),false));
    const selected=cell(now,index,tr("Chosen","当前"),true);
    const first=now.bySource.get(index)?.[0];
    if (first && player && !mediaFailed) {
      const jump=node("button",tr("Go to cue","定位台词"),"seek");
      jump.onclick=()=>seek(first[0]);
      selected.append(jump);
    }
    row.append(selected);
    result.append(row);
  }
  $("cutPaging").hidden=count<=8;
  $("pageBack").disabled=page===0;$("pageForward").disabled=stop>=count;
  $("pageRange").textContent=(start+1)+"–"+stop+" / "+count;
}
function downloads() {
  if (!active)return;
  const {now,report}=active, n=now.audit;
  const confirm=!!report?.windows.length;
  const ready=!warning && !frame && (!confirm || $("agreed").checked);
  $("confirmWrap").hidden=!confirm;
  $("countsLine").textContent=tr("Output "+n.output_cues+" · Clipped "+n.clipped_outputs+" · Removed "+n.unseen_cues,
    "输出 "+n.output_cues+" 条 · "+n.clipped_outputs+" 条被截短 · "+n.unseen_cues+" 条未保留");
  $("saveTrack").textContent=tr("Save ","保存 ")+now.ext.toUpperCase();
  $("saveTrack").disabled=!ready||!n.output_cues;
  for(const id of ["saveKeep","saveSeconds","saveMap"])$(id).disabled=!ready;
  $("saveWindows").hidden=known;$("saveWindows").disabled=!report;
  $("agreed").disabled=!!warning||!!frame;
}
function render(reset=true) {
  $("cutOutput").hidden=!active;
  if (!active)return;
  drawing();controls(reset);cues();downloads();refreshMedia();
}
function invalid(e) {
  warning=e;
  $("joinNote").textContent=tr(e.message,e.zh||e.message);
  $("joinNote").classList.add("problem");
  $("agreed").checked=false;
  downloads();
}
function selectStart(ms) {
  if (!active?.report?.windows.length)return;
  cancelAnimationFrame(frame);frame=0;
  $("agreed").checked=false;warning=null;
  const values=active.positions.slice();values[choice]=ms;
  try {
    const ranges=Cuts.choose(active.report,values);
    const now=preview(active.target,ranges);
    active.positions=values;active.now=now;
    render(false);
  } catch(e) { invalid(e); }
}
function queueStart() {
  if(!active)return;
  cancelAnimationFrame(frame);
  const ms=Number($("cutStart").value);
  $("agreed").checked=false;
  frame=requestAnimationFrame(()=>selectStart(ms));
  downloads();
}
function switchInput(value) {
  if(value===known)return;
  if(sampleFiles){demo(value);return;}
  known=value;evaluateInputs();
}

for(const side of sides) {
  const picker=$("file"+side),button=$("load"+side);
  button.onclick=()=>picker.click();
  picker.onchange=()=>{
    const files=Array.from(picker.files);
    picker.value="";upload(side,files);
  };
  button.ondragover=e=>{e.preventDefault();button.classList.add("over");};
  button.ondragleave=()=>button.classList.remove("over");
  button.ondrop=e=>{
    e.preventDefault();button.classList.remove("over");
    upload(side,Array.from(e.dataTransfer.files));
  };
}
screen.addEventListener("dragover",e=>e.preventDefault());
screen.addEventListener("drop",e=>e.preventDefault());
$("units").onchange=evaluateInputs;
$("infer").onclick=()=>switchInput(false);
$("known").onclick=()=>switchInput(true);
$("flight").onclick=()=>demo(false);
$("cutClear").onclick=()=>{resetFiles();inputs();};
$("csvDemo").onclick=()=>demo(true);
$("endButton").onclick=()=>{
  const show=$("endOptions").hidden;
  $("endButton").setAttribute("aria-expanded",String(show));$("endOptions").hidden=!show;
  if(show)$("endMs").focus();
};
$("endMs").oninput=()=>{clearResults();message();};
$("endMs").onkeydown=e=>{if(e.key==="Enter")evaluateInputs();};
$("useEnd").onclick=evaluateInputs;
$("cutWhich").onchange=()=>{
  cancelAnimationFrame(frame);frame=0;
  choice=Number($("cutWhich").value);warning=null;render(false);
};
$("early").onclick=()=>selectStart(active.report.windows[choice].low);
$("late").onclick=()=>selectStart(active.report.windows[choice].high);
$("cutStart").oninput=queueStart;
$("exact").oninput=()=>{
  cancelAnimationFrame(frame);frame=0;
  invalid({message:"Apply this start time to update the preview.",zh:"请点击应用刷新预览。"});
};
$("setExact").onclick=()=>selectStart(/^\d+$/.test($("exact").value)?Number($("exact").value):NaN);
$("exact").onkeydown=e=>{if(e.key==="Enter")$("setExact").click();};
$("atRisk").onclick=()=>{only=true;page=0;cues();};
$("everyCue").onclick=()=>{only=false;page=0;cues();};
$("pageBack").onclick=()=>{page--;cues();};
$("pageForward").onclick=()=>{page++;cues();};
$("agreed").onchange=downloads;
$("saveTrack").onclick=()=>{
  const result=Cuts.conform(active.target,active.now.ranges);
  downloadText("conformed."+result.ext,result.text,result.ext==="vtt"?"text/vtt;charset=utf-8":"text/plain;charset=utf-8");
};
$("saveKeep").onclick=()=>downloadText("keep.csv",Cuts.csv(active.now.ranges),"text/csv;charset=utf-8");
$("saveSeconds").onclick=()=>downloadText("segments.csv",Cuts.secondsCsv(active.now.ranges),"text/csv;charset=utf-8");
$("saveMap").onclick=()=>downloadText("timing.json",JSON.stringify(active.now.audit)+"\n","application/json");
$("saveWindows").onclick=()=>downloadText("cuts.json",JSON.stringify(active.report)+"\n","application/json");
$("cutLang").onclick=()=>{
  lang=!lang;language();
  if(active && warning) {warning=null;controls(false);}
  inputs();render();
};
let started=false;
function route() {
  const cut=location.hash==="#cuts" || location.hash==="#edits";
  if(!cut && player)player.pause();
  $("studio").hidden=cut;screen.hidden=!cut;
  $("openCuts").setAttribute("aria-current",cut?"page":"false");
  $("openShift").setAttribute("aria-current",cut?"false":"page");
  if(cut&&!started){demo(location.hash==="#edits");started=true;}
}
window.addEventListener("hashchange",()=>{route();window.scrollTo(0,0);});
