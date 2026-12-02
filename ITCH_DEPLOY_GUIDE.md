# itch.io HTML5 部署指南 · Color Link

本项目已针对 itch.io 静态 HTML5 托管完成适配：
- `vite.config.ts` 已启用 `base: './'` 相对路径，所有 JS/CSS、32 张像素头像和 3 首 MP3 BGM 均可直接在 itch.io 子路径 iframe 下加载。
- 已自动过滤未使用的聊天截图、冗余 WAV 源文件（15 MB）及原始草图，打包体积仅约 **2.6 MB**。
- 在 `*.itch.zone` / `*.itch.io` 域名下（且未配置 `VITE_WS_URL` 时），客户端自动进入安静的静态单机模式，不会在控制台刷 WebSocket 报错。

---

## 一、生成上传压缩包

在项目根目录执行：

```bash
npm run build:itch
```

执行完成后，直接上传生成的压缩包：

```
itch-dist/color-link-itch.zip
```

（压缩包根目录直接包含 `index.html`，符合 itch.io 规范。）

---

## 二、itch.io 项目页面推荐设置

在 itch.io 创建或编辑项目页面时，按以下项勾选即可获得最佳体验：

1. **Kind of project**：选择 `HTML`
2. **Uploads**：上传 `itch-dist/color-link-itch.zip`，并勾选 **This file will be played in the browser**
3. **Embed options**：
   - 选择 **Embed in page**
   - **Viewport dimensions**：建议 `1280` × `720`（或 `1280` × `800`）
   - 勾选 **Mobile friendly**（支持手机横竖屏游玩）
   - 勾选 **Fullscreen button**（允许一键全屏）
   - **SharedArrayBuffer support**：**无需勾选**（关闭即可，兼容性更好）

---

## 三、可选进阶功能

- **纯单机功能（默认开箱即用）**：故事模式 5 局 AI 博弈、本地双人对战、棋盘工坊、规则百科、全套像素头像预加载与 Web Audio 无缝循环 BGM 均可离线直接运行。
- **可选：启用排行榜与 Google 登录（Firebase）**：若希望在 itch.io 内正常使用 Firebase 账号与排行榜，请前往 Firebase Console → Authentication → Settings → **Authorized domains**，添加：
  - `html-classic.itch.zone`
  - `itch.io`
- **可选：启用实时联机对战**：itch.io 仅托管静态前端文件。如需在 itch.io 中开放联机大厅，请将 `server.ts` 部署到支持 WebSocket 的托管平台（如 Render / Railway / Fly.io / Cloud Run），并在打包前注入环境变量后重新打包：
  ```bash
  VITE_WS_URL="wss://你的后端域名/ws" npm run build:itch
  ```
