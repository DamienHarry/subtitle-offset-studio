const {test}=require("node:test"), assert=require("node:assert/strict");
const {EXAMPLE,readCues,roleCues,cueSheet}=require("./cues.js");
test("role cards keep multiline singing and exact timecodes",()=>{
 const cues=readCues("\uFEFF"+EXAMPLE.replaceAll("\n","\r\n"));
 const dan=roleCues(cues,"旦");assert.equal(dan.length,2);assert.equal(dan[1].start,6000);
 assert.match(cueSheet(dan),/再把水袖轻抬/);assert.doesNotMatch(cueSheet(dan),/请再合一遍/);
});
test("unlabelled overlapping cues keep their own intervals",()=>{
 const cues=readCues("00:00:02,000 --> 00:00:04,000\n第二句\n\n00:00:01,000 --> 00:00:03,000\n第一句");
 assert.deepEqual(cues.map(x=>x.index),[2,1]);assert.equal(cues[0].role,"未分角色");
});
test("WebVTT voices share duet cues and metadata blocks are skipped",()=>{
 const input="WEBVTT\n\nNOTE rehearsal\n\nscene-a\n00:01.000 --> 00:04.500 align:start\n<v 旦>唱。</v>\n<v 生>应。</v>";
 const cues=readCues(input);assert.deepEqual(cues[0].roles,["旦","生"]);
 assert.equal(roleCues(cues,"生")[0].end,4500);assert.match(cues[0].words,/【旦】唱/);
});
test("invalid or reversed timecodes are rejected",()=>{
 for(const time of ["00:99:00,000","00:00:04,000"])assert.throws(()=>readCues(time+" --> 00:00:02,000\n唱词"));
});
