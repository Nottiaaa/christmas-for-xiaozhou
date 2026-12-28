<div align="center">

# 星河来信

*A Letter Across the Stars*

一场从银河深处启程、最终抵达圣诞树的 3D 宇宙旅程。

[**进入在线体验 →**](https://nottiaaa.github.io/christmas-for-xiaozhou/)

![Three.js](https://img.shields.io/badge/Three.js-0.180.0-black?style=flat-square&logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-f1e05a?style=flat-square&logo=javascript&logoColor=222)
![WebGL](https://img.shields.io/badge/WebGL-2-990000?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-GitHub%20Pages-222?style=flat-square&logo=githubpages&logoColor=white)

</div>

---

## ✨ 体验内容

| 场景 | 内容 |
| --- | --- |
| 🌌 银河启程 | 从星海出发，穿越旋臂、星系与星团 |
| 🌀 深空运镜 | 沿银河旋臂盘旋下沉，追随金色星光丝带 |
| 🎄 圣诞树生成 | 星光汇聚成树，并显现「小周」与节日祝福 |
| 🎵 音乐与动画 | 点击画面开始旅程，音乐与动画同步 |

**操作方式：** 点击画面开始；拖动旋转视角，滚轮或双指缩放。右下角按钮控制音乐。

## 🛠️ 技术

- **Three.js 0.180.0**：三维场景与粒子效果
- **JavaScript ES Modules**：动画、交互与场景逻辑
- **GLSL / WebGL 2**：自定义着色器与实时渲染
- **GitHub Pages**：静态页面部署
- **Google Fonts**：Long Cang、Caveat 手写字体

## 💻 本地运行

需要安装 Node.js。克隆仓库后执行：

```bash
git clone https://github.com/Nottiaaa/christmas-for-xiaozhou.git
cd christmas-for-xiaozhou
node src/build.mjs
```

生成的 `index.html` 可通过任意本地静态服务器访问。项目依赖网络加载 Three.js CDN。

## 📁 项目结构

```text
.
├── index.html          # 构建生成的页面
├── src/
│   ├── preview.js      # 场景、动画与交互逻辑
│   ├── shell.html      # 页面结构与样式
│   └── build.mjs       # 构建脚本
└── assets/
    └── fonts/          # 本地字体文件
```

## 🔧 调试参数

| 参数 | 用途 |
| --- | --- |
| `?t=<秒>` | 跳转到指定时间进行静态预览 |
| `?climax=<秒>` | 调整音乐高潮时间点 |
| `?dump=1` | 输出相机轨迹与着色器诊断信息 |

## 📝 说明

- 页面需要支持 **WebGL 2** 的浏览器，并保持网络连接以加载 Three.js。
- 移动端会自动调整粒子密度与相机距离；实际帧率取决于设备 GPU。
- 仓库中的 `Cornfield Chase.mp3` 涉及第三方音乐版权，公开传播前请确认授权。
- 字体：Long Cang 与 Caveat，采用 SIL Open Font License 1.1。
