<div align="center">

# 提示词制造机 · Prompt Forge

**把零散要求，铸成一条指令。** 用 `动作动词：补充内容;` 的固定句式，在安静的本地工作台里组装、校验、复制提示词。

[![Tauri](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-1.80%2B-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Web](https://img.shields.io/badge/Web-Static%20HTML-E34F26?logo=html5&logoColor=white)](web/index.html)
[![License](https://img.shields.io/github/license/zherunh/Prompttools)](LICENSE)
[![Release](https://img.shields.io/github/v/release/zherunh/Prompttools)](https://github.com/zherunh/Prompttools/releases)

[下载桌面版](https://github.com/zherunh/Prompttools/releases/latest) · [打开网页版](web/index.html) · [查看官网](website/index.html)

</div>

---

## ✨ 这是什么

Prompt Forge 是一个本地优先的提示词工作台。它不提供聊天框，只做一件事：让你把脑子里的多条要求，整理成一条结构稳定、可以直接交给 AI 的指令。

核心格式只有一条：

```text
动作动词：补充内容;
```

例如：

```text
更新：更新版本号为0.0.0;
修复：登录状态在刷新页面后丢失的问题;
优化：首屏在 1440px 与 390px 下的阅读节奏;
测试：为增量同步补充断网与冲突用例;
```

每条语句独立换行、半角分号收口；完整结果 = 系统提示词 + 空行 + 逐行指令。从 **v1.0.0** 起，子句数量不再设上限，并支持拖动排序、多选删除、快捷添加语句与可填写内容的分界线；**v1.0.1** 修复拖动并把任务条升级为随文本自动增高的多行输入，窗口缩放时保持三栏工作台架构。

## 📦 两个版本

| 版本 | 入口 | 能力 |
| --- | --- | --- |
| **桌面版（推荐）** | [Releases](https://github.com/zherunh/Prompttools/releases/latest) · `src-tauri/` | 完整工作台 + AI 不改结构优化 + GitHub 开源架构参考 + WebDAV 增量同步 + 根目录 `user/` 备份 + 一键清除本地数据 |
| **网页版** | [`web/index.html`](web/index.html) | 纯静态基础工作台：动词库、装配台、输出、JSON 存档、系统提示词设置、本地自动保存、清除本地数据；**不含 AI / WebDAV / GitHub** |
| **官网** | [`website/index.html`](website/index.html) | 产品介绍、格式契约、界面特性与下载入口 |

## 🚀 核心功能

- **分号句式，自动收口**：`动作动词：补充内容;`，每条语句独立换行，全角/半角标点自动校准。
- **不限条数**：移除了 24 条子句上限，长篇提示词也能一次装配。
- **拖动排序**：按住任意子句或分界线左侧的手柄拖动，即可移到列表中的任意位置（桌面版与网页版均已适配）；上移/下移按钮仍然保留。
- **长文本自适应行高**：任务条内容过长时自动换行并向下撑高，窗口宽度变化后重新适配，不再横向截断。
- **多选删除**：勾选一条或多条语句后可批量删除，顶部「全选」一键选中全部；取消选择不影响已有内容。
- **快捷添加语句**：装配台提供快捷添加栏，输入 `动词：内容` 回车即可新增；支持一次粘贴多行，遇到新动词会自动登记到自定义动词库；也能用 `分界线：小节标题` 或 `---` 快速插入分界线。
- **分界线**：提供「分界线」按钮插入，可在分界线上填写内容（可选）；输出为 `── 标题 ──`，空分界线输出为 `────────`，AI 优化时保持其位置不变。
- **固定高度结果区**：`COMPOSED RESULT` 采用固定高度，内容超出时在卡片内部滚动，不再把右侧流水线撑长。
- **动作动词库**：内置更新、修复、新增、功能、优化、测试、发布等 19 个预设动词，支持分类筛选、搜索与固定置顶。
- **自定义快捷动词**：最多 12 个，可选图标；展开表单在窄屏下不溢出。
- **系统提示词**：在设置页自定义，随结果一起复制，也可只复制句式；每个存档独立记忆，新建草稿、载入示例或导入存档都不会把自定义内容重置为默认值。
- **JSON 存档**：保存、加载、删除、导入/导出单个或全部存档；网页版本地保存，桌面版额外备份到根目录 `user/`。
- **AI 优化提示词（桌面版）**：接入任意 OpenAI 兼容接口，只改内容不改结构；分界线位置保持不变；返回后逐项校验，失败保留原稿，可撤销。
- **GitHub 架构参考（桌面版）**：按技术栈自动检索相关开源仓库，读取 README 摘要作为 AI 优化上下文（最多 3 个）。
- **WebDAV 增量同步（桌面版）**：`PROPFIND` 比对 ETag，只上传/下载变化文件；墓碑删除、`If-Match` 冲突合并、可开关自动同步与手动同步。
- **根目录 `user/` 备份（桌面版）**：保存存档或导出 JSON 时同步写入 `user/<id>.json`，可在存档页刷新、查看与一键恢复。
- **清除本地所有数据**：设置 → 系统提示词 → 本地数据 → 清除；桌面版会同时清空 `user/` 下的 JSON 备份。
- **统一简约界面**：MIUI 式清爽风格，去除新拟态主题；设置页右侧滚动条改为细滚动条；缩放窗口到最小尺寸时保持左动词库、中装配台、右输出流水线的三栏工作台架构。
- **Tauri 安全网络代理（桌面版）**：前端跨域请求经 Rust `proxy_request` 转发，避免 WebView CORS 限制。

## 🧱 技术栈与架构

```text
Prompttools/
├─ src/                    # 前端源码
│  ├─ shell.html           # 页面骨架；@web:remove 标记裁剪网页版高级面板
│  ├─ styles.css           # 统一简约界面 + 工作台交互样式
│  ├─ app.js               # 桌面版完整逻辑（AI / GitHub / WebDAV / user 备份）
│  ├─ app.web.js           # 网页版基础工作台逻辑（由桌面版裁剪派生）
│  ├─ desktop-bridge.js    # 把 window.fetch 桥接到 Tauri invoke('proxy_request')
│  ├─ icons.json           # 95 个内联 SVG 图标
│  └─ build.py             # 组装 desktop/index.html 与 web/index.html
├─ src-tauri/              # Rust + Tauri 2 桌面壳
│  ├─ Cargo.toml
│  ├─ tauri.conf.json      # frontendDist: ../desktop, withGlobalTauri: true
│  ├─ capabilities/default.json
│  ├─ icons/               # 应用图标（ico / png）
│  └─ src/
│     ├─ main.rs
│     └─ lib.rs            # proxy_request + user 备份命令
├─ desktop/index.html      # 构建产物：桌面版单文件前端
├─ web/index.html          # 构建产物：纯静态基础工作台
├─ website/index.html      # 官网
├─ user/                   # 桌面版运行时备份目录（*.json 不入库）
├─ shots/                  # 界面截图
├─ .github/workflows/release.yml
└─ LICENSE
```

- **桌面前端**：原生 HTML / CSS / JavaScript，无前端框架、无 Node 构建步骤。
- **桌面后端**：Rust + Tauri 2，提供原生窗口与以下命令：

| 命令 | 作用 |
| --- | --- |
| `proxy_request(method,url,headers,body)` | 转发 http/https 请求，返回 `{status,status_text,headers,body}` |
| `user_backup_dir()` | 返回根目录 `user/` 绝对路径 |
| `save_user_backup(fileName,content)` | 写入 `user/<fileName>`（仅允许 `.json`，防路径穿越） |
| `list_user_backups()` | 列出 `user/` 下的 JSON 文件 `{name,size,modified}` |
| `read_user_backup(fileName)` | 读取备份内容 |
| `delete_user_backup(fileName)` | 删除单个备份 |
| `clear_user_backups()` | 清空 `user/` 下全部 JSON 备份（保留 `.gitkeep`） |

### `user/` 根目录解析规则

1. 环境变量 `PROMPTTOOLS_ROOT` 存在时：`<PROMPTTOOLS_ROOT>/user`；
2. Debug 构建：项目根目录（`src-tauri` 的上一级）`/user`；
3. Release 构建：可执行文件所在目录 `/user`（例如 `D:\apps\PromptTools\user`）。

## 🖼 界面预览

| 桌面版 · 工作台 | 网页版 · 工作台 |
| --- | --- |
| ![桌面版工作台](shots/desktop-v1.png) | ![网页版工作台](shots/web-v1.png) |

| 设置页 · 系统提示词 / 本地数据 | 官网 |
| --- | --- |
| ![设置页](shots/web-settings-v1.png) | ![官网](shots/website-full.png) |

> 截图在 v1.0.0 调整后更新；v1.0.1 主要调整交互与自适应布局。

## 📥 下载与安装

前往 [GitHub Releases](https://github.com/zherunh/Prompttools/releases/latest) 下载最新 Windows 安装包：

```text
PromptTools_1.0.1_x64-setup.exe
```

- 平台：Windows 10/11 x64，WebView2（Windows 11 自带，Windows 10 安装器会提示安装）。
- 安装方式：NSIS 当前用户安装，无需管理员权限。
- 网页版无需安装：直接用浏览器打开 `web/index.html`，或部署到任意静态托管。

## 🛠 本地开发与构建

环境要求：

- Rust 1.80+（Windows 建议 MSVC 工具链）
- Tauri CLI 2.x：`cargo install tauri-cli --version "^2"` 或 `npx @tauri-apps/cli@latest`
- Python 3.9+（仅用于组装前端文件，无第三方依赖）

### 1. 组装前端

```bash
python src/build.py
# 生成 desktop/index.html（完整桌面版）与 web/index.html（纯静态网页版）
```

### 2. 运行桌面版

```bash
cd src-tauri
cargo tauri dev
# 或
npx @tauri-apps/cli@latest dev
```

### 3. 打包 Windows 安装包

```bash
npx @tauri-apps/cli@latest build --bundles nsis
# 产物：src-tauri/target/release/bundle/nsis/PromptTools_1.0.1_x64-setup.exe
```

### 4. 发布新版本

```bash
git tag v1.0.1
git push origin v1.0.1
```

推送 tag 后，GitHub Actions（`.github/workflows/release.yml`）会自动在 `windows-latest` 上构建 NSIS 安装包并创建 GitHub Release、上传安装包资产。

## 📐 数据与格式

### 子句与分界线

- 子句存储为 `{id, verb, content}`，输出为 `动词：内容;`。
- 分界线存储为 `{id, type:'divider', content}`；`content` 可留空。
- 导出时子句为 `{verb, content}`，分界线为 `{type:'divider', content}`；导入旧版本存档时自动兼容。
- 分界线的输出格式为：有内容时 `── 标题 ──`，无内容时 `────────`；不计入「有效子句」与「待补充」统计。

### 存档 JSON

导出的存档为 UTF-8 JSON，不包含 API Key、WebDAV 密码或 GitHub Token。桌面版 `user/` 中每个文件保存一份 `promptforge.archive.v1` 存档；`导出全部` 的库文件使用 `promptforge.library.v1`，可被「从 user 恢复存档」自动识别。

### AI 优化约束（桌面版）

请求发送前将结构与规则一并交给模型，要求只返回同构 JSON：系统提示词与 `blocks[{verb, content}]`。收到响应后校验：

1. 动词与内容结构完整；
2. 每条语句符合 `动词：内容;` 格式；
3. 校验失败不覆盖原稿；应用前自动备份旧稿，可一键撤销；
4. 分界线与自定义系统提示词在优化过程中保持各自位置和内容。

### WebDAV 同步策略（桌面版）

- 远端布局：`远端目录/docs/{存档id}.json`；
- 先 `PROPFIND` 获取目录 ETag，跳过未变化文件；
- 仅对新增/变化文件执行 `GET/PUT`；
- 删除使用 `deleted: true` 墓碑传播；
- 冲突按 `updatedAt` 较新者合并，写入带 `If-Match`；
- 支持关闭自动同步、保留手动同步。

## 🔒 隐私

- 网页版：全部数据只保存在当前浏览器 `localStorage`，无账号、无后端、无遥测。
- 桌面版：数据保存在本机 WebView `localStorage`，并备份到根目录 `user/`；只有在你主动配置并调用 AI、GitHub 或 WebDAV 时，相关数据才会发往对应服务。
- API Key、Token 与 WebDAV 密码不会写入导出的 JSON。

## 🤝 参与贡献

欢迎提 Issue 或 PR：

1. Fork 本仓库；
2. 新建分支：`git checkout -b feat/your-feature`；
3. 修改 `src/` 后运行 `python src/build.py` 重新生成 `desktop/` 与 `web/`；
4. 提交并推送，发起 Pull Request。

## 📄 许可证

[MIT](LICENSE) © 2026 forye / zherunh
