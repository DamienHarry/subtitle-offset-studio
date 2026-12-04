"use strict";
const el=id=>document.getElementById(id);
const media=el("media"), status=msg=>{el("status").textContent=msg;};
let cues=[], selected=null, objectURL=null;
function markSelected(){
  for(const b of el("cues").querySelectorAll("button")) b.setAttribute("aria-pressed",String(Number(b.dataset.index)===selected?.index));
}
async function choose(cue){
  selected=cue;markSelected();
  if(!Number.isFinite(media.duration)){status("已选唱词。载入本地媒体后可从该句起点播放。");return;}
  if(cue.start/1000>=media.duration){selected=null;markSelected();status("该句起点超出了媒体长度。");return;}
  media.currentTime=cue.start/1000;
  try{await media.play();status(cue.words);}catch{status("已定位到唱词起点，请点媒体的播放键。");}
}
function render(){
  const visible=roleCues(cues,el("role").value);
  if(selected&&!visible.includes(selected))selected=null;
  const list=el("cues");list.replaceChildren();
  for(const cue of visible){
    const li=document.createElement("li"),b=document.createElement("button");
    b.textContent=cue.time+"\n"+cue.words;b.dataset.index=cue.index;b.onclick=()=>choose(cue);
    li.append(b);list.append(li);
  }
  markSelected();el("count").textContent=visible.length+" 句";el("export").disabled=!visible.length;
}
function build(){
  try{
    const next=readCues(el("script").value);
    selected=null;cues=next;const role=el("role");role.replaceChildren(new Option("全部角色",""));
    for(const name of new Set(cues.flatMap(c=>c.roles)))role.add(new Option(name,name));
    render();status("已载入 "+cues.length+" 句。");
  }catch(e){cues=[];selected=null;el("role").replaceChildren();render();status(e.message);}
}
function repeat(){
  if(!selected||!el("repeat").checked||!Number.isFinite(media.duration))return;
  const start=selected.start/1000, end=Math.min(selected.end/1000,media.duration);
  if(end>start&&media.currentTime>=end){media.currentTime=start;if(media.ended||media.paused)media.play().catch(()=>{});}
}
media.addEventListener("timeupdate",()=>{if(!media.paused)repeat();});
media.addEventListener("ended",repeat);
media.addEventListener("error",()=>status("媒体解码失败，请选择浏览器支持的本地文件。"));
el("file").onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  media.pause();selected=null;markSelected();
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=URL.createObjectURL(f);media.src=objectURL;el("media-label").textContent=f.name;
};
el("captions").onchange=async e=>{
  const input=e.currentTarget, f=input.files[0];if(!f)return;
  try{if(f.size>6000000)throw Error("字幕文件过大。");el("script").value=await f.text();build();}catch(err){status(err.message);}finally{input.value="";}
};
el("script").oninput=()=>{selected=null;cues=[];el("role").replaceChildren();render();status("唱词已修改，选择“载入唱词”更新排练单。");};
el("role").onchange=render;el("apply").onclick=build;
el("sample").onclick=()=>{el("script").value=EXAMPLE;build();};
el("export").onclick=()=>{
  const rows=roleCues(cues,el("role").value),href=URL.createObjectURL(new Blob([cueSheet(rows)],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=href;a.download="rehearsal-cues.txt";a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
};
el("sample").click();
