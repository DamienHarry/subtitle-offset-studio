# Subtitle Offset Studio

Move an entire subtitle track earlier or later and preview the result before saving. 在本地批量平移 SRT 或 WebVTT 字幕，预览后导出。

[Open the live app](https://damienharry.github.io/subtitle-offset-studio/) · [Two-point calibration](#fit-two-measured-times) · [Rehearsal desk](./rehearsal/)

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Example

The built-in SRT starts at `00:00:00,500`. An offset of `+1.500` moves it to `00:00:02,000`. Use `-1.000` to see the first cue trimmed to zero. Preview shows how many cues were trimmed or dropped.

Supports UTF-8 SRT and WebVTT, multiline captions, cue identifiers, VTT positioning settings and NOTE/STYLE/REGION blocks. WebVTT karaoke timing tags are detected and rejected. The original file stays on disk.

## Contributing

If you find an edge case, open an issue with a small, non-sensitive input, the expected output, and the browser you used. Fixes and accessibility improvements are welcome.

## Correct a drifting recording

Set the constant offset at time zero, then enter additional seconds per elapsed hour. If captions are two seconds early after one hour, enter `2`. Both cue boundaries use the same time scale. The rehearsal example uses two original Chinese lines so you can check the late cue while preserving singer labels.

## Fit two measured times

If a recording drifts, match the same two spoken moments near the beginning and end of the video. Expand **Fit two measured times**, enter timestamps or seconds with up to three decimal places, then choose **Use measurements and preview**.

- **Early match.** Pair `00:00:10.000` in the subtitles with `00:00:09.500` in the video.
- **Late match.** Pair `01:00:10.000` in the subtitles with `01:00:11.500` in the video.

This example adds two seconds of delay per hour. The correction at time zero is about −0.505556 s. The tool computes one linear time scale and an intercept, then rounds each corrected boundary to milliseconds. It keeps retained cues at least one millisecond long. The fit assumes a single uninterrupted recording. For a cut or repeated scene, use [Cutline Conform](https://github.com/DamienHarry/cutline-conform).

Use **Timing JSON** to review each cue's input and output milliseconds. Removed cues have a null output. The report omits filenames, text and cue identifiers. Timing patterns can still be recognizable. When all cues disappear, the subtitle download is disabled and the report remains available.

UTF-8 file imports are limited to 6 MiB and 20,000 cues. Missing separators between timestamp blocks produce an error. The 48,000-character preview cap never truncates a saved track. Run `node --test timing.test.cjs` for parser tests and 500 generated calibration cases.

**双点校准**　把前后两句唱词在字幕和视频中的时间各填一次，点击「应用并预览」。可用秒数或完整时间码。时间报告不含字幕内容。多段剪辑造成的跳变应分段处理，单个线性校准无法修复。

## 戏曲排练台

[打开折子台](https://damienharry.github.io/subtitle-offset-studio/rehearsal/)。载入自己的本地音视频和 UTF-8 SRT 或 WebVTT。WebVTT 的 `<v 角色>` 声部标记也能识别；对唱可将多个角色逐行标在同一条字幕里。使用 `【旦·唱】`、`【生·白】` 等行首标签筛选角色，点击唱词从该句开始播放，勾选单句循环可反复练习。排练单导出保留原始时间码和换行。内置唱词为原创示例，媒体由使用者自行选择。

## License

[MIT](./LICENSE).
