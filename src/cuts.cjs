"use strict";
// Millisecond precision throughout. All intervals are half-open [start, end).
const Cuts = (() => {
  const MAX = 6 * 1024 * 1024, LAST = 35999999999;
  const LIMIT = 20000, MAX_EDITS = 10000, MAX_ROWS = 100000;
  function stop(code, en, zh) {
    const error = new Error(en);
    error.code = code;
    error.zh = zh;
    throw error;
  }
  function invalidCue(n) {
    stop("cue", "Check caption " + n + ". Use SRT or plain WebVTT with blank lines between cues.",
      "请检查第 " + n + " 条字幕。使用 SRT 或普通 WebVTT，每条之间留一行空白。");
  }
  function check(text) {
    if (typeof text !== "string" || text.length > MAX || text.includes("\0"))
      stop("size","Use UTF-8 files up to 6 MiB.","请使用不超过 6 MiB 的 UTF-8 文件。");
    return text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  }
  function time(s, vtt, n) {
    const m = (vtt ? /^(?:(\d{2,4}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/ :
      /^(\d{2,4}):([0-5]\d):([0-5]\d),(\d{3})$/).exec(s);
    if (!m) invalidCue(n);
    return ((Number(m[1]||0)*60 + Number(m[2]))*60 + Number(m[3]))*1000 + Number(m[4]);
  }
  function msStamp(ms, vtt = true) {
    const pad = n => String(n).padStart(2,"0");
    return pad(Math.floor(ms/3600000))+":"+pad(Math.floor(ms/60000)%60)+":"+pad(Math.floor(ms/1000)%60)+
      (vtt?".":",")+String(ms%1000).padStart(3,"0");
  }
  function track(raw) {
    const rawText = check(raw);
    let first=0,last=rawText.length;
    while (rawText[first]==="\n") first++;
    while (last>first && rawText[last-1]==="\n") last--;
    const source=rawText.slice(first,last);
    const blocks = source.split(/\n(?:[ \t]*\n)+/);
    const vtt = /^WEBVTT(?:[ \t\n]|$)/.test(blocks[0]);
    const preamble = [], cues = [];
    if (vtt) {
      const header = blocks.shift();
      if (header.includes("-->") || /(?:^|\n)\s*X-TIMESTAMP-MAP/i.test(header)) {
        stop("header","Use standalone WebVTT with no timestamp map and a blank line after the header.",
          "请使用独立 WebVTT，头部后留空行，不含外部时间映射。");
      }
      preamble.push(header);
    }
    for (const block of blocks) {
      if (!block.trim()) continue;
      if (vtt && /^(?:STYLE|REGION)(?:\n|$)/.test(block) && !cues.length && !block.includes("-->")) {
        preamble.push(block); continue;
      }
      if (vtt && /^NOTE(?:[ \t\n]|$)/.test(block) && !block.includes("-->")) continue;
      const n = cues.length+1;
      if (n>LIMIT) stop("limit","Use at most 20,000 cues per track.","每条轨道最多 20,000 条字幕。");
      const lines = block.split("\n");
      const hasId = !lines[0].includes("-->");
      if (!vtt && hasId && !/^\d+$/.test(lines[0].trim())) invalidCue(n);
      const label = vtt && hasId ? lines[0] : "";
      const line = lines[hasId ? 1 : 0] || "";
      const match = /^(\S+)[\t ]+-->[\t ]+(\S+)([\t ].*)?$/.exec(line.trim());
      if (!match || (match[3]||"").includes("-->")) invalidCue(n);
      const body = lines.slice(hasId ? 2 : 1).join("\n");
      if (!body.trim() || /(?:^|\n)[ \t]*(?:\d+:)?\d\d:\d\d[.,]\d{3}[ \t]*-->/.test(body)) invalidCue(n);
      if (vtt && /<\d{2}[:\d.,]+>/.test(body))
        stop("karaoke","Inline WebVTT timestamps cannot be retimed here.","暂不支持带行内时间戳的 WebVTT。");
      const start = time(match[1],vtt,n), end = time(match[2],vtt,n);
      if (start >= end) invalidCue(n);
      cues.push({start,end,body,label,suffix:match[3]||""});
    }
    if (!cues.length) stop("empty","No captions found.","没有找到字幕。");
    return {vtt, preamble, cues};
  }

  function csvError(n) {
    stop("csv","Check CSV record " + n + " and the selected units.","请核对 CSV 第 " + n + " 条记录及时间单位。");
  }
  // Numeric columns only affect the edit list. Quoted names and tags can
  // include commas and line breaks. They are neither used nor exported.
  function* records(text) {
    let row=[], word="", state=0, n=1;
    for (let i=0; i<=text.length; i++) {
      const c=i===text.length ? "\n" : text[i];
      if (state===1) {
        if (c!=='"') word+=c;
        else if (text[i+1]==='"') { word+='"'; i++; }
        else state=2;
      } else if (c==="," || c==="\n") {
        row.push(word); word=""; state=0;
        if (row.length>256) csvError(n);
        if (c==="\n") {
          if (row.length>1 || row[0].trim()!=="") yield row;
          row=[]; n++;
        }
      } else if (c==='"' && !word && !state) state=1;
      else if (c==='"' || state===2) csvError(n);
      else word+=c;
    }
    if (state===1) csvError(n);
  }
  function seconds(raw,n) {
    const match=/^(\d{1,8})(?:\.(\d{1,15}))?$/.exec(raw);
    if (!match) csvError(n);
    const fraction=(match[2]||"").padEnd(4,"0");
    return Number(match[1])*1000+Number(fraction.slice(0,3))+(fraction[3]>="5"?1:0);
  }
  function edits(raw,format="ms") {
    if (!["ms","seconds"].includes(format)) csvError(1);
    const items=[];
    let n=0, markers=0, columns=null, a=0, b=1, secondsHeader=false;
    for (const row of records(check(raw))) {
      if (++n>MAX_EDITS+1) csvError(n);
      if (n===1) {
        const names=row.map(x=>x.trim());
        columns=row.length;
        if (format==="ms") {
          a=names.indexOf("in_ms"); b=names.indexOf("out_ms");
          if (a<0 || b<0 || names.includes("") || new Set(names).size!==names.length)
            stop("units","Use a header with in_ms,out_ms or choose seconds for LosslessCut CSV.",
              "毫秒表头须含 in_ms,out_ms。LosslessCut 的秒数 CSV 请切换格式。");
          continue;
        }
        if (names[0]==="Start" && names[1]==="End") { secondsHeader=true;continue; }
      }
      if (row.length!==columns || row.length<2) csvError(n);
      const from=row[a].trim(), to=row[b].trim();
      let start,end;
      if (format==="ms") {
        if (!/^\d{1,11}$/.test(from)||!/^\d{1,11}$/.test(to)) csvError(n);
        start=Number(from);end=Number(to);
      } else {
        start=seconds(from||"0",n);
        if (start>LAST) csvError(n);
        // Some LosslessCut versions stringify the absent end of a marker.
        if (to==="" || (secondsHeader && to==="undefined")) { markers++;continue; }
        end=seconds(to,n);
      }
      if (start>=end || end>LAST || items.length>=MAX_EDITS) csvError(n);
      items.push([start,end]);
    }
    if (!items.length) stop("emptyCSV","No complete ranges to keep.","没有可保留的完整区间。");
    return {items,markers};
  }
  function csv(items) {
    return "in_ms,out_ms\n"+items.map(r=>r.join(",")+"\n").join("");
  }
  function secondsCsv(items) {
    const fmt=v=>Math.floor(v/1000)+"."+String(v%1000).padStart(3,"0");
    return "Start,End,Name\n"+items.map(([a,b])=>fmt(a)+","+fmt(b)+",\n").join("");
  }

  // End events precede starts at the same millisecond. An overlap is emitted
  // once, at the later start. Reordered and repeated CSV segments remain distinct.
  function overlaps(cues,segments,hit) {
    const events=[], active=[new Set(),new Set()];
    function add(side,index,a,b) {
      events.push([a,1,side,index],[b,0,side,index]);
    }
    cues.forEach((r,i)=>add(0,i,r.start,r.end));
    segments.forEach(([a,b],i)=>add(1,i,a,b));
    events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let count=0;
    for (const [,start,side,index] of events) {
      if (!start) {active[side].delete(index);continue;}
      for (const other of active[1-side]) {
        if (++count>MAX_ROWS) stop("pairs","Over 100,000 overlaps. Use a shorter selection.",
          "交叠超过 100,000 次，请缩短所选范围。");
        if (side) hit(other,index);
        else hit(index,other);
      }
      active[side].add(index);
    }
  }

  function conform(source,items,includeText=true) {
    if (!Array.isArray(items) || !items.length || items.length>MAX_EDITS)
      stop("segments","Use 1–10,000 keep ranges.","请使用 1 至 10,000 个保留区间。");
    let length=0;
    for (const pair of items) {
      if (!Array.isArray(pair) || pair.length!==2 || !pair.every(Number.isSafeInteger) ||
          pair[0]<0 || pair[1]>LAST || pair[0]>=pair[1]) csvError(1);
      length+=pair[1]-pair[0];
      if (length>LAST) stop("length","Total duration exceeds 10,000 hours.","总时长超过 10,000 小时。");
    }
    const {cues,vtt,preamble}=source;
    const parts=items.map(()=>[]), seen=new Set(), bytes=new Map(), encoder=new TextEncoder();
    let used=0;
    overlaps(cues,items,(i,j)=>{
      const c=cues[i], [start,end]=items[j];
      if (!bytes.has(i)) bytes.set(i,encoder.encode(c.label+c.body+c.suffix).length);
      used+=bytes.get(i);
      if (used>32*1024*1024) stop("bytes","Retained text exceeds 32 MiB.","保留的字幕内容超过 32 MiB。");
      parts[j].push([Math.max(start,c.start),Math.min(end,c.end),i]);
    });
    const rows=[], text=preamble.slice();
    let cursor=0, clipped=0;
    for (let j=0;j<items.length;j++) {
      const [start,end]=items[j];
      parts[j].sort((x,y)=>x[0]-y[0]||x[1]-y[1]||x[2]-y[2]);
      for (const [a,b,i] of parts[j]) {
        const c=cues[i], first=a-start+cursor,last=b-start+cursor;
        const trimmed=a!==c.start || b!==c.end;
        if (trimmed) clipped++;
        seen.add(i);
        rows.push({output_cue:rows.length+1,source_cue:i+1,edit:j+1,
          before:[c.start,c.end],retained:[a,b],after:[first,last],clipped:trimmed});
        if (!includeText) continue;
        const prefix=vtt ? (c.label ? c.label+"\n" : "") : String(rows.length)+"\n";
        text.push(prefix+msStamp(first,vtt)+" --> "+msStamp(last,vtt)+c.suffix+"\n"+c.body);
      }
      cursor+=end-start;
    }
    return {text:includeText ? text.join("\n\n")+(text.length?"\n":"") : null,ext:vtt?"vtt":"srt",
      audit:{format:"cutline-conform/1",unit:"ms",duration:cursor,edits:items.length,
        input_cues:cues.length,output_cues:rows.length,unseen_cues:cues.length-seen.size,
        clipped_outputs:clipped,rows}};
  }

  function key(c) {
    return (c.end-c.start)+":"+c.body.normalize("NFC").trim().replace(/\s+/gu," ");
  }

  function validateReference(cues) {
    for (let i=1;i<cues.length;i++) if (cues[i].start<cues[i-1].end)
      stop("order","Use two chronological, non-overlapping reference tracks. The third track may overlap.",
        "请使用按时间排列且互不交叠的两条参考轨道。第三条轨道可以交叠。");
  }
  function noPlan() {
    stop("unmatched","Cannot explain these files with whole-cue deletions and silence alone. Check for edits to text, durations or playback speed.",
      "无法仅用整句和空白时间的删减解释这两份文件。请检查文字、时长、语速或是否有截断的字幕。");
  }
  function tooMany() {
    stop("complex","Too many repeated matches. Split the reference tracks or use a known keep list.",
      "重复匹配过多。请分段比对参考字幕，或改用已知的保留区间。");
  }

  // At a change in lag, the original loses [t, t+D). Do not touch
  // either retained caption and cover every skipped cue completely.
  function windowOf(old,p,q) {
    if (q.index<=p.index || q.lag<p.lag) return null;
    const duration=q.lag-p.lag;
    if (!duration) return q.index===p.index+1 ? {duration:0} : null;
    const skipped=q.index-p.index-1;
    let low=old[p.index].end, high=old[q.index].start-duration;
    if (skipped) {
      low=Math.max(low,old[q.index-1].end-duration);
      high=Math.min(high,old[p.index+1].start);
    }
    if (low>high) return null;
    return {low,high,duration,skipped,from:p.index+1,to:q.index+1};
  }

  function lower(list,index) {
    let left=0,right=list.length;
    while(left<right){
      const m=(left+right)>>>1;
      if (list[m]<index) left=m+1; else right=m;
    }
    return left;
  }

  // Dynamic programming over possible matches. At each node, all prefixes
  // have the same index and lag, so no later decision can distinguish them.
  // Count up to two. Never silently break a tie between correspondences.
  function align(old,short) {
    validateReference(old);validateReference(short);
    const n=old.length,m=short.length;
    if (m<4 || n<m) stop("few","Use at least four shared reference cues, with the longer edition first.",
      "参考字幕至少要有 4 条共同字幕，请先放入完整版。");
    const last=old[n-1].start-short[m-1].start;
    if (old[0].start!==short[0].start || key(old[0])!==key(short[0]) || last<0 ||
        key(old[n-1])!==key(short[m-1])) {
      stop("edges","Keep the same first and last captions. The first must start at the same time.",
        "两份参考字幕须保留相同的首尾字幕，第一条的开始时间也须一致。");
    }
    const byKey=new Map();
    for (let i=0;i<n;i++) {
      const id=key(old[i]);
      if (!byKey.has(id)) byKey.set(id,[]);
      byKey.get(id).push(i);
    }
    let layer=[{index:0,lag:0,count:1}], touched=0, checks=0;
    for (let j=1;j<m;j++) {
      const slots=j===m-1 ? [n-1] : byKey.get(key(short[j])) || [];
      const next=[];
      for (let k=lower(slots,j);k<slots.length && slots[k]<=n-m+j;k++) {
        if (++touched>250000) tooMany();
        const index=slots[k], lag=old[index].start-short[j].start;
        if (lag<0) continue;
        if (lag>last) break;
        const node={index,lag,count:0,previous:null};
        for (const prev of layer) {
          if (++checks>2000000) tooMany();
          if (prev.index>=index || prev.lag>lag) break;
          if (!windowOf(old,prev,node)) continue;
          node.previous=prev;
          node.count=Math.min(2,node.count+prev.count);
          if (node.count===2) break;
        }
        if (node.count) next.push(node);
      }
      if (!next.length) noPlan();
      layer=next;
    }
    if (layer[0].count>1) stop("ambiguous","Repeated captions allow more than one correspondence. Use the edit list instead.",
      "重复台词在多处都能匹配，不能确定保留了哪一句。请使用实际的剪辑区间。");
    const matches=[];
    for (let node=layer[0];node;node=node.previous) matches.push(node);
    matches.reverse();
    let start=0;
    const windows=[];
    for (let j=1;j<=m;j++) {
      if (j<m && matches[j].lag===matches[j-1].lag) continue;
      if (j-start<2) stop("support","Each continuous section needs at least two unchanged reference captions.",
        "一次删减前后，每个连续片段至少要有两条未改动的参考字幕。");
      if (j<m) windows.push({...windowOf(old,matches[j-1],matches[j]),afterReference:j});
      start=j;
    }
    return {windows,removed:last,shared:m,skipped:n-m};
  }

  function analyze(full,edited,target,until) {
    const ref=align(full.cues,edited.cues);
    const minEnd=target.cues.reduce((end,c)=>Math.max(end,c.end),full.cues.at(-1).end);
    const end=until??minEnd;
    if (!Number.isSafeInteger(end) || end<minEnd || end>LAST)
      stop("end","The original end time must include every original and target caption.",
        "原版截止时间必须涵盖所有原版和待处理的字幕。");
    const bands=[], owners=[], hits=ref.windows.map(()=>new Set());
    ref.windows.forEach(({low,high,duration},j)=>{
      if (low===high) return;
      // A surviving portion can change only while an edge passes through
      // the inside of a cue. The interval swept by each edge is exact.
      if (duration<=high-low) {
        bands.push([low,high+duration]);owners.push(j);
      } else {
        bands.push([low,high],[low+duration,high+duration]);owners.push(j,j);
      }
    });
    const inputs=new Set();
    overlaps(target.cues,bands,(i,j)=>{
      const cut=owners[j], w=ref.windows[cut], cue=target.cues[i];
      // With exactly two adjacent choices, a perfectly spanning cue can
      // exchange a one-tick tail for a one-tick head at the same time.
      // Wider windows have interior choices which split it in two.
      if (w.high===w.low+1 && cue.start===w.low && cue.end===w.high+w.duration) return;
      hits[cut].add(i+1);
      inputs.add(i+1);
    });
    const sort=(s)=>[...s].sort((x,y)=>x-y);
    const windows=ref.windows.map((w,i)=>({...w,affected:sort(hits[i])}));
    return {format:"subtitle-cuts/1",unit:"ms",original:full.cues.length,edited:edited.cues.length,
      target:target.cues.length,removed:ref.removed,skipped:ref.skipped,end,duration:end-ref.removed,
      affected:sort(inputs),windows};
  }

  function choose(report,pick) {
    const {windows,end}=report;
    if (pick==="earliest") pick=windows.map(w=>w.low);
    if (pick==="latest") pick=windows.map(w=>w.high);
    if (!pick && windows.every(w=>w.low===w.high)) pick=windows.map(w=>w.low);
    if (!Array.isArray(pick)||pick.length!==windows.length) {
      stop("pick","Choose each cut explicitly with --pick earliest, latest or comma-separated millisecond starts.",
        "请确认每个切点。命令行可用 --pick earliest、latest 或按顺序填写逗号分隔的起始毫秒数。");
    }
    const items=[];
    let start=0;
    for (let i=0;i<windows.length;i++) {
      const t=pick[i], {low,high,duration}=windows[i];
      if (!Number.isSafeInteger(t)||t<low||t>high || t<=start)
        stop("pick","Cut "+(i+1)+" must start at "+low+"–"+high+" ms.",
          "切点 "+(i+1)+" 须在 "+low+" 至 "+high+" 毫秒之间。");
      items.push([start,t]);start=t+duration;
    }
    items.push([start,end]);
    return items;
  }
  return {MAX,LAST,track,msStamp,edits,csv,secondsCsv,conform,analyze,choose};
})();
if (typeof module==="object" && module.exports) module.exports=Cuts;
