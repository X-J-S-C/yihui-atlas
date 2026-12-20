# Claude 桌面端配置指南

意会图鉴的 `dist/server.cjs` 是标准 Node.js stdio MCP Server，同时提供：

- **`open_yihui_atlas`**：打开交互式图鉴界面（`ui://yihui-atlas/app.html`，`text/html;profile=mcp-app`）
- **`match_yihui_terms`**：按大白话或关键词检索本地 160 个术语，返回大白话、专业定义与参考表达

## 1. 先完成本地构建

```bash
npm ci
npm run build
```

确保 `dist/server.cjs` 与 `dist/app.html` 已生成。

## 2. 写入 Claude 桌面端配置

找到 `claude_desktop_config.json`：

- **Windows**：`%APPDATA%\Claude\claude_desktop_config.json`
- **macOS**：`~/Library/Application Support/Claude/claude_desktop_config.json`

在 `mcpServers` 中加入（把路径替换为你的本地绝对路径）：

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

保存后完全退出并重启 Claude 桌面端即可生效。

## 3. 常用问法

- 「调用 `match_yihui_terms`，帮我找 3 个适合做卡片滑入不僵硬的动效术语。」
- 「打开意会图鉴，帮我筛选光线分类。」

> 如果你的 Claude 桌面端版本暂未渲染 `mcp-app` 内嵌视图，查词工具 `match_yihui_terms` 仍可正常使用；也可以直接用浏览器打开本地 `dist/app.html` 离线浏览。
