"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {join} = require("node:path");
const {spawnSync} = require("node:child_process");
const C = require("./src/cuts.cjs");
const file = name => fs.readFileSync(join(__dirname,"examples",name),"utf8").replace(/\r\n/g,"\n");
const full = C.track(file("full.srt")),short = C.track(file("edited.srt")),third = C.track(file("translation.srt"));
const report = C.analyze(full,short,third);
const error = code => e => e.code===code && !!e.zh;
function make(rows) {
  return {vtt:false,preamble:[],cues:rows.map(([start,end,body],i)=>(
    {start,end,body:body??String(i+1),label:"",suffix:""}))};
}
function data(n) { return Array.from({length:n},(_,i)=>[100*i+10,100*i+70,String(i)]); }
function rng(seed) {
  return n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/2**32*n);};
}

test("balloon flight: a two-second window, two possible translations and one identical short edition",()=>{
  assert.deepEqual(report,JSON.parse(file("report.json")));
  assert.deepEqual(report.affected,[3,5]);
  assert.equal(report.removed,10000);
  assert.equal(report.end,31500);
  assert.equal(report.duration,21500);
  assert.deepEqual(report.windows[0],{from:2,to:5,low:6000,high:8000,duration:10000,
    skipped:2,afterReference:2,affected:[3,5]});
  for (const [mode,name,count,clipped] of [["earliest","early",6,0],["latest","late",7,1]]) {
    const keep=C.choose(report,mode);
    assert.equal(C.csv(keep),file(name+".csv"));
    assert.equal(C.conform(full,keep).text,file("edited.srt"));
    const result=C.conform(third,keep);
    assert.equal(result.text,file(name+".srt"));
    assert.equal(result.audit.output_cues,count);
    assert.equal(result.audit.clipped_outputs,clipped);
    assert.equal(result.audit.unseen_cues,8-count);
  }
  const custom=C.conform(third,C.choose(report,[7000]));
  const row=custom.audit.rows.find(r=>r.source_cue===3);
  assert.deepEqual(row.after,[6200,7000]);
  assert.equal(row.clipped,true);
});

test("all uncertain cuts require an explicit choice, including cuts without a translated cue",()=>{
  assert.throws(()=>C.choose(report),error("pick"));
  for (const bad of [[],[5900],[8001],[6000.5],["6000"],[6000,6000],null])
    assert.throws(()=>C.choose(report,bad),error("pick"));
  const safe=C.analyze(full,short,full,37000);
  assert.deepEqual(safe.affected,[]);
  assert.equal(safe.duration,27000);
  assert.throws(()=>C.choose(safe),error("pick"));
  assert.throws(()=>C.analyze(full,short,third,31499),error("end"));
  const long=make([[31500,32000,"outro"]]);
  assert.equal(C.analyze(full,short,long).end,32000);
});

test("exact joins are fixed and unaffected by half-open endpoints",()=>{
  const a=make([[0,1],[1,2],[2,4],[4,6],[6,8]]);
  const b=make([[0,1,"1"],[1,2,"2"],[2,4,"4"],[4,6,"5"]]);
  const r=C.analyze(a,b,a);
  assert.deepEqual(r.affected,[]);
  assert.deepEqual(C.choose(r),[[0,2],[4,8]]);
  assert.deepEqual(C.conform(a,C.choose(r)).audit.rows.map(x=>x.source_cue),[1,2,4,5]);
  assert.deepEqual(C.choose(C.analyze(a,a,a)),[[0,8]]);
  const edges=make([[4000,6000],[8000,16000],[18000,19000],[6000,6001],[7999,8000],
                    [15999,16000],[16000,16001],[17999,18000],[1,30000]]);
  assert.deepEqual(C.analyze(full,short,edges).affected,[4,5,7,8,9]);
});

test("a one-tick exchange leaves identical output while wider windows can split a cue",()=>{
  const a=make([[3,6,"a"],[9,10,"b"],[12,15,"c"],[16,17,"d"]]);
  const b=make([[3,6,"a"],[9,10,"b"],[11,14,"c"],[15,16,"d"]]);
  const c=make([[10,12]]);
  const r=C.analyze(a,b,c);
  assert.equal(C.conform(c,C.choose(r,"earliest")).text,C.conform(c,C.choose(r,"latest")).text);
  assert.deepEqual(r.affected,[]);
  const span=make([[6000,18000]]);
  const wide=C.analyze(full,short,span);
  assert.ok(C.conform(span,C.choose(wide,"earliest")).text===C.conform(span,C.choose(wide,"latest")).text);
  assert.notEqual(C.conform(span,C.choose(wide,[7000])).text,C.conform(span,C.choose(wide,"latest")).text);
  assert.deepEqual(wide.affected,[1]);
});

test("two independent deletions produce three kept ranges with cumulative lag",()=>{
  const a=make(data(10));
  const keep=[[0,200],[300,600],[700,970]];
  const b=C.track(C.conform(a,keep).text);
  const r=C.analyze(a,b,a);
  assert.deepEqual(r.windows.map(w=>[w.low,w.high,w.duration]),[[170,210,100],[570,610,100]]);
  assert.equal(r.removed,200);
  assert.equal(r.skipped,2);
  assert.deepEqual(C.choose(r,[200,600]),keep);
  for (const x of [170,195,210]) for (const y of [570,591,610]) {
    assert.deepEqual(C.track(C.conform(a,C.choose(r,[x,y])).text).cues,b.cues);
  }
  assert.throws(()=>C.choose(r,[180]),error("pick"));
});

test("a repeated line can be harmless or make the correspondence ambiguous",()=>{
  const a=make([[0,1,"A"],[2,3,"B"],[4,5,"OK"],[6,7,"OK"],[8,9,"C"],[10,11,"D"]]);
  const b=make([[0,1,"A"],[2,3,"B"],[4,5,"OK"],[6,7,"C"],[8,9,"D"]]);
  assert.throws(()=>C.analyze(a,b,a),error("ambiguous"));
  assert.deepEqual(C.analyze(a,a,b).windows,[]);
  a.cues[3].body="Maybe.";
  assert.equal(C.analyze(a,b,a).windows[0].from,3);
  const many=make(data(1700).map(([x,y])=>[x,y,"same"]));
  const small=make(data(800).map(([x,y])=>[x,y,"same"]));
  assert.throws(()=>C.analyze(many,small,small),error("complex"));
});

test("weak and contradictory evidence does not manufacture an edit",()=>{
  const a=make(data(8));
  const b=make(data(3));
  assert.throws(()=>C.analyze(a,b,a),error("few"));
  const onlyOne=C.track(C.conform(a,[[0,100],[200,770]]).text);
  assert.throws(()=>C.analyze(a,onlyOne,a),error("support"));
  const x=structuredClone(short);
  x.cues[0].start++;
  assert.throws(()=>C.analyze(full,x,third),error("edges"));
  const y=structuredClone(short);
  y.cues[2].body="Another line";
  assert.throws(()=>C.analyze(full,y,third),error("unmatched"));
  y.cues[2].body=short.cues[2].body;
  y.cues[2].end++;
  assert.throws(()=>C.analyze(full,y,third),error("unmatched"));
  const overlap=make([[0,5],[3,6],[7,10],[20,40]]);
  assert.throws(()=>C.analyze(overlap,overlap,a),error("order"));
  assert.doesNotThrow(()=>C.analyze(full,short,overlap));
});

test("matching collapses whitespace and canonically equivalent characters, preserving target strings",()=>{
  const a=structuredClone(full),b=structuredClone(short);
  a.cues[1].body="Cafe\u0301\n  blue"; b.cues[1].body="Café blue";
  assert.deepEqual(C.analyze(a,b,third),report);
  assert.ok(C.conform(a,C.choose(report,"earliest")).text.includes("Cafe\u0301\n  blue"));
  b.cues[1].body="CAFÉ blue";
  assert.throws(()=>C.analyze(a,b,third),error("unmatched"));
});

test("LosslessCut seconds, marker rows, tags, quotes, millisecond rounding and units",()=>{
  const known=C.edits(file("segments.csv"),"seconds");
  assert.deepEqual(known,{items:[[0,6000],[16000,31500]],markers:1});
  const csv='\ufeffStart,End,Name,Tag\r\n,5.1235,"One,\r\ntwo","""TEST"""\r\n2,undefined,p,tag\r\n9.0001,12.0005,x,y\r\n';
  const selection=C.edits(csv,"seconds");
  assert.deepEqual(selection,{items:[[0,5124],[9000,12001]],markers:1});
  assert.deepEqual(C.edits("0,1,\n1,2,\n","seconds").items,[[0,1000],[1000,2000]]);
  assert.deepEqual(C.edits(C.secondsCsv(selection.items),"seconds").items,selection.items);
  assert.deepEqual(C.edits(C.csv(selection.items)).items,selection.items);
  assert.deepEqual(C.edits('out_ms,tag,in_ms\n1200,"a,b",400').items,[[400,1200]]);
  assert.throws(()=>C.edits(file("segments.csv")),error("units"));
  assert.throws(()=>C.edits(file("early.csv"),"seconds"),error("csv"));
  for (const bad of ["1,0,","1,1.0001,","5,4,x","1,2,A\n9,","00:01,2,","1e2,103,",
      '0,1,"unclosed','1,2,"foo"x','1,2,a"b','0,undefined,x'])
    assert.throws(()=>C.edits(bad,"seconds"),error("csv"));
  assert.throws(()=>C.edits("1,,label","seconds"),error("emptyCSV"));
  for (const bad of ["in_ms,out_ms,in_ms\n0,1,2","start,end\n1,2"])
    assert.throws(()=>C.edits(bad),error("units"));
  for (const bad of ["-1,1","0.5,1","1,2,3","1,","0,40000000000"])
    assert.throws(()=>C.edits("in_ms,out_ms\n"+bad),error("csv"));
});

test("standalone WebVTT keeps cue settings, regions and labels, excluding NOTE blocks",()=>{
  const raw="WEBVTT Sample\n\nREGION\nid:one\n\nNOTE annotation\n\nvoice-1\n00:00.500 --> 00:04.000 line:50%\n<v Ada>Hi\n\n00:04.000 --> 00:05.000\nBye";
  const source=C.track(raw);
  const out=C.conform(source,[[1000,2000],[3500,4500]]);
  assert.equal(out.ext,"vtt");
  assert.ok(out.text.includes("REGION\nid:one"));
  assert.ok(!out.text.includes("NOTE"));
  assert.equal(out.audit.output_cues,3);
  assert.deepEqual(out.audit.rows.map(r=>r.after),[[0,1000],[1000,1500],[1500,2000]]);
  assert.equal(out.text.split("line:50%").length,3);
  assert.equal(C.track(out.text).cues[1].label,"voice-1");
  assert.doesNotMatch(JSON.stringify(out.audit),/voice|line:|Hi|Ada|Sample|Bye/);
  assert.throws(()=>C.track(raw.replace("Hi","<00:01.000>Hi")),error("karaoke"));
  assert.throws(()=>C.track(raw.replace("Sample","\nX-TIMESTAMP-MAP=MPEGTS:0")),error("header"));
});
test("input validation, timing bounds and output limits",()=>{
  assert.throws(()=>C.track(""),error("empty"));
  assert.throws(()=>C.track("\0"),error("size"));
  assert.throws(()=>C.track("X".repeat(C.MAX+1)),error("size"));
  for (const s of ["1\n00:00:02,000 --> 00:00:01,000\nX","00:60:05,000 --> 00:61:00,000\nX",
                   "Foo\n00:00:00,000 --> 00:00:02,000\nTest",
                   "00:00:00,000 --> 00:00:01,000\nA\n2\n00:00:01,000 --> 00:00:02,000\nB"])
    assert.throws(()=>C.track(s),error("cue"));
  assert.throws(()=>C.track("1\n00:00:01,000 --> 00:00:02,000\nA\n\n".repeat(20001)),error("limit"));
  assert.throws(()=>C.conform(full,[]),error("segments"));
  assert.throws(()=>C.conform(full,[[0,C.LAST],[1,2]]),error("length"));
  assert.throws(()=>C.conform(full,[[0,1],[3,3]]),error("csv"));
  assert.throws(()=>C.conform(make(Array(101).fill([1,2])),Array(1000).fill([1,2])),error("pairs"));
  assert.throws(()=>C.conform(make([[1,2,"x".repeat(37000)]]),Array(1000).fill([1,2])),error("bytes"));
});

// Independent reference. Visit every integer tick rather than intersecting
// intervals or applying the production alignment algorithm.
function ticks(rows, t, width) {
  const visible=rows.map(()=>[[],[]]);
  rows.forEach(([a,b],i)=>{
    for (let v=a;v<b;v++) {
      if (v<t) visible[i][0].push(v);
      else if (v>=t+width) visible[i][1].push(v-width);
    }
  });
  return visible.map(pair=>pair.filter(x=>x.length).map(x=>[x[0],x.at(-1)+1]));
}
test("800 short timelines: all integer cuts and every affected target cue match exhaustive replay",()=>{
  const r=rng(1731);
  let tested=0;
  for(let v=0;v<800;v++) {
    const k=r(4), n=4+k, old=[];
    let clock=0;
    for(let i=0;i<n;i++){
      clock+=1+r(6);
      const end=clock+1+r(5);
      old.push([clock,end,String(i)]);
      clock=end;
    }
    const a=old[1][1], b=old[n-2][0];
    const lo=k ? a+r(old[2][0]-a+1) : a+r(b-a);
    const hi=k ? old[n-3][1]+r(b-old[n-3][1]+1) : lo+1+r(b-lo);
    const width=hi-lo;
    const expected=ticks(old,lo,width);
    const fresh=expected.flatMap((parts,j)=>parts.map(pair=>[...pair,old[j][2]]));
    const target=Array.from({length:9},()=>{const start=r(clock);return [start,start+1+r(clock-start)];});
    const choices=[];
    for(let t=0;t+width<=clock;t++){
      if (JSON.stringify(ticks(old,t,width))===JSON.stringify(expected)) choices.push(t);
      tested++;
    }
    const f=make(old),s=make(fresh),c=make(target);
    const actual=C.analyze(f,s,c);
    assert.equal(actual.windows.length,1);
    const w=actual.windows[0];
    assert.equal(w.duration,width);
    assert.deepEqual(Array.from({length:w.high-w.low+1},(_,i)=>w.low+i),choices);
    const cases=target.map(()=>new Set());
    for(const t of choices){
      const targetTicks=ticks(target,t,width);
      const result=C.conform(c,C.choose(actual,[t]));
      const bySource=target.map(()=>[]);
      for (const row of result.audit.rows) bySource[row.source_cue-1].push(row.after);
      assert.deepEqual(bySource,targetTicks);
      targetTicks.forEach((parts,i)=>cases[i].add(JSON.stringify(parts)));
    }
    const risk=cases.flatMap((x,i)=>x.size>1?[i+1]:[]);
    assert.deepEqual(actual.affected,risk,JSON.stringify({v,old,target,choices,width}));
  }
  assert.ok(tested>14000);
});

test("500 arbitrary keep lists: an independent nested loop checks repeats, ties and clipping",()=>{
  const r=rng(453);
  for(let n=0;n<500;n++) {
    const ranges=()=>Array.from({length:1+r(16)},()=>{const x=r(70);return [x,x+1+r(22)];});
    const cues=ranges(),segs=ranges(),want=[];
    let offset=0;
    for(let j=0;j<segs.length;j++){
      const [x,y]=segs[j], parts=[];
      for(let i=0;i<cues.length;i++){
        const [a,b]=cues[i];
        if(a>=y||b<=x)continue;
        const start=Math.max(x,a),end=Math.min(y,b);
        parts.push([start,end,i,offset+start-x,offset+end-x]);
      }
      parts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
      want.push(...parts.map(([a,b,i,start,end])=>[i+1,j+1,[a,b],[start,end]]));
      offset+=y-x;
    }
    const got=C.conform(make(cues),segs).audit;
    assert.equal(got.duration,offset);
    assert.deepEqual(got.rows.map(row=>[row.source_cue,row.edit,row.retained,row.after]),want);
  }
});

test("20,000 exact reference matches and ten thousand short keep ranges remain bounded",()=>{
  const f=make(data(20000));
  const s=C.analyze(f,f,f);
  assert.equal(s.removed,0);
  assert.deepEqual(s.affected,[]);
  const items=Array.from({length:10000},(_,i)=>[i*200,i*200+90]);
  const result=C.conform(f,items);
  assert.equal(result.audit.output_cues,10000);
  assert.equal(result.audit.duration,900000);
});

test("CLI returns review, exports the selected cuts and never leaks caption text in reports",()=>{
  const args=["examples/full.srt","examples/edited.srt","examples/translation.srt"];
  function run(code,...parts) {
    const proc=spawnSync(process.execPath,["cuts.cjs",...parts],{cwd:__dirname,encoding:"utf8",timeout:10000});
    assert.equal(proc.status,code,proc.stderr);
    if(code===2) assert.equal(proc.stdout,"");
    assert.doesNotMatch(proc.stderr,/字幕原文|valves|translation\.srt|阀门/);
    return proc.stdout;
  }
  assert.equal(run(1,...args,"--check"),file("report.json"));
  assert.deepEqual(JSON.parse(run(0,...args,"--end-ms","32000")).affected,[3,5]);
  assert.deepEqual(JSON.parse(run(0,args[0],args[1],args[0],"--check")).affected,[]);
  assert.equal(run(0,...args,"--pick","earliest","--format","keep"),file("early.csv"));
  assert.equal(run(0,...args,"--pick","8000","--format","track"),file("late.srt"));
  assert.equal(run(0,args[2],"--seconds","examples/segments.csv","--format","track"),file("early.srt"));
  assert.equal(run(0,args[2],"--keep","examples/early.csv","--format","seconds"),
    C.secondsCsv([[0,6000],[16000,31500]]));
  const raw=run(0,...args,"--format","audit","--pick","latest");
  assert.doesNotMatch(raw,/hold|valves|前面|松手|translation/);
  assert.deepEqual(JSON.parse(raw),C.conform(third,[[0,8000],[18000,31500]]).audit);
  for(const bad of [["--format","track"],["--format","track","--pick","9000"],
    ["--format","audit","--pick","-1"],["--pick","latest"],["--end-ms","31"],
    ["--format","none"],["--pick","x","--format","track"],["--check","--check"]])
    run(2,...args,...bad);
  run(2,args[2],"--keep","examples/segments.csv");
  run(2,args[2],"--seconds","examples/early.csv");
  run(2,args[2],"--seconds","examples/segments.csv","--check");
});

test("1,000 repeated-caption pairs match all legal ordered correspondences",()=>{
  const r=rng(113), keys=["OK","yes","again"];
  let ties=0,unique=0,weak=0;
  for (let n=0;n<1000;n++) {
    const a=Array.from({length:6+r(5)},()=>keys[r(keys.length)]);
    const picked=a.map((_,i)=>i).filter(i=>i===0||i===a.length-1||r(3)!==0);
    if (picked.length<4) { n--;continue; }
    const b=picked.map(i=>a[i]), matches=[];
    function find(i,indexes) {
      if (indexes.length===b.length-1) {
        matches.push([...indexes,a.length-1]);return;
      }
      for (let j=i;j<a.length-1;j++) if (a[j]===b[indexes.length]) find(j+1,[...indexes,j]);
    }
    find(1,[0]);
    const toTrack=words=>make(words.map((word,i)=>[i*2,i*2+1,word]));
    const x=toTrack(a),y=toTrack(b),run=()=>C.analyze(x,y,x);
    if(matches.length>1) {
      assert.throws(run,error("ambiguous"));
      ties++;
    } else {
      assert.deepEqual(matches,[picked]);
      const runs=[1];
      for (let i=1;i<picked.length;i++) {
        if (picked[i]!==picked[i-1]+1) runs.push(1);
        else runs[runs.length-1]++;
      }
      if (runs.includes(1)) {assert.throws(run,error("support"));weak++;}
      else {
        const report=run();
        assert.equal(report.windows.length,runs.length-1);
        for (const side of ["earliest","latest"]) {
          const result=C.conform(x,C.choose(report,side));
          assert.deepEqual(C.track(result.text).cues,y.cues);
        }
        unique++;
      }
    }
  }
  assert.ok(ties>50 && weak>50 && unique>50);
});

test("the downloadable page matches both implementations and the public examples",()=>{
  const run=spawnSync(process.execPath,["build.cjs","--check"],{cwd:__dirname,encoding:"utf8"});
  assert.equal(run.status,0,run.stderr);
  const html=fs.readFileSync(join(__dirname,"index.html"),"utf8");
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/media-src blob:/);
  assert.doesNotMatch(html,/<script\s+src|<iframe|<object\b/i);
});

test("audit-only mode covers identical edits without allocating a copy of the track",()=>{
  const keep=[[18000,24500],[0,7400],[1200,6100]];
  const withBody=C.conform(third,keep);
  const without=C.conform(third,keep,false);
  assert.deepEqual(without.audit,withBody.audit);
  assert.equal(without.text,null);
  assert.ok(withBody.text.includes("阀门"));
  assert.equal(withBody.audit.rows[0].source_cue,5);
  assert.deepEqual(C.edits(C.secondsCsv(keep),"seconds").items,keep);
});
