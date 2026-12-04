# Subtitle Offset Studio

Move an entire subtitle track earlier or later and preview the result before saving. 在本地批量平移 SRT 或 WebVTT 字幕，预览后导出。

## Try it

Download [index.html](./index.html) and open it in a modern browser. The application runs entirely on your device, with no install, account, API key, or build step.

## Example

The built-in SRT starts at `00:00:00,500`. An offset of `+1.500` moves it to `00:00:02,000`. Use `-1.000` to see the first cue trimmed to zero. Preview shows how many cues were trimmed or dropped.

Supports UTF-8 SRT and WebVTT, multiline captions, cue identifiers, VTT positioning settings and NOTE/STYLE/REGION blocks. WebVTT karaoke timing tags are detected and rejected. The original file stays on disk.

## Contributing

If you find an edge case, open an issue with a small, non-sensitive input, the expected output, and the browser you used. Fixes and accessibility improvements are welcome.

## License

[MIT](./LICENSE).
