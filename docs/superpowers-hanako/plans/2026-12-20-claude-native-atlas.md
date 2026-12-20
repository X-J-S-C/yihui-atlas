# Claude native atlas visual redesign Implementation Plan

> **For agentic workers:** 查看 available_skills 列表中的 superpowers-subagent-driven-development（推荐）或 superpowers-executing-plans 来逐任务实现此计划。步骤使用复选框（`- [ ]`）语法进行追踪。

**Goal:** 将 Yihui Atlas 的 Claude Desktop MCP App 视觉收敛到 Claude 原生克制风格，同时保持三端单源、160 词条、离线资源和现有交互不变。

**Architecture:** 继续使用 `src/app.html` 作为共享模板与样式源，使用 `src/adapters/mcp-app.js` 接收 MCP Apps host context 并写入语义化 `--atlas-*` 变量。业务状态和交互仍由 `src/ui/app-core.js` 管理，只增加最小宿主布局标识，避免复制页面或分叉词库。

**Tech Stack:** 原生 HTML/CSS/JavaScript、MCP Apps `@modelcontextprotocol/ext-apps`、Node.js 20+、esbuild、现有 Canvas visual modules。

---

### Task 1: Normalize host theme variables

**Files:**
- Modify: `src/adapters/mcp-app.js`
- Modify: `src/app.html:8-105`

- [ ] **Step 1: Add a single host-theme application boundary**

在 `src/adapters/mcp-app.js` 中新增 `applyAtlasHostTheme(ctx)`，职责只有三件事：设置 `data-color-scheme`、把 `ctx.styles.variables` 交给 MCP Apps 的变量应用函数、把 `ctx.styles.css.fonts` 交给字体应用函数。`applyMcpHostContext` 改为调用该边界，并保留现有 `onhostcontextchanged` 实时更新行为。

```js
function applyAtlasHostTheme(ctx) {
  if (!ctx) return;
  if (ctx.theme === 'dark' || ctx.theme === 'light') {
    applyDocumentTheme(ctx.theme);
    document.documentElement.dataset.colorScheme = ctx.theme;
    document.documentElement.style.colorScheme = ctx.theme;
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

function applyMcpHostContext(ctx) {
  applyAtlasHostTheme(ctx);
}
```

- [ ] **Step 2: Replace fixed MCP host palette with semantic mappings**

在 `src/app.html` 的 `.mcp-host` 变量块中，将默认视觉映射改为 Claude/MCP Apps 语义变量优先：背景使用 `--color-background-primary|secondary|tertiary`，文字使用 `--color-text-primary|secondary|tertiary`，边框使用 `--color-border-primary|secondary`，字体使用 `--font-sans`。`color-mix()` 只作为缺失变量时的 fallback，不能覆盖宿主已提供的变量。

- [ ] **Step 3: Verify the adapter still boots in offline mode**

Run: `node --check src/adapters/mcp-app.js`
Expected: exits 0 with no syntax error.

- [ ] **Step 4: Commit the theme boundary**

```bash
git add src/adapters/mcp-app.js src/app.html
git commit -m "refactor: normalize atlas host theme variables"
```

---

### Task 2: Apply Claude-native layout and surface hierarchy

**Files:**
- Modify: `src/app.html` topbar, layout, masthead, navigation, cards, drawer, basket styles

- [ ] **Step 1: Make all surfaces consume `--atlas-*` variables**

Remove component-level fixed background colors and replace them with `var(--atlas-bg)`, `var(--atlas-bg-elev)`, `var(--atlas-frame)`, and `var(--atlas-border)`. Keep `--atlas-*` as the only component-facing palette. Retain fallback colors only in the root variable declarations.

- [ ] **Step 2: Tighten the Claude Desktop top bar**

Change `.topbar` to a compact 52–56px rhythm with a quiet border and host surface. Keep search, feedback, favorites, and add-term actions, but reduce decorative padding and strong accent fills. Use `--atlas-text-1` for the primary action and `--atlas-accent` only for selected or feedback states.

- [ ] **Step 3: Compress the masthead without removing the brand**

Keep the existing slogan and statistics, but reduce vertical padding, title size, and seal prominence. Hide `.mast-quick` on narrow Claude panels instead of allowing it to push the first section below the fold. Preserve the existing category quick actions when enough width is available.

- [ ] **Step 4: Restyle navigation and term cards as flat native surfaces**

Use subtle selected fills, hairline borders, and no paper shadow for normal cards. Keep hover/selected states visible through `--atlas-frame-hover`, `--atlas-accent-soft`, and a 2px accent ring for selected terms. Preserve card aspect ratio and all image/Canvas fallback markup.

- [ ] **Step 5: Restyle drawer, basket, and feedback chrome**

Keep all existing DOM hooks and `data-*` attributes. Reduce drawer padding and shadow intensity, use host surfaces for drawer sections, and keep the basket as an in-flow elevated bar rather than a decorative paper panel. Preserve every existing button action and modal close path.

- [ ] **Step 6: Commit the visual hierarchy update**

```bash
git add src/app.html
git commit -m "style: align atlas surfaces with Claude desktop"
```

---

### Task 3: Add minimal desktop density marker without changing behavior

**Files:**
- Modify: `src/adapters/mcp-app.js`
- Modify: `src/ui/app-core.js` only if needed for a root class
- Modify: `src/app.html` responsive rules

- [ ] **Step 1: Add a root class only after MCP connection succeeds**

After `app.connect()` succeeds, add `mcp-host` and `claude-desktop-host` only when `getHostVersion().name` matches Claude. Do not change data loading, capabilities, or tool calls.

```js
if (/claude/i.test(hv?.name || '')) {
  detectedHost = 'Claude 桌面端';
  document.documentElement.classList.add('claude-desktop-host');
}
```

- [ ] **Step 2: Scope density adjustments to the marker**

Use `.claude-desktop-host` only for compact topbar, masthead, grid gap, and drawer spacing. Keep all other hosts on the existing shared spacing defaults and keep Hana-specific rules unchanged.

- [ ] **Step 3: Verify narrow layouts do not hide core actions**

Check that at widths below 760px the search field, favorite button, feedback button, category chips, term cards, drawer close button, and basket actions remain reachable. Only quick decorative actions may collapse.

- [ ] **Step 4: Commit the density marker**

```bash
git add src/adapters/mcp-app.js src/ui/app-core.js src/app.html
git commit -m "feat: add Claude desktop density profile"
```

---

### Task 4: Build and verify all preserved capabilities

**Files:**
- Modify: generated `dist/` and `hana-app/` outputs through the existing build only
- Test: existing build and verification commands

- [ ] **Step 1: Build the three shared outputs**

Run: `npm run build`
Expected: exits 0 and updates `dist/app.html`, `dist/server.cjs`, and the Hana synchronized assets without external network access.

- [ ] **Step 2: Run static integrity checks**

Run: `node --check src/adapters/mcp-app.js` and `node --check src/ui/app-core.js`
Expected: both exit 0.

- [ ] **Step 3: Verify preserved feature markers**

Run a repository search for `glossary_get_data`, `glossary_toggle_favorite`, `glossary_add_custom_term`, `glossary_delete_custom_term`, `mountVisual`, `basket`, and `feedback`. Expected: all existing hooks remain present; no MCP tool name or Canvas mount path is removed.

- [ ] **Step 4: Review the rendered result**

Open the generated Claude Desktop page and inspect light mode, dark mode, wide panel, narrow panel, a term detail drawer, a live demo term, a reference-image fallback, the selection basket, and the offline feedback modal. Fix any clipped text, low-contrast text, overlap, or unreachable action before finalizing.

- [ ] **Step 5: Commit generated outputs only if the build changed tracked artifacts**

```bash
git status --short
git add dist hana-app
git commit -m "build: refresh atlas desktop-native outputs"
```

If the build produces no tracked changes, do not create an empty commit.
