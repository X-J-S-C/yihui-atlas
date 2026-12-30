# 意会图鉴（yihui）离线命令行使用指南（面向 Shell 智能体）

`yihui` 是意会图鉴（Yihui Atlas）的可移植纯离线只读命令行入口，适用于任何具备 Shell 执行能力的智能体与终端环境。

## 核心约束与特性

- **纯离线、零外网**：不发起任何网络请求，不依赖外部云服务或付费接口。
- **复用真实 stdio MCP**：直接拉起本地已构建的 `dist/server.cjs`，通过标准 MCP JSON-RPC 2.0（stdio）调用 `match_yihui_terms` 与 `glossary_get_data`，绝不复制词库文件。
- **零运行时三方依赖**：仅依赖 Node.js 20+ 内置模块，无需安装额外 npm 运行时依赖，也无需全局安装。
- **只读零副作用**：所有查询命令不创建或修改 `state.json`，也不向 `--data-dir` 写盘。
- **干净 stdout 与 UTF-8**：
  - 成功（退出码 `0`）：结果写入 `stdout`（UTF-8），`stderr` 为空。
  - 失败（非 `0` 退出码）：错误信息写入 `stderr`，`stdout` 严格保持为空；传入 `--json` 时，`stderr` 输出稳定 JSON 错误对象。

## 运行方式

无需全局安装，任选以下方式之一（支持在任意外部工作目录 `cwd` 下运行）：

```bash
# 1. 直接通过 Node 运行入口脚本（跨平台推荐）
node <cli-dir>/bin/yihui.mjs search 画面往前推进 --json

# 2. Windows 便携命令封装
<cli-dir>\bin\yihui.cmd show whip-pan --json

# 3. POSIX (Linux / macOS / Git Bash) 便携命令封装
<cli-dir>/bin/yihui categories --non-empty --json

# 4. 在 deliverable 或合入后的包目录内通过 npm script 运行（不全局安装）
npm run --silent yihui -- search 甩镜转场 --json
```

> 若 CLI 未与 `dist/server.cjs` 相邻存放，可通过 `--bundle-dir <path>`、`--server <path>` 或环境变量 `YIHUI_BUNDLE_DIR` / `YIHUI_MCP_SERVER` 显式指向本地 bundle。

## 命令总览

### 1. `search <query...>`（别名：`match`, `find`）

调用真实 stdio MCP 工具 `match_yihui_terms`，支持中文术语名、英文名、大白话口语别名与标签匹配。

```bash
node <cli-dir>/bin/yihui.mjs search 甩镜转场 --json
node <cli-dir>/bin/yihui.mjs search 近快远慢 --category camera --limit 3 --json
node <cli-dir>/bin/yihui.mjs search 环境变量
```

选项：
- `-c, --category <id>`：按分类 ID 过滤（如 `camera`、`lighting`、`code`；非法分类将返回退出码 `2`）。
- `-n, --limit <1-15>`：最大返回条数（默认 `6`，范围 `1-15`，与 MCP 工具 schema 一致）。
- `--json`：输出稳定 JSON。

> 说明：检索命中 `0` 条属于正常查询结果，返回退出码 `0` 且 `data.count === 0`、`data.matches === []`。

### 2. `show <slug>`（别名：`get`, `term`）

通过 `glossary_get_data` 按精确 `slug` 获取单个词条的完整信息，包括大白话、专业定义、适用场景、参考提示词、关联词条、出处及参考图状态。

```bash
node <cli-dir>/bin/yihui.mjs show whip-pan --json
node <cli-dir>/bin/yihui.mjs show dolly-in-out --json
```

关于 `withheld`（暂缓展示参考图）词条：
- 词条文字释义完整保留，但 `refStatus` 为 `"withheld"`、`ref.available` 为 `false`、`ref.src` 为 `null`。
- CLI 不会伪造或泄露任何图片路径；文本模式会明确标注「暂缓展示（withheld，当前仅保留文字词条，不含参考图）」。

### 3. `list`（别名：`ls`）

列出词库条目，支持按分类、参考图状态与分页筛选。

```bash
node <cli-dir>/bin/yihui.mjs list --category camera --limit 5 --offset 0 --json
node <cli-dir>/bin/yihui.mjs list --status withheld --json
node <cli-dir>/bin/yihui.mjs list --status ok --category code
```

选项：
- `-c, --category <id>`：按分类 ID 过滤（或 `all`）。
- `--status <all|ok|withheld>`：按参考图状态过滤（默认 `all`）。
- `-n, --limit <n>`：返回条数上限（正整数）。
- `--offset <n>`：偏移量（非负整数，默认 `0`）。

### 4. `categories`（别名：`cats`）

获取全部分类分组及各分类实时词条统计（总词数、`ok` 数、`withheld` 数）。

```bash
node <cli-dir>/bin/yihui.mjs categories --json
node <cli-dir>/bin/yihui.mjs categories --non-empty --json
```

选项：
- `--non-empty`：仅显示词条数大于 `0` 的分类。

### 5. `help [command]` 与 `version`

```bash
node <cli-dir>/bin/yihui.mjs --help
node <cli-dir>/bin/yihui.mjs help search
node <cli-dir>/bin/yihui.mjs --version
node <cli-dir>/bin/yihui.mjs version --json
```

`help` 与 `version` 均在本地即时完成，不启动 MCP 子进程。

## 通用选项与环境变量

| 选项 | 对应环境变量 | 说明 |
| --- | --- | --- |
| `--json` | — | 输出稳定 JSON（Schema `1.0`） |
| `--timeout <ms>` | `YIHUI_TIMEOUT_MS` | MCP 调用总超时（`50`–`120000` ms，默认 `10000`），超时自动清理子进程 |
| `--bundle-dir <path>` | `YIHUI_BUNDLE_DIR` | 指定含 `dist/server.cjs` 与 `data/terms.json` 的 bundle 根目录 |
| `--server <path>` | `YIHUI_MCP_SERVER` | 直接指定 stdio MCP 服务脚本路径 |
| `--data-dir <path>` | `YIHUI_DATA_DIR` | 传递给 `--data_dir` 以只读加载已有私有词库，绝不写盘 |

## 稳定 JSON 协议（`--json`）

### 成功响应（写入 `stdout`，退出码 `0`）

```json
{
  "ok": true,
  "schemaVersion": "1.0",
  "command": "search",
  "source": {
    "via": "mcp-stdio",
    "tool": "match_yihui_terms",
    "serverName": "yihui-atlas",
    "serverVersion": "3.2.0"
  },
  "data": {
    "query": "画面往前推进",
    "category": null,
    "limit": 6,
    "count": 1,
    "matches": [
      {
        "slug": "dolly-in-out",
        "zh": "推拉镜头",
        "en": "Dolly In/Out",
        "category": "camera",
        "aliases": ["镜头慢慢靠近", "拿着相机往后退", "画面往前推进", "走进看细节"],
        "tags": ["运镜", "距离"],
        "plain": "...",
        "definition": "...",
        "when": "...",
        "scene": "...",
        "prompt": null,
        "refStatus": "ok",
        "ref": {
          "status": "ok",
          "available": true,
          "src": "refs/dolly-in-out"
        },
        "isCustom": false
      }
    ]
  }
}
```

### 错误响应（写入 `stderr`，`stdout` 为空，非 `0` 退出码）

```json
{
  "ok": false,
  "schemaVersion": "1.0",
  "command": "show",
  "error": {
    "code": "NOT_FOUND",
    "exitCode": 3,
    "message": "未找到 slug 为「no-such-term」的词条。",
    "details": {
      "slug": "no-such-term",
      "suggestions": []
    }
  }
}
```

## 退出码契约

| 退出码 | 错误码 | 含义 | 智能体建议动作 |
| --- | --- | --- | --- |
| `0` | `OK` | 执行成功 | 解析 `stdout` |
| `2` | `INVALID_ARGUMENT` | 未知命令/选项、缺参、非法分类/slug/范围 | 按 `stderr` 提示修正参数后重试 |
| `3` | `NOT_FOUND` | `show <slug>` 未找到该词条 | 改用 `search` 或查看 `details.suggestions` |
| `4` | `BUNDLE_UNAVAILABLE` | 找不到 `dist/server.cjs` 或 `data/terms.json` | 检查是否已构建或传入 `--bundle-dir` |
| `5` | `MCP_TIMEOUT` | stdio MCP 超时，子进程已强制清理 | 适当增大 `--timeout` 或排查本地环境 |
| `6` | `MCP_ERROR` | stdio MCP 启动失败、异常退出或返回协议错误 | 读取 `stderr` 中的诊断信息 |

## 推荐智能体调用范式

1. **口语反查精确术语并改写提示词**：
   - 先执行 `yihui search "<用户大白话>" --limit 5 --json`
   - 选中最匹配条目的 `slug`，再执行 `yihui show <slug> --json` 读取 `definition`、`scene`、`related` 与 `refStatus`
2. **盘点分类与暂缓图例**：
   - 执行 `yihui categories --non-empty --json` 查看各领域覆盖
   - 执行 `yihui list --status withheld --json` 精确获取当前暂缓展示图例的文字词条清单
