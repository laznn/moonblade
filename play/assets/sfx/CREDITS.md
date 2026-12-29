# 刃月 · 月下对决 — 音效素材来源与授权（v10 音效重做）

本目录（`assets/sfx/`）中的全部 252 个 WAV 音效与 `sfx-bank.js` 均为**本项目原创自制**，
由负责音效的 agent（sound）使用离线 DSP 脚本在本机生成，**未使用任何第三方录音、采样包或版权素材**。

## 授权

- 音效内容：**原创自制，CC0 / 公有领域**（可随本项目自由使用、修改、再分发）。
- 生成脚本位于 `C:\ProgramData\Yueyue\sfx\`（`dsp.py`、`elements.py`、`sounds_*.py`、`gen.py`、`make_bank.py`、`make_preview.py`、`audit.py`），可复现全部音频。
- 未包含任何旋律/音效的知名游戏、影视或商业素材的复刻；所有音高、节奏、音色均为原创设计。

## 素材来源核查（为何没有使用 OGA / plinkfx）

按契约要求核查了本机素材包，但在制作时均**不可用**，因此未采用任何第三方素材：

| 候选素材 | 状态（制作时） | 处理 |
| --- | --- | --- |
| `C:\ProgramData\Yueyue\sfxsrc\oga150.zip`（OpenGameArt「150 Combat Sound Effects」CC0，38,273,150 字节） | 交付时下载仍未完成（10.8 MB → 约 36 MB 增长中，未达 38.27 MB），`zipfile` 报 `BadZipFile`；`oga_parts`/`oga_parts2` 拼接后同样不是合法 zip | **未使用**（不等待、不依赖） |
| `C:\ProgramData\Yueyue\sfxsrc\plinkfx_full.zip`（plinkfx，CC0） | 4,055,040 字节，截断/非法 zip；`plinkfx-main` 内只有文档与品牌资源，无音频文件 | **未使用** |
| 外部网络 | 代理断开、速度极慢（仅 `api.github.com` 可通） | 按指示不依赖外部下载 |

`oga150.zip` 若在后续下载完整，可由 lead 决定是否在下一轮为 melee/ranged/magic 类补少量真实录音底；本轮交付版本**完全不含** OGA/plinkfx 素材，故无额外署名/许可义务。

## 自制方法简述

- 采样率 44.1 kHz / 16-bit / 单声道 PCM WAV；每键独立归一化，短时峰值 ≤ −1.0 dBFS；首尾 2–28 ms 淡入淡出。
- 全部声音由 numpy 离线合成：非谐模态金属（刀鸣/钢板/钟磬/锁链/玻璃）、带限锯齿/方波/FM 音色、多段扫频噪声（whoosh）、物理近似拨弦（弓弦/琴/木扣）、群体粒子（冰晶/火花/余烬/箭雨）、合成脉冲响应卷积混响、软饱和与瞬态整形。
- 每把武器 / 每个法阵 / 每个奥义都有独立配方（不同频段、瞬态、模态基频、元素层与节奏），不是同一个音效变调复用。
- 未使用旧 8-bit 合成器输出；旧合成音效仅保留在 `audio.js` 的 `_sfxSynth()` 中作为样本不可用时的回退。

## 文件说明

- `<key>.wav`：252 个独立音效（键名 = 文件名）。44.1 kHz / 16-bit / mono；总大小 13.73 MiB。
- `index.json`：键 → 文件名 + 轻量元数据（时长/峰值/RMS/分组/中文描述）。
- `sfx-bank.js`：**线上单请求加载用** —— `window.SFX_BANK = { "<key>": "data:audio/wav;base64,..." }`（18.31 MiB，完整包含全部 252 键；不含字面量 `assets/` 路径，便于单文件构建内联）。
- `CREDITS.md`：本文件。

## 试听与验证

- 试听页：`C:\ProgramData\Yueyue\sfx\preview.html`（内嵌 base64，双击即可播放）；工作区副本 `C:\Users\Administrator\Documents\deepseek-harness\default-workspace\sfx-preview.html`。
- 验证报告：`C:\ProgramData\Yueyue\sfx\REPORT.md`。

---

## 线上打包与压缩（v10 交付后补充）

- 线上使用 `sfx-bank.js`（`window.SFX_BANK = {key: dataURL}`，252 键）单请求加载；由 `C:\ProgramData\Yueyue\sfx\make_bank_m4a.cjs` 生成。
- 压缩链路：原始 `*.wav`（44.1 kHz / 16-bit / mono，13.73 MiB）→ ffmpeg `libfdk_aac` 96 kbps mono M4A（`m4a/`，2.28 MiB，252/252 在 Chromium 解码通过、首音无延迟）→ base64 写入 `sfx-bank.js`（3.05 MiB，gzip ≈ 2.04 MiB）。
- 3 个 AAC 解码后峰值略超 −1 dBFS 的键（`ult_raikiri`、`execute_hit`、`parry`）已预衰减 0.6 dB；解码后全库峰值 ≤ −1.1 dBFS。
- 原始 WAV（`*.wav`）、M4A（`m4a/`）、`index.json` 与 `sfx-bank.js` 均保留在 `assets/sfx/`；线上只上传 `sfx-bank.js` 与 CREDITS.md。
