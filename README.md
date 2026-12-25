# 银河里，给小周种一棵树

电影级宇宙旅行：深空远景 → 进入银河 → 贴旋臂穿行 → 金色丝带飞离 → 丝带盘旋成树 → 圣诞树环绕。Three.js / GLSL 构建。点击画面开始（音乐与动画共用同一时钟），支持拖动旋转、滚轮/双指缩放。

[在线预览](https://nottiaaa.github.io/christmas-for-xiaozhou/)（发布自 main 分支；本版本在 `v14-cinematic` 分支，验收后合并）

## V14 相对 V12.1 的改动

- **银河**：不规则（flocculent）旋臂、贴臂暗尘带、克制的 HII 区域；去除粉色斑块、圆形光晕与过曝核心；终章银河压暗，圣诞树成为唯一视觉主体。
- **深空**：远处 10 个星系复用与主银河**同一个完整 flocculent 旋涡着色器**（同样的旋臂、暗尘带、核球、HII 区），只通过随机种子、旋臂数（2/4）、旋臂缠绕度、色温 tint、核心尺度与倾角区分（部分接近侧视）；另有约 240 个微小未解析星系。不再是简化贴片，也不是 V13 那种完全相同的"贴纸"复制。
- **运镜**：移除跟随丝带时抖动的问题（改用弧长重采样切线与单一时钟平滑视线）；镜头绕行圣诞树，不再穿过树体；进入/离开银河改为平滑弧线；稳定上方向、无滚转、无急转。
- **音乐同步**：实测 Cornfield Chase 音频 RMS 包络，高潮（管风琴进入）在 **42.2–42.4 s**（+14 dB 跳变），取 **42.3 s**，替代原硬编码的 45 s。保留 `?climax=<秒>` 参数以便试听校准。
- **新运镜**：俯冲进银河外旋臂 → 沿同一条对数旋臂盘旋下沉约 1 圈（镜头始终对着核心）→ 到达核心 → 丝带从核心射出 → 沿途再**直穿另外两个星系** → 丝带抵达树底 → 高潮成树。
- **树**：树成之后出现暖色**树干**；并淡入「思涵！圣诞快乐！」与「Merry Christmas!」祝福文字。
- **界面**：移除全部装饰文字与多余按钮，仅保留小型音乐控制；点击画面开始音乐与动画。

## 开发

修改 `src/preview.js` 或 `src/shell.html`，运行 `node src/build.mjs` 重新生成根目录 `index.html`。GitHub Pages 从 main 根目录发布。需要联网加载 Three.js CDN（importmap 指向 jsdelivr）。

调试辅助：`?t=<秒>` 跳转到指定时刻静态渲染；`?dump=1` 输出相机轨迹/视线采样与着色器错误诊断到 `document.body.dataset.dump`；`?climax=<秒>` 覆盖高潮时间点。

## 验证记录（无头 Chrome 1280×800 渲染）

- 6 个关键帧（t = 0 / 4 / 7 / 11 / 18 / 32）全部正常渲染：WebGL 2 初始化成功、无着色器编译错误、无控制台报错、无过曝（饱和像素占比 ≈ 0，画面最大亮度受控）。
- 相机连续性数值检查（每 0.1 s 采样 32 s 全程）：最大路径转向 ≈ 190°/s（发生在俯冲进入银河的叙事性转向），最大视线转向 ≈ 175°/s；镜头距树轴最近 5.7 单位（树最大半径 2.7，不穿模）；无视线抖动。
- 移动端（<700px）自动降低粒子密度并提高相机距离。

## 已知限制

- **音乐授权未核实**：`Cornfield Chase.mp3` 为 Hans Zimmer《星际穿越》原声，项目按作者决定保留使用；如公开发布请自行确认授权或替换为合法曲目。
- 需要联网加载 Three.js CDN；无网络时显示提示。
- 无头环境下无法人眼审片；本版本的数值与结构验收已通过，最终构图请人工确认（见关键帧截图 `frames/key-*.png`）。
- 未使用任何真实天文影像，所有天体均为程序化生成，不涉及影像授权。

## 真实天文影像素材（背景/穿越星系）

均为 NASA/ESA/STScI 公有领域（Public domain）影像，下载自 Wikimedia Commons，文件名与出处见 `assets/SOURCES.json`。

- `gal-01.jpg` — File:Hubble2005-01-barred-spiral-galaxy-NGC1300.jpg · Public domain · NASA, ESA, and The Hubble Heritage Team STScI/AURA) · https://commons.wikimedia.org/wiki/File:Hubble2005-01-barred-spiral-galaxy-NGC1300.jpg
- `gal-02.jpg` — File:Messier83 - Heic1403a.jpg · Public domain · Credit: NASA, ESA, and the Hubble Heritage Team (STScI/AURA)

Acknowledgement: William Blair (Johns Hopkins University) · https://commons.wikimedia.org/wiki/File:Messier83_-_Heic1403a.jpg
- `gal-03.jpg` — File:NGC 2683 Spiral galaxy.jpg · Public domain · NASA · https://commons.wikimedia.org/wiki/File:NGC_2683_Spiral_galaxy.jpg
- `gal-04.jpg` — File:M104 ngc4594 sombrero galaxy hi-res.jpg · Public domain · NASA/ESA and The Hubble Heritage Team (STScI/AURA) · https://commons.wikimedia.org/wiki/File:M104_ngc4594_sombrero_galaxy_hi-res.jpg
- `gal-05.jpg` — File:Messier51 sRGB.jpg · Public domain · NASA and European Space Agency · https://commons.wikimedia.org/wiki/File:Messier51_sRGB.jpg
- `gal-08.jpg` — File:UGC 1810 and UGC 1813 in Arp 273 (captured by the Hubble Space Telescope).jpg · Public domain · NASA, ESA, and the Hubble Heritage Team (STScI/AURA) · https://commons.wikimedia.org/wiki/File:UGC_1810_and_UGC_1813_in_Arp_273_(captured_by_the_Hubble_Space_Telescope).jpg
- `gal-09.jpg` — File:Blackeyegalaxy.jpg · Public domain · NASA and The Hubble Heritage Team (AURA/STScI) · https://commons.wikimedia.org/wiki/File:Blackeyegalaxy.jpg
- `gal-10.jpg` — File:Stephan's Quintet Hubble 2009.full.jpg · Public domain · NASA, ESA, and the Hubble SM4 ERO Team · https://commons.wikimedia.org/wiki/File:Stephan%27s_Quintet_Hubble_2009.full.jpg
