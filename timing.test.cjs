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
