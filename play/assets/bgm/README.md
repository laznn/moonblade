# BGM（Suno 生成 · 8-bit 循环）

来源：用户用 Suno 生成的 4 首 8-bit 曲（链接见 `src/meta.json`；原曲为解密后的 M4A，存 `src/`）。
每首按节拍/段落切成 **8 个十几秒的无缝循环**，映射到游戏 BGM 槽位；`bgm-bank.js` = `window.BGM_BANK={slot:dataURL}`，`m4a/` 为同内容单文件，`loops.json` 为切点参数（BPM/小节/起点/交叉淡化）。
- 音乐与切点分析：`C:\ProgramData\Yueyue\suno\analyze2.py`（波形/频谱/BPM/能量）；切片：`cut_bgm.py`；校验（BPM/节拍对齐/循环接缝/AAC 解码无间隙）：`test_loops.cjs`。
- 风格：纯 8-bit 芯片（方波主奏 + 三角波低音 + 噪声打击，无任何人声）；越往后 BPM/密度越高（110 → 148 → 188 → 196）；前 8 关偏"明快战斗"，后 8 关偏"急、密、压迫"。
- 旧 `audio.js` 里的原创 8-bit 合成曲**保留作兜底**：BGM bank 未加载/加载失败时照旧播放；`win`/`lose` 两个短乐句仍用原合成 jingle。

| 槽位 | 循环长度 | BPM | 来源曲/段落 | 听感 | 游戏用途 |
| --- | --- | --- | --- | --- | --- |
| menu | 17.431s | 110.15 | 曲1（142.8s）2.4–19.8s | 低重心、月夜、铺陈渐起 | 开始页 / 选关 / 主页 |
| training | 17.415s | 110.25 | 曲1 66.7–84.1s（间奏段） | 更轻更低、适合练招 | 训练模式 |
| field | 13.035s | 147.3 | 曲2（128.3s）14.0–27.1s | 明亮、密、推进感强 | 前 8 关 · 普通战斗 |
| tense | 13.026s | 147.4 | 曲2 102.3–115.3s | 更亮更急、镲片更密 | 前 8 关 · Boss 觉醒/残血 |
| final | 13.004s | 147.65 | 曲3（60s）6.3–19.3s | 低厚重、压迫感起 | 前 8 关 · 终焉 |
| sanzu | 15.327s | 187.9 | 曲4（60s）6.0–21.3s | 188 BPM、急密（后 8 关起点） | 后 8 关（9–12）· 普通战斗 |
| kurogane | 15.291s | 188.35 | 曲4 40.5–55.8s | 188 BPM、更亮更凶 | 后 8 关（9–12）· Boss 觉醒/残血 |
| kyuyu | 14.675s | 196.25 | 曲3 41.3–56.0s | 196 BPM、最快、终焉压迫 | 后 8 关（13–16）· 终焉（含第 16 关天照） |

原曲信息（`src/meta.json`）：
- [01] Game Blade 2D · https://suno.com/s/CROPdp7Jlem9inCw · encrypted-stream · 2502427B · tags: 8-bit game music, escalating urgency and pressure for increasingly difficult boss fights, tight looping pulse, very simple economical production, square-wave lead motifs, crunchy pulse bass and sparse chiptune percussion, instrumental.
- [02] Game Blade 2D · https://suno.com/s/IcxbuKmP1BdiZMK6 · encrypted-stream · 2204549B · tags: 8-bit chiptune boss battle music, instrumental, very simple and economical production, short looping phrase around ten seconds, brisk escalating pulse, square-wave lead, triangle bass, noise-channel percussion, tighter repeated arpeggios building pressure for a difficult fight.
- [03] Game Blade 2D · https://suno.com/s/F8CuzKYyeC0vfMtm · encrypted-stream · 1096438B · tags: 8bit game soundtrack, instrumental; economical, sparse waveforms and short loops; steady combat pulse rising from 148 to 196 BPM in later sections; brush-kit drums tapped on snare and ride, with a clipped bass line and two-jitter pulse square lead; tense, oppressive boss passages end in tightening loops.
- [04] Game Blade 2D · https://suno.com/s/Ksg5CXnhQXKaCTeJ · encrypted-stream · 1075348B · tags: 8bit game music; sparse, token-saving loops with occasional Japanese-inspired modal color; ten-second repeats at the listed BPMs, pace accelerating through later tracks; instrumental; square-wave lead, triangle bass, noise-channel percussion, and short harmonica-like synth fills that grow denser; tense, oppressive boss sections, with brief victory and defeat phrases.
