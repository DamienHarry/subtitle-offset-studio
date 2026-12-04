# Subtitle Offset Studio

Move an entire subtitle track earlier or later and preview the result before saving. 在本地批量平移 SRT 或 WebVTT 字幕，预览后导出。

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Example

The built-in SRT starts at `00:00:00,500`. An offset of `+1.500` moves it to `00:00:02,000`. Use `-1.000` to see the first cue trimmed to zero. Preview shows how many cues were trimmed or dropped.

Supports UTF-8 SRT and WebVTT, multiline captions, cue identifiers, VTT positioning settings and NOTE/STYLE/REGION blocks. WebVTT karaoke timing tags are detected and rejected. The original file stays on disk.

## Contributing

If you find an edge case, open an issue with a small, non-sensitive input, the expected output, and the browser you used. Fixes and accessibility improvements are welcome.

## Correct a drifting recording

Set the constant offset at time zero, then enter additional seconds per elapsed hour. If captions are two seconds early after one hour, enter `2`. Both cue boundaries use the same time scale. The rehearsal example uses two original Chinese lines so you can check the late cue while preserving singer labels.

## 戏曲排练台

[打开折子台](https://damienharry.github.io/subtitle-offset-studio/rehearsal/)。载入自己的本地音视频和 UTF-8 SRT 或 WebVTT。WebVTT 的 `<v 角色>` 声部标记也能识别；对唱可将多个角色逐行标在同一条字幕里。使用 `【旦·唱】`、`【生·白】` 等行首标签筛选角色，点击唱词从该句开始播放，勾选单句循环可反复练习。排练单导出保留原始时间码和换行。内置唱词为原创示例，媒体由使用者自行选择。

## License

[MIT](./LICENSE).
