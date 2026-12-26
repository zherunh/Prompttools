# -*- coding: utf-8 -*-
"""Assemble Prompt Forge:
  - desktop/index.html : full desktop bundle (Tauri 2 shell, no build step needed)
  - web/index.html     : pure-static basic workbench (no AI / WebDAV / GitHub)
"""
import json, re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
css = (HERE / "styles.css").read_text(encoding="utf-8").strip()
shell_raw = (HERE / "shell.html").read_text(encoding="utf-8").strip()
app_desktop = (HERE / "app.js").read_text(encoding="utf-8").strip()
bridge = (HERE / "desktop-bridge.js").read_text(encoding="utf-8").strip()
app_web = (HERE / "app.web.js").read_text(encoding="utf-8").strip()
icons = json.loads((HERE / "icons.json").read_text(encoding="utf-8"))
icons_clean = {k: v for k, v in icons.items() if isinstance(v, str)}

favicon = (
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'%3E"
    "%3Crect width='34' height='34' rx='11' fill='%2314201D'/%3E"
    "%3Ccircle cx='11.6' cy='11.4' r='2.5' fill='%23F3F6F3'/%3E"
    "%3Ccircle cx='11.6' cy='21.8' r='2.5' fill='%23FF7D5E'/%3E"
    "%3Cpath d='M23.6 9.6c-2.4 0-3.8 1.5-3.8 3.6 0 2 1.3 3.2 3.2 3.2h.5c.9 0 1.5.5 1.5 1.3 0 1-.8 1.7-2.2 2.2' fill='none' stroke='%23F3F6F3' stroke-width='2.2' stroke-linecap='round'/%3E"
    "%3C/svg%3E"
)

def safe_js(s):
    return s.replace("</script>", "<\\/script>")

def page(shell, app, title, desc, extra_js=""):
    return f"""<!DOCTYPE html>
<html lang="zh-CN" data-theme="miui">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="icon" href="{favicon}">
<style>
{css}
</style>
</head>
<body>
{shell}
<script>window.ICONS = {json.dumps(icons_clean, ensure_ascii=False, separators=(',', ':'))};</script>
<script>
{safe_js(extra_js)}
</script>
<script>
{safe_js(app)}
</script>
</body>
</html>
"""

def strip_markers(s):
    s = re.sub(r"[ \t]*<!-- @web:remove -->.*?<!-- /web:remove -->[ \t]*\n?", "", s, flags=re.S)
    s = re.sub(r"<!-- @web:only -->(.*?)<!-- /web:only -->", r"\1", s, flags=re.S)
    s = re.sub(r"[ \t]*<!-- ?/?@web:(?:remove|only) ?-->[ \t]*\n?", "", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

# desktop shell keeps everything (drop marker comments only)
shell_desktop = re.sub(r"[ \t]*<!-- ?/?@web:(?:remove|only) ?-->[ \t]*\n?", "", shell_raw)
shell_desktop = re.sub(r"\n{3,}", "\n\n", shell_desktop).strip()

desktop_html = page(
    shell_desktop,
    bridge + "\n" + app_desktop,
    "提示词制造机 · Prompt Forge — 本地提示词工作台",
    "提示词制造机 Prompt Forge 桌面版：用「动作动词：补充内容;」组装提示词，不限条数，支持拖动排序、多选删除、快捷添加、分界线、AI 不改结构优化、GitHub 开源架构参考、WebDAV 增量同步、JSON 存档与 user/ 本地备份；Rust + Tauri 2 构建，简约统一界面。",
)
web_html = page(
    strip_markers(shell_raw),
    app_web,
    "提示词制造机 · Prompt Forge — 纯静态提示词工作台",
    "提示词制造机 Prompt Forge 网页版：纯静态基础工作台。用「动作动词：补充内容;」组装提示词，不限条数，支持拖动排序、多选删除、快捷添加、分界线、系统提示词设置、JSON 存档导入导出与本地自动保存。",
)

for rel, html in [("desktop/index.html", desktop_html), ("web/index.html", web_html)]:
    out = ROOT / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"built {rel} ({len(html.encode('utf-8'))/1024:.1f} KB) | icons={len(icons_clean)}")

# quick sanity: web should not retain advanced panels
for bad in ["panel-ai", "panel-github", "dav-card", "settings-pane\" data-settings-pane=\"api", "data-settings-tab=\"api", "setGithubToken"]:
    if bad in web_html:
        print("WARN web contains:", bad)
