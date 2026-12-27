# 刃月 · 月下对决（Moonblade）

浏览器刀剑对决游戏：八关剧情、训练模式、经典对决；难度五档；像素 / 3D 舞台（像素角色）双画面；8-bit 原创配乐。

- 像素（默认）：经典 2D 像素画面。
- 3D 舞台（像素角色）：手绘动漫风舞台 + 电影镜头 + 墨线特效（WebGL2 实时渲染），人物沿用像素版立绘、动作与刀光（2.5D 混合）。
- 打击感：顿帧 + 0.86× 节奏 + 镜头冲击/速度线/冲击星 + 重击慢镜。
- 配乐：全部 8-bit 原创芯片音乐（开始页/训练/战斗三档/胜负）。
- 最低配置按 NVIDIA CMP 30HX 实测：30HX 上 1256×708 与 1920×1080 均 150+ fps。

本轮（2026-12-28 凌晨）：3D 模式去掉 3D 人物，改用像素版人物与动作（复用 2D 模式整套像素战斗层），保留手绘 3D 舞台/镜头/特效。

- 线上地址：https://laznn.github.io/moonblade/ （自动进入初始页面）
- 游戏页面：https://laznn.github.io/moonblade/play/index.html
- 镜像（jsDelivr）：https://cdn.jsdelivr.net/gh/laznn/moonblade@main/play/index.html
- 源码：https://github.com/laznn/moonblade
- 详细说明见 [README-game.md](README-game.md)

操作：A/D 移动 · W 跳跃（×2 二段跳）· J 斩击 · K 格挡/弹反 · L 闪避（前 L 识破 / 后 L 后撤）· S 蓄力 · 空格 奥义 · Esc 暂停。
