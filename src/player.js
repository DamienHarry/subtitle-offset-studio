// A local object URL only. Do not derive a URL from a file name or a caption.
let captionNode=null,captionURL="",captionModel=null;
function releaseCaptions() {
  if(captionNode)captionNode.remove();
  if(captionURL)URL.revokeObjectURL(captionURL);
  captionNode=null;captionModel=null;captionURL="";
}
function mountCaptions() {
  if(player!==$("movie")||!active||mediaFailed)return;
  if(captionNode && active.now===captionModel) {
    captionNode.label=tr("Retimed","校时字幕");return;
  }
  releaseCaptions();
  const parts=["WEBVTT\n\n"];
  // Cap only the in-player text. The text panel and downloaded
  // time map still follow the complete list of selected outputs.
  let size=0;
  for(const row of active.now.audit.rows) {
    const body=active.target.cues[row.source_cue-1].body.slice(0,500)
      .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    size+=body.length+40;
    if(size>4000000 || parts.length>20000)return;
    parts.push(Cuts.msStamp(row.after[0])+" --> "+Cuts.msStamp(row.after[1])+"\n"+body+"\n\n");
  }
  if(parts.length===1)return;
  captionURL=URL.createObjectURL(new Blob(parts,{type:"text/vtt"}));
  captionNode=document.createElement("track");
  captionNode.kind="captions";
  captionNode.label=tr("Retimed","校时字幕");
  captionNode.srclang="und";
  captionNode.default=true;
  captionNode.src=captionURL;
  player.append(captionNode);
  captionNode.track.mode="showing";
  captionModel=active.now;
}
function detachMedia() {
  releaseCaptions();
  const old=player;
  player=null;
  if(old) {
    old.ontimeupdate=old.onloadedmetadata=old.onseeked=old.onerror=null;
    old.pause();
    old.removeAttribute("src");
    old.load();
    old.hidden=true;
  }
  if(mediaURL)URL.revokeObjectURL(mediaURL);
  mediaURL="";mediaFailed=false;
  $("watchStatus").textContent=$("watchText").textContent=$("watchTime").textContent="";
  $("watchPanel").hidden=true;
  $("toJoin").disabled=$("release").disabled=true;
}
function showFrame() {
  if(!player || mediaFailed || !active)return;
  const time=Math.round(player.currentTime*1000);
  $("watchTime").textContent=msec(time);
  const lines=[];
  // Output is ordered by start. Keep the review panel small on dense tracks.
  for(const row of active.now.audit.rows) {
    if(row.after[0]>time)break;
    if(time>=row.after[1])continue;
    if(lines.length===4){lines.push("…");break;}
    const text=active.target.cues[row.source_cue-1].body;
    lines.push(text.length>500?text.slice(0,500)+"…":text);
  }
  $("watchText").textContent=lines.join("\n")||"—";
}
function refreshMedia() {
  const status=$("watchStatus");
  status.classList.toggle("problem",mediaFailed);
  $("movie").setAttribute("aria-label",tr("Local edited video","本地剪辑版视频"));
  $("sound").setAttribute("aria-label",tr("Local edited audio","本地剪辑版音频"));
  $("watchPanel").hidden=!player||mediaFailed;
  $("release").disabled=!player;
  $("toJoin").hidden=!active?.report?.windows.length;
  const loaded=player && !mediaFailed && Number.isFinite(player.duration);
  $("toJoin").disabled=!loaded;
  if(mediaFailed) {
    status.textContent=tr("Cannot play this file. Choose another local audio or video format.",
      "当前浏览器无法播放该文件，请换用其他音视频格式。");
  } else if(loaded && active) {
    const ms=Math.round(player.duration*1000);
    status.textContent=tr("Media length ","媒体时长 ")+msec(ms)+
      (Math.abs(active.now.audit.duration-ms)>250 ? tr(" · Different from the timeline. Check cuts and trailing silence.",
        " · 与剪辑时间线长度不同，请核对切点与片尾留白。"):"");
  } else status.textContent=player?tr("Loading…","正在载入…"):"";
  mountCaptions();
  showFrame();
}
function seek(time) {
  if(!player||mediaFailed)return;
  $("listen").open=true;
  player.pause();
  if(!Number.isFinite(player.duration)||time>=player.duration*1000) {
    $("watchStatus").textContent=tr("This cue is outside the playable range.","此处超出可播放的时间范围。");
  } else {
    player.currentTime=time/1000;
    refreshMedia();
  }
  player.focus();
  $("listen").scrollIntoView({block:"nearest"});
}
$("attach").onclick=()=>$("mediaInput").click();
$("release").onclick=()=>{detachMedia();if(active){refreshMedia();cues();}};
$("listen").ontoggle=()=>{if(!$("listen").open && player)player.pause();};
$("mediaInput").onchange=e=>{
  const file=e.target.files[0];e.target.value="";
  if(!file||!active)return;
  detachMedia();
  player=$(file.type.startsWith("audio/")||/\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i.test(file.name)?"sound":"movie");
  mediaURL=URL.createObjectURL(file);
  player.hidden=false;
  player.ontimeupdate=player.onseeked=showFrame;
  player.onloadedmetadata=refreshMedia;
  player.onerror=()=>{mediaFailed=true;refreshMedia();if(active)cues();};
  player.src=mediaURL;
  refreshMedia();cues();
};
$("toJoin").onclick=()=>{
  if(!active?.report?.windows.length)return;
  const edge=active.now.ranges.slice(0,choice+1).reduce((total,[a,b])=>total+b-a,0);
  seek(edge);
};
window.addEventListener("pagehide",()=>{if(player)player.pause();});
