# Claude 桌面端与 Claude Code 配置指南

意会图鉴的 `dist/server.cjs` 是标准 Node.js stdio MCP Server，同时提供：

- **`open_yihui_atlas`**：打开交互式图鉴界面（`ui://yihui-atlas/app.html`，`text/html;profile=mcp-app`）
- **`match_yihui_terms`**：按大白话或关键词检索本地 160 个术语，返回大白话、专业定义与参考表达

> 当前 Claude Desktop 已原生支持 MCP Apps 内嵌视图渲染；`v3.2.0` 已针对 Claude 桌面端完成原生视觉与交互适配，可直接在对话内展开 60fps 实时演示画布与术语卡片。

---

## 一、Claude Desktop（Claude 桌面端）

### 方式一：`.mcpb` 一键安装（推荐）

直接使用发行包 `release/yihui-atlas-claude-desktop-v3.2.0.mcpb`（可通过 `npm run pack` 生成）：

1. 打开 Claude Desktop，进入 **Settings → Extensions**（或直接双击 `.mcpb` 文件）。
2. 选择 `release/yihui-atlas-claude-desktop-v3.2.0.mcpb` 完成一键安装并启用。
3. 无需手动编辑配置文件，开箱即用。

### 方式二：手动挂载 `claude_desktop_config.json`

如需从源码构建并手动挂载：

```bash
npm ci
npm run build
```

确认 `dist/server.cjs` 与 `dist/app.html` 已生成后，打开 `claude_desktop_config.json`：

- **Windows**：`%APPDATA%\Claude\claude_desktop_config.json`
- **macOS**：`~/Library/Application Support/Claude/claude_desktop_config.json`

在 `mcpServers` 中加入（将路径替换为你的本地绝对路径）：

```json
{
  "mcpServers": {
    "yihui-atlas": {
      "command": "node",
      "args": [
        "/path/to/yihui-atlas/dist/server.cjs",
        "--data_dir=/path/to/yihui-atlas/data"
      ]
    }
  }
}
```

保存后完全退出并重启 Claude Desktop 即可生效。

---

## 二、Claude Code

仓库根目录已内置 Claude Code 插件元数据（`.claude-plugin/plugin.json`）与 MCP 配置（`.mcp.json`）。在完成 `npm ci && npm run build` 后，直接将本仓库作为 Claude Code 插件目录加载即可自动挂载 `yihui-atlas`。

---

## 常用问法

- 「调用 `match_yihui_terms`，帮我找 3 个适合做卡片滑入不僵硬的动效术语。」
- 「打开意会图鉴，帮我筛选光线分类。」
