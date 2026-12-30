# Alma 宿主入口适配（已按本地官方文档交叉核对）

本适配器依据 Alma 官方内置技能文档（`bundled-skills/alma-guide/SKILL.md`、`bundled-skills/references/SKILL.md`、`bundled-skills/skill-hub/SKILL.md`、`bundled-skills/plugin-creator/SKILL.md`）核实编写，属于**纯增量方案**，不修改 `~/.config/alma/` 任何现有配置。

---

## 1. 文档化支持的入口能力（区分 `/` 主入口与 `@` 对象引用）

1. **主入口：Composer `/` 菜单直接选技能或快捷提示词（推荐）**
   - 文档依据：`alma-guide/SKILL.md`（Composer 节）记录：
     > 「`@` mentions files, `/` lists commands, prompts and skills (prompts are made in Settings › Prompts).」
   - 用户交互：在 Alma 聊天输入框（Composer）输入 `/` → 选择 `yihui-atlas` 技能（或自定义的意会图鉴 Prompt）→ 接着输入大白话需求。
2. **会话级 `Tools & Skills` 选择器**
   - 文档依据：`alma-guide/SKILL.md` 记录 Composer 底部提供 **Tools & Skills** 开关（支持 `Auto` 或单会话手动勾选启用）。
3. **辅助对象引用：`@` 双链提及 `skill` / `mcp` / `prompt` 等对象（区分「对象引用」与「实际调用」）**
   - 文档依据：`bundled-skills/references/SKILL.md`（`always-inject: true`）明确说明：Alma 中**任意对象**（`file`、`project`、`agent`、`skill`、`prompt`、`mcp`、`thread` 等）均拥有 `alma://kind/id` URI，可在 Composer 通过 `@` 提及为 `@[label](alma://kind/id)`（`alma-guide` 中的 `@ for files` 只是占位简述，**并非**排他限制）。
   - **对象引用 ≠ 自动执行调用**：
     - `@[yihui-atlas](alma://skill/yihui-atlas)` 只是在 `<referenced_objects>` 中注入一张 `kind: "skill"` 的**对象引用卡片（指针）**；按 `references/SKILL.md` 规定，模型收到后仍需通过 **Skill 工具按 `payload.name` 显式加载**技能才会进入实际执行。
     - 若用户 `@` 引用了 `alma://mcp/<srv>/<tool>`（例如意会图鉴 MCP 服务或 `match_yihui_terms`），卡片同样提供对象指针与 `payload.tools`，再由模型实际调用工具。
   - **入口分工结论**：面向「选中图鉴后直接输入大白话」的日常操作，**保留 `/` 菜单作为主入口**；`@` 提及 `skill` / `mcp` 对象作为**辅助对象引用入口**兼容处理。
4. **为什么不做重型 Alma JS 插件**
   - `plugin-creator/SKILL.md` 第一节明确建议：当需求核心是提示词规范、工作流引导或封装既有 CLI/脚本时，**应优先使用 Skill（`~/.config/alma/skills/<name>/SKILL.md`）**而非插件。因此交付轻量便携 Skill + 可选 Quick Prompt，完全零构建、零安装依赖。

---

## 2. 合法发现位置（三选一）

| 方案 | 目标位置 | 备注 |
|---|---|---|
| **方案 A（全局技能 · 推荐）** | `~/.config/alma/skills/yihui-atlas/` | Alma 原生全局技能目录，放入后下一轮对话生效；支持 `SKILL.md` 中的 `description-zh` 字段。 |
| **方案 B（跨宿主共享）** | `~/.agents/skills/yihui-atlas/`（并按 Alma 约定软链至 `~/.config/alma/skills/`） | 与多宿主共享单份技能目录（见 `skill-hub/SKILL.md`）。 |
| **方案 C（项目级技能）** | `<project>/.alma/skills/yihui-atlas/` 或 `<project>/.agents/skills/yihui-atlas/` | 仅对当前项目生效；同名冲突时 `.alma/skills/` 优先。 |

### 可选增强：Alma `Settings › Prompts` 快捷模板
- 如用户希望在未启用技能列表时也能按 `/` 立刻插入固定改写指令，可将同目录 [`quick-prompt.md`](./quick-prompt.md) 的正文复制到 Alma 的 **Settings › Prompts** 新建一条快捷提示词（建议触发名：`yihui-atlas`）。

### 底层检索通道配合（全链路零 shell 展开）
- **通道 1（MCP）**：若用户后续在 Alma **Settings › MCP servers** 接入了 `yihui-atlas` 本地 stdio 服务，则优先直调 `match_yihui_terms`。
- **通道 2（CLI 安全数据通道 / 直接 argv）**：若仅安装了本地 `yihui` 命令行，技能通过 Bash 经由**安全数据通道**调用 `safe_cli_search.mjs`，**严禁把不可信原文插值进 Bash 双引号**（避免第一层 shell 提前展开 `$()`、反引号、`$VAR`）：
  ```bash
  # Bash：单引号定界 heredoc（第一层零 shell 展开），内部 spawnSync(shell:false) 二次隔离
  node <skill_dir>/scripts/safe_cli_search.mjs --stdin <<'YIHUI_QUERY_EOF'
  侧光 三角
  YIHUI_QUERY_EOF
  ```
  或写入临时 UTF-8 文件后执行 `node <skill_dir>/scripts/safe_cli_search.mjs --query-file <tmp_path>`，或使用 `--stdin-json` / `--query-b64 <ascii_base64>`。
- **通道 3（均未接入）**：技能自动走优雅降级，如实告知未连接本地词库，绝不虚构命中结果。

---

## 3. 验收要点

- `SKILL.md` frontmatter 已提供 `name`、`description` 与 `description-zh`，区分 `/` 主入口与 `@` 对象引用。
- `safe_cli_search.mjs` 已覆盖 Bash / PowerShell 安全数据通道（`--stdin` / `--stdin-json` / `--query-file` / `--query-b64`）与缺 CLI（`ENOENT`）优雅降级。
- 放入 Alma 技能目录并在 Tools & Skills 启用后，即可在 Composer 中使用 `/` 或 `@` 引用。
