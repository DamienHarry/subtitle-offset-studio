# Subtitle Offset Studio

**The first half is in sync. The second half is ten seconds late. Where did the edit happen?** Compare full and shortened editions, see which translated lines depend on the cut, or correct a constant offset or timing drift. Runs locally on SRT and WebVTT.

[Try the cut finder](https://damienharry.github.io/subtitle-offset-studio/#cuts) · [Offset and drift](https://damienharry.github.io/subtitle-offset-studio/) · [简体中文](README.zh-CN.md) · [CLI](#command-line) · [Rehearsal desk](./rehearsal/)

[![The full track lasts 31.5 seconds, the short track lasts 21.5. Starting the ten-second deletion at 6 or 8 seconds produces different Chinese subtitles.](docs/cuts.png)](https://damienharry.github.io/subtitle-offset-studio/#cuts)

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Which lines depend on the edit?

In **After a cut**, open the balloon demo. The [full captions](examples/full.srt) and [short edition](examples/edited.srt) agree on every retained line. Ten seconds went missing somewhere between two phrases. There is no way to deduce a single exact video frame from this evidence.

1. Select **Earliest**. Removing 06–16 seconds drops line 3 of the [translation](examples/translation.srt). [Six lines remain.](examples/early.srt)
2. Select **Latest**. Cutting 08–18 seconds keeps line 3, but the beginning of line 5 gets clipped. [Seven lines remain.](examples/late.srt)
3. Enter `7000` ms and apply it. Line 3 now ends at 07.000. Check the retained lines next to the cut, or open your local copy of the edited video or audio and jump to a cue.
4. Confirm the chosen cuts against the actual edit to enable the subtitle and keep-list downloads. The [window report](examples/report.json) is available before choosing.

The player uses local object URLs. Media format support depends on your browser. Unload a file with **Unload media** or **Clear**. The text panel shows up to four active lines, at most 500 characters each. The optional native video caption track uses the same text limit and is omitted for more than 20,000 output cues or about 4 million generated characters. Downloaded tracks retain full dialogue.

## What the cut finder can establish

Use the **same language** for the two reference tracks. The third track can be in any language but must use the original edition's clock. Each retained reference cue needs the same duration and text, allowing whitespace and Unicode NFC normalization. First and last reference lines must survive, and the first line must start at the same time.

The tool matches all possible ordered correspondences. It requires two matching cues per continuous section, with no overlap in either reference. A shift in lag represents one continuous deletion of whole cues and silence. Ambiguous repeats, clipped reference lines, speed changes and contradictory edits can prevent a match. Use a known keep list in those cases. Insertions and replacement dialogue are outside this model.

If deletion length is D, its start must be after the preceding retained caption and at least D before the next. Any skipped captions narrow the interval further. The UI flags every target cue whose timed fragments can change inside the window, including cases where both end positions give the same output but a middle choice splits a line.

## Already have an edit list?

Choose [Use a keep list](https://damienharry.github.io/subtitle-offset-studio/#edits). Keep ranges follow CSV row order and may repeat. The start is inclusive and the end exclusive. A caption crossing a cut is clipped to each surviving piece.

- **Milliseconds** uses `in_ms,out_ms`, as in [this file](examples/early.csv). Works with [Cutline Conform](https://github.com/DamienHarry/cutline-conform), [CueHarbor](https://github.com/DamienHarry/cueharbor) and clip lists from [Bilingual Subtitle Weaver](https://github.com/DamienHarry/bilingual-subtitle-weaver).
- **Seconds** reads [LosslessCut](https://github.com/mifi/lossless-cut) CSV. Export seconds instead of frame counts or formatted timecodes. Times round to the nearest millisecond. Empty starts mean zero. Unfinished markers are skipped and counted. Names and tags are discarded. [Try a list with one marker.](examples/segments.csv)

For inferred cuts the default end is the last original or target cue end. Set the original duration when you need trailing silence in a keep list. A video editor may snap cuts to keyframes. Verify the rendered result.

## Command line

Node.js 22 or 24. No dependency install.

```sh
node cuts.cjs examples/full.srt examples/edited.srt examples/translation.srt
node cuts.cjs examples/full.srt examples/edited.srt examples/translation.srt --pick 7000 --format track
node cuts.cjs examples/translation.srt --keep examples/early.csv --format audit
node cuts.cjs examples/translation.srt --seconds examples/segments.csv --format track
```

- `--format report` lists the possible cuts, with positions and affected cue numbers. Add `--check` for exit 1 when timing depends on your choice. Invalid input or usage exits 2.
- For inferred `track`, `keep` (milliseconds), `seconds` or `audit` output, supply `--pick earliest`, `--pick latest` or one comma-separated start in milliseconds for each cut if any choice remains. Use `--end-ms 37000` to include silence after the example.
- A known list defaults to `audit`. This matches Cutline Conform’s timing map on supported SRT input. Timing reports omit text and names. Patterns can still identify the source.

The cut view accepts UTF-8 tracks up to 6 MiB and 20,000 cues each, 10,000 keep ranges, up to 100,000 overlap pairs per pass and 32 MiB of retained caption content. Large ambiguous alignments are stopped. In this view WebVTT NOTE blocks are omitted, while cue labels, settings and initial STYLE and REGION blocks survive. External timestamp maps and inline karaoke timestamps are rejected.

## Simple shift example

The built-in SRT starts at `00:00:00,500`. An offset of `+1.500` moves it to `00:00:02,000`. Use `-1.000` to see the first cue trimmed to zero. Preview shows how many cues were trimmed or dropped.

Supports UTF-8 SRT and WebVTT, multiline captions, cue identifiers, VTT positioning settings and NOTE/STYLE/REGION blocks. WebVTT karaoke timing tags are detected and rejected. The original file stays on disk.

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

## Development

Run `node --test cuts.test.cjs timing.test.cjs`. The tests enumerate possible cuts on 800 short timelines, compare 1,000 repeated-line matches and check 500 edit lists against a second implementation. Rebuild `index.html` with `node build.cjs` and verify it with `node build.cjs --check`. Optional UI checks use `python browser_test.py` with Playwright and Chromium installed. Set `TEST_ENGINE` to `firefox` or `webkit` for another browser.

For an issue, share minimal synthetic captions, expected timing and your browser. Keep private audio, subtitles and videos out of reports.

## License

[MIT](./LICENSE).
