"use strict";
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const read=file=>fs.readFileSync(path.join(__dirname,file),"utf8").replace(/\r\n/g,"\n");
const template=read("src/studio.in.html");
const mark=template.match(/<svg[\s\S]+?<\/svg>/)[0].replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
const demo=["full.srt","edited.srt","translation.srt","segments.csv"].map(name=>read("examples/"+name));
const code=[read("src/cuts.cjs"),"(() => {","const SAMPLE = "+JSON.stringify(demo).replace(/</g,"\\u003c")+";",
            read("src/desk.js"),read("src/player.js"),"language();route();","})();"].join("\n");
if (/<\/script/i.test(code)) throw Error("Unexpected script terminator");
const app=template.replace("ICON_DATA",()=>encodeURIComponent(mark))
                  .replace("/* EXTRA_CSS */",()=>read("src/desk.css"))
                  .replace("<!-- WORKBENCH -->",()=>read("src/desk.html"))
                  .replace("/* CUTS_CODE */",()=>code);
const scripts=Array.from(app.matchAll(/<script>([\s\S]*?)<\/script>/g), m=>m[1]);
if (scripts.length!==2) throw Error("Check HTML template.");
new vm.Script(scripts.join("\n"));
if (process.argv.length===2) fs.writeFileSync(path.join(__dirname,"index.html"),app);
else if (process.argv.length===3 && process.argv[2]==="--check") {
  if (read("index.html")!==app) throw Error("Rebuild with node build.cjs");
} else throw Error("Use node build.cjs [--check]");
console.log("index.html · "+Buffer.byteLength(app)+" bytes");
