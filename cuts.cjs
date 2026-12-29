#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const Cuts = require("./src/cuts.cjs");

const usage = `Find a deletion using two same-language editions, then check a third track
  node cuts.cjs FULL.srt EDITED.srt TARGET.srt
  node cuts.cjs FULL.srt EDITED.srt TARGET.srt --pick earliest --format keep
  node cuts.cjs FULL.srt EDITED.srt TARGET.srt --pick 7000 --format track

Use a known list of kept ranges (in_ms,out_ms or LosslessCut seconds)
  node cuts.cjs TARGET.srt --keep edits.csv --format audit
  node cuts.cjs TARGET.srt --seconds segments.csv --format track

Options
  --format report | track | keep | seconds | audit
  --pick earliest | latest | one start in ms per cut, comma separated
  --end-ms N       Original endpoint including trailing silence
  --check          Exit 1 if an inferred boundary can affect a target cue
  --help           Print this help

Reports are the default for inferred cuts. Known lists default to audit.
Track output retains the target format. Keep and seconds output are CSV.
Use -- before filenames starting with a hyphen. Invalid input exits 2.
`;

function parse(argv) {
  const flags={},files=[];
  let positional=false;
  for (let i=0;i<argv.length;i++) {
    const word=argv[i];
    if (positional || !word.startsWith("-")) { files.push(word);continue; }
    if (word==="--") {positional=true;continue;}
    if (!["--format","--keep","--seconds","--pick","--end-ms","--check"].includes(word))
      throw Error("Unknown option. See --help.");
    if (Object.hasOwn(flags,word)) throw Error("Specify each option once.");
    if (word==="--check") flags[word]=true;
    else {
      const value=argv[++i];
      if (!value || value.startsWith("--")) throw Error("Missing value for "+word+".");
      flags[word]=value;
    }
  }
  if (flags["--keep"]&&flags["--seconds"]) throw Error("Choose one keep-list format.");
  const file=flags["--keep"]||flags["--seconds"];
  if (files.length!==(file?1:3)) throw Error("Pass three tracks or one track and a keep list. See --help.");
  const output=flags["--format"]||(file?"audit":"report");
  if (!["track","keep","seconds","audit","report"].includes(output)) throw Error("Unknown output format.");
  if (file && (flags["--pick"] || flags["--check"] || flags["--end-ms"] || output==="report"))
    throw Error("Use --pick, --end-ms, --check and report only with three tracks.");
  let end=flags["--end-ms"],pick=flags["--pick"];
  if (end && !/^\d{1,11}$/.test(end)) throw Error("Use integer milliseconds for --end-ms.");
  if (pick && output==="report") throw Error("Reports include every cut window. Omit --pick.");
  if (pick && !["earliest","latest"].includes(pick)) {
    if (pick.length>120000 || pick.split(",").some(x=>!/^\d{1,11}$/.test(x))) throw Error("Invalid millisecond list.");
    pick=pick.split(",").map(Number);
  }
  return {output,pick,end:end?Number(end):undefined,check:!!flags["--check"],
          file,seconds:!!flags["--seconds"],files};
}
function read(path,label) {
  try {
    const stat=fs.statSync(path);
    if (!stat.isFile() || stat.size>Cuts.MAX) throw Error();
    const bytes=fs.readFileSync(path);
    if (bytes.length>Cuts.MAX) throw Error();
    return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  } catch { throw Error(label+" requires a readable UTF-8 file up to 6 MiB."); }
}
function input(file,label) {
  const raw=read(file,label);
  try {return Cuts.track(raw);}
  catch (e) { throw Error(label+" · "+e.message); }
}
function json(data) {process.stdout.write(JSON.stringify(data)+"\n");}

function main(args) {
  if (args.length===1 && args[0]==="--help") {process.stdout.write(usage);return;}
  const {files,output,pick,end,check,file,seconds}=parse(args);
  const target=input(files.at(-1),"Target");
  let items;
  if (file) {
    const parsed=Cuts.edits(read(file,"CSV"),seconds?"seconds":"ms");
    if (parsed.markers) process.stderr.write("Skipped markers without end times · "+parsed.markers+"\n");
    items=parsed.items;
  } else {
    const full=input(files[0],"Full"), edited=input(files[1],"Edited");
    const report=Cuts.analyze(full,edited,target,end);
    if (check && report.affected.length) process.exitCode=1;
    if (output==="report") {json(report);return;}
    items=Cuts.choose(report,pick);
  }
  if (output==="keep" || output==="seconds") {
    process.stdout.write(output==="keep"?Cuts.csv(items):Cuts.secondsCsv(items));
    return;
  }
  const result=Cuts.conform(target,items);
  if (output==="audit") json(result.audit);
  else {
    if (!result.audit.output_cues) throw Error("No captions survive. Review the audit before saving.");
    process.stdout.write(result.text);
  }
}

try {main(process.argv.slice(2));}
catch (e) {process.stderr.write("Subtitle Offset Studio · "+e.message+"\n");process.exitCode=2;}
