"use strict";
const EXAMPLE = [
  "1\n00:00:00,500 --> 00:00:03,000\n【旦·唱】一扇晴窗开。",
  "2\n00:00:03,200 --> 00:00:05,600\n【生·白】请再合一遍。",
  "3\n00:00:06,000 --> 00:00:09,000\n【旦·唱】待那一声锣响，\n再把水袖轻抬。",
  "4\n00:00:09,200 --> 00:00:11,000\n【场记】转身、收步。"
].join("\n\n");
function cueTime(stamp) {
  const m=/^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(stamp);
  if(!m) throw Error("时间码应为 HH:MM:SS,mmm。");
  const ms=((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
  if(!Number.isSafeInteger(ms)) throw Error("时间码过大。");
  return ms;
}
function readCues(text) {
  const source=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
  if(!source || source.length>1500000) throw Error("请输入字幕，最多 150 万个字符。");
  const blocks=source.split(/\n[ \t]*\n+/);
  const vtt=/^WEBVTT(?:[ \t\n]|$)/.test(blocks[0]);
  if(vtt) blocks.shift();
  const timed=vtt ? blocks.filter(b=>!/^(?:NOTE(?:[ \t\n]|$)|STYLE(?:\n|$)|REGION(?:\n|$))/.test(b)) : blocks;
  if(!timed.length)throw Error("文件里没有带时间码的唱词。");
  if(timed.length>5000) throw Error("单份字幕最多 5000 条。");
  return timed.map((block,index)=>{
    const lines=block.split("\n");
    if(!lines[0].includes("-->") && (vtt || /^\d+$/.test(lines[0].trim()))) lines.shift();
    const t=/^(\S+)\s+-->\s+(\S+)(?:[ \t]+.*)?$/.exec(lines.shift()||"");
    if(!t||!lines.some(line=>line.trim())) throw Error("第 "+(index+1)+" 条字幕缺少有效时间码或唱词。");
    const start=cueTime(t[1]), end=cueTime(t[2]);
    if(end<=start) throw Error("第 "+(index+1)+" 条结束时间必须晚于开始时间。");
    const words=lines.map(line=>vtt ? line.replace(/<v(?:\.[^\s>]+)*[ \t]+([^>]+)>/gi,(_,name)=>"【"+name.trim()+"】").replace(/<\/v>/gi,"") : line).join("\n").trim();
    const roles=[...new Set(words.split("\n").flatMap(line=>{
      const label=/^\s*【([^】]+)】/.exec(line);
      return label ? [label[1].split(/[·・]/,1)[0].trim()].filter(Boolean) : [];
    }))];
    if(!roles.length)roles.push("未分角色");
    return {index:index+1,start,end,role:roles[0],roles,words,time:t[1]+" → "+t[2]};
  }).sort((a,b)=>a.start-b.start||a.index-b.index);
}
function roleCues(cues, role) { return role ? cues.filter(c=>c.roles.includes(role)) : cues; }
function cueSheet(cues) { return cues.map(c=>c.time+"\n"+c.words).join("\n\n")+"\n"; }
if(typeof module!=="undefined") module.exports={EXAMPLE,readCues,roleCues,cueSheet};
