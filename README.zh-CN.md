# Subtitle Offset Studio

**前半段还是同步的，后半段字幕突然晚了十秒，应该从哪里改？** 用长短两版字幕查找删减位置，把时间变化用到译文上。也可以做整体平移、双点校速和分角色排练。

[试用剪辑后校时](https://damienharry.github.io/subtitle-offset-studio/#cuts) · [整体偏移和校速](https://damienharry.github.io/subtitle-offset-studio/) · [下载单文件](index.html) · [English](README.md)

[![原版 31.5 秒，短版 21.5 秒。最早和最晚切法都符合英文参考字幕，但第 3、5 条译文会受影响。](docs/cuts-zh.png)](https://damienharry.github.io/subtitle-offset-studio/#cuts)

## 哪些台词会受剪接位置影响

点「剪辑后校时」打开气球示例。[原版英文字幕](examples/full.srt)有 8 条，[短版](examples/edited.srt)剩 6 条。从原版删掉 10 秒后，切点落在第 6 至 8 秒之内都说得通。把这个范围应用到[中文版](examples/translation.srt)，会看到不同结果。

1. 选「最早」，从第 6 秒删到第 16 秒。第 3 条「先别松手。」被删掉。[还剩 6 条](examples/early.srt)。
2. 选「最晚」，从第 8 秒删到第 18 秒。第 3 条保留，第 5 条开头被截短。[还剩 7 条](examples/late.srt)。
3. 把起点改成 `7000` 毫秒，点「应用」，第 3 条会显示到 07.000。展开参考台词，查看被删段落前后的两句。
4. 可以打开本地剪辑版视频或音频，定位到剪接处或保留台词。用播放器试听，对照真实片源确认选定的切点，再保存字幕或剪辑清单。无需选定切点就能[导出候选范围](examples/report.json)。

浏览器只读取本地选择的文件。播放格式取决于浏览器。点「移除媒体」或「清空」会释放媒体链接。下方文字最多同时显示 4 条，每条最多 500 个字符。原生视频预览字幕每条也有同样的长度限制，超过 2 万条输出或约 400 万个生成字符时仅在下方显示。保存的字幕保留完整台词。

## 用自己的长短两版字幕

- 参考轨 A、B 用**相同语言**。C 轨可以是其他语言，时间应与原版 A 对齐。每条保留的参考台词文字和时长须一致。匹配时会合并空白并做 Unicode NFC 规范化。首尾台词都要保留，第一条起始时间相同。
- 两条参考轨须按时间排列，内部没有交叠，每个连续片段至少有两条匹配字幕。待处理的 C 轨允许交叠。若同一句话重复出现且有多种合法对应方式，页面会提示改用实际剪辑清单。
- 每次偏移跳变视为一段连续删减，允许删除整句和空白。若删去 D 毫秒，起点不得早于上一句结束，且至少在下一句开始前 D 毫秒。被删除的整句会进一步缩小范围。仅凭字幕无法确定精确剪切帧。
- 页面标出所有可能改变输出片段的译文。即使最早和最晚两种结果相同，中间的某个切点仍可能把同一句拆成两段。参考字幕被截断、台词改写、语速变化或新增镜头时，请优先用实际清单。

## 已有剪辑清单

切到[使用保留清单](https://damienharry.github.io/subtitle-offset-studio/#edits)。按 CSV 行序保留片段，支持重复播放和调序。区间含起点、不含终点。字幕跨越边界时，只保留落入各区间的部分。

- **毫秒**用 `in_ms,out_ms` 列，见[示例](examples/early.csv)。兼容 [Cutline Conform](https://github.com/DamienHarry/cutline-conform)、[CueHarbor](https://github.com/DamienHarry/cueharbor) 和[双语字幕工具](https://github.com/DamienHarry/bilingual-subtitle-weaver)的保留清单。
- **秒**适用于 [LosslessCut](https://github.com/mifi/lossless-cut) 的秒数 CSV。不要导入帧数或格式化时间码。小数四舍五入到毫秒，空白起点按零处理，缺结束时间的标记跳过并统计。忽略名称和标签。可以试试[含一处标记的清单](examples/segments.csv)。

推断删减时默认截止到原版或待处理轨中最后一条字幕的结束时间。若用于视频，请设置实际原片时长，把无字幕的片尾也算上。剪辑软件可能根据关键帧调整切点，应对照成片再确认。

## 整体偏移和双点校速

全程都慢 1.5 秒时，在整体偏移里输入 `-1.5`，把字幕提前。若偏差逐渐增大，在「双点校准」填写同两句台词在字幕和视频中的时间。

| 位置 | 字幕 | 视频 |
| --- | --- | --- |
| 较早 | 00:00:10.000 | 00:00:09.500 |
| 较晚 | 01:00:10.000 | 01:00:11.500 |

本例每小时多延后两秒。点「应用并预览」即可检查两端。需要按角色听唱段时可打开[戏曲排练台](https://damienharry.github.io/subtitle-offset-studio/rehearsal/)。

## 命令行

需要 Node.js 22 或 24，无需安装其他依赖。

```sh
node cuts.cjs examples/full.srt examples/edited.srt examples/translation.srt
node cuts.cjs examples/full.srt examples/edited.srt examples/translation.srt --pick 7000 --format track
node cuts.cjs examples/translation.srt --keep examples/early.csv --format audit
node cuts.cjs examples/translation.srt --seconds examples/segments.csv --format track
```

- 三轨默认输出 `report`，显示候选范围和受影响编号。加入 `--check`，若字幕会随选择变化则返回 1。输入错误返回 2。
- 推断结果可输出 `track`（字幕）、`keep`（毫秒清单）、`seconds`（秒数清单）或 `audit`（时间对照表）。候选范围不唯一时需指定 `--pick earliest`、`--pick latest` 或按顺序填写逗号分隔的起点毫秒数。`--end-ms 37000` 可把原片时长设为 37 秒。
- 已有清单时默认输出 `audit`。支持的 SRT 输入和 Cutline Conform 的时间对照表一致。报告不含台词和文件名，时间分布本身仍可能暴露片源。

## 范围与验证

剪辑校时支持 UTF-8 SRT 和独立 WebVTT。每份最多 6 MiB、2 万条字幕，保留区间最多 1 万个，每次最多处理 10 万次交叠，保留文本总量最多 32 MiB。重复内容使候选组合过多时会停止推断。导出 WebVTT 时略去 NOTE，保留标识、字幕设置和开头的 STYLE、REGION 区块。暂不支持外部时间映射或行内卡拉 OK 时间码。

运行 `node --test cuts.test.cjs timing.test.cjs`。其中 800 组短时间轴逐毫秒核对，1,000 组重复台词列举对应关系，500 组保留清单与独立算法对照。修改源文件后运行 `node build.cjs`，用 `node build.cjs --check` 验证。安装 Python Playwright 和 Chromium 后还可运行 `python browser_test.py`。

反馈时请使用最小的虚构字幕样例，不要附私人音视频或真实台词。

[MIT 许可证](LICENSE)
