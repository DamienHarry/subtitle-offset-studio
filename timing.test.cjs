const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const html = readFileSync(join(__dirname,"index.html"),"utf8");
const code = html.slice(html.indexOf("function toMs("),html.indexOf("let result;",html.indexOf("function toMs(")));
const shift=new Function(code+"\nreturn shiftTrack;")();
test("linear drift applies at both cue boundaries",()=>{
 const src="1\n01:00:00,000 --> 01:00:03,600\n【旦·唱】一句。";
 assert.match(shift(src,1,2).text,/01:00:03,000 --> 01:00:06,602/);
 assert.match(shift(src,0).text,/01:00:00,000 --> 01:00:03,600/);
});
test("invalid drift is rejected and negative offsets trim the opening",()=>{
 const s="1\n00:00:00,500 --> 00:00:02,000\n字幕";
 assert.throws(()=>shift(s,0,601));assert.equal(shift(s,-1,0).trimmed,1);
});

const {fitClock,reportFor,measurement,stamp}=new Function(code+"\nreturn {fitClock,reportFor,measurement,stamp};")();
test("two observed moments pin an affine correction to millisecond precision",()=>{
  const fit=fitClock("00:00:10,000","9.5","01:00:10.000","3611.500");
  assert.equal(fit.drift,2);
  const source="1\n00:00:10,000 --> 00:00:14,000\nFirst\n\n2\n01:00:10,000 --> 01:00:12,000\nSecond";
  const result=shift(source,fit.seconds,fit.drift);
  assert.deepEqual(result.timing.map(r=>r.after[0]),[9500,3611500]);
  assert.match(result.text,/00:00:09,500/);
  assert.match(result.text,/01:00:11,500/);
  for(const invalid of ["","1e2","-3","00:60:00,500","0x20","NaN","1.2345"])assert.throws(()=>measurement(invalid));
  assert.throws(()=>fitClock(10,10,10,15),/increasing/);
  assert.throws(()=>fitClock(10,10,20,30),/exceeds/);
});
test("missing blank lines do not leave a timestamp embedded unchanged in the output",()=>{
  const src="1\n00:00:01,000 --> 00:00:02,000\nOne\n2\n00:00:03,000 --> 00:00:04,000\nTwo";
  assert.throws(()=>shift(src,1),/blank line/);
  assert.throws(()=>shift("WEBVTT\n00:00.000 --> 00:01.000\nOne\n\n00:01.000 --> 00:02.000\nTwo",1),/header/);
  assert.throws(()=>shift("WEBVTT\n\nNOTE example\n00:00.000 --> 00:01.000\n1\n\n00:01.000 --> 00:02.000\n2",1),/blank line/);
  assert.throws(()=>shift("WEBVTT\n\n00:00.000 --> 00:02.000\n<00:01.000>line",1),/karaoke/);
  assert.throws(()=>shift(src+"\0",1),/encoding/);
});
test("timing JSON omits caption text, metadata and cue identifiers",()=>{
  const track="WEBVTT PRIVATE\n\nNOTE PRIVATE_TAG\n\nPRIVATE_ID\n00:00.500 --> 00:02.000 align:start\nPRIVATE_BODY\n\n00:02.100 --> 00:08.000\nok";
  const result=shift(track,-3),report=reportFor(result);
  assert.equal(report.dropped,1);assert.equal(report.trimmed,1);
  assert.equal(report.timing[0].after,null);
  assert.deepEqual(report.timing[1].after,[0,5000]);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE|align|ok/);
  const keep=shift(track,0);
  assert.match(keep.text,/PRIVATE_ID\n00:00:00.500 --> 00:00:02.000 align:start\nPRIVATE_BODY/);
});
test("500 generated measurements preserve both anchors, duration and trim policies",()=>{
  let seed=128;
  const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  for(let k=0;k<500;k++){
    const s1=30000+rand(3500000),s2=s1+3600000+rand(7200000);
    const v1=s1+rand(20001)-10000,v2=s2+rand(20001)-10000;
    const f=fitClock(...[s1,v1,s2,v2].map(n=>stamp(n,true)));
    const track=[s1,s2].map((n,i)=>[i+1,stamp(n,false)+" --> "+stamp(n+1300,false),"x"].join("\n")).join("\n\n");
    const result=shift(track,f.seconds,f.drift);
    assert.deepEqual(result.timing.map(row=>row.after[0]),[v1,v2]);
    assert.ok(result.timing.every(r=>r.after[1]>r.after[0]));
    assert.equal(shift(track,-864000).dropped,2);
  }
});
