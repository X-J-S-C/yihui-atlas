# 意会图鉴 · Yihui Atlas（Hana App v2）

> 只可意会，现在也能言传。

面向视觉创作、动效镜头、光线构图、色彩材质、艺术工艺、排版设计、声音配乐、建筑空间、软件工程与 AI 协作的**纯离线**交互式专业术语图鉴（Hana v2 App，`manifestVersion: 2`）。

## 主要功能

- **440 个跨领域专业术语**：覆盖 16 个专业分类与私有词库，提供大白话解释、适用场景、隐性规范与可直接复用的提示词表达。
- **438 组离线参考图 + 16 组多帧序列图集**：全部参考图与多帧序列均打包在本地离线加载；另有 2 个词条（`dogfooding`、`snorricam`）按授权核验纪律保持 `withheld` 纯文字态，待核得合适开放素材后再补录。
- **60fps 交互式实时演示**：支持悬停/拖动进度观察动作与参数变化，自动适配系统「减少动态效果」设置与浅色/深色主题联动。
- **手动入口与选词篮**：完整保留顶栏 **「给 AI 读」手动按钮**（内置本地/网页双口令一键复制）与选词篮（多选词条一键复制或直发对话改写）。
- **按需工具与随包技能**：提供只读模型工具 `match_yihui_terms`（按大白话反查专业词），并随包附带单真源技能 `skills/yihui-atlas/`（宿主自动发现，卸载自动撤回）。

## 权限与隐私说明

本应用为**纯离线应用**，未声明任何外部网络权限（`network: null`），不向外部服务器上传用户输入或收藏数据。仅申请 3 项最小必要能力：

| 能力 ID | 用途说明 |
| --- | --- |
| `app/tools.expose-to-model` | 向当前对话模型按需暴露只读词库检索工具 `match_yihui_terms` |
| `app/session.start-turn` | 用户在选词篮主动点击「发给 AI 改写」时，将整理好的提示词发送到当前对话 |
| `app/ui.clipboard-write` | 用户主动点击复制术语、出处信息或「给 AI 读」口令时写入剪贴板 |

私有收藏与自定义词条仅保存在小花应用本地存储（`sdk.storage.global`）中。

## 兼容环境

- Hana v2 App 宿主（`minAppVersion: 1.0.11`）
- 纯离线运行，无需额外配置外部 API 或网络代理

## 参考图出处与第三方开源许可

- **参考图与多帧序列图集**：438 组离线参考图与 16 组多帧序列图集（均经来源与开放许可核验，来源覆盖 CC0 1.0 / Public Domain / CC BY 2.0–4.0 / MIT / Apache-2.0 及本项目自制离线渲染，不含 CC BY-SA 或非商用/禁止演绎条款）。每条词条的完整作者、作品名、原始出处链接与许可证均随词库记录于 `data/terms.json`，并可在详情页直接查看与复制出处。
- **开源动效与插值算法（内置于可视化构建产物）**：
  - `bezier-easing` v2.1.0（Copyright (c) 2014 Gaëtan Renaudeau，MIT License）
  - `d3-interpolate` v3.0.1（`basis.js`、`discrete.js`、`zoom.js`，Copyright 2010–2021 Mike Bostock，ISC License）
  - `d3-shape` v3.2.0（`monotone.js`，Copyright 2010–2022 Mike Bostock，ISC License）
  - `d3-ease` v3.0.1（`sin.js`，Copyright 2010–2021 Mike Bostock & Copyright 2001 Robert Penner，BSD-3-Clause License）
  - `flubber` v0.4.2（环形坐标插值与旋转对齐子集，Noah Veltman，MIT License）
- **Hana App SDK 第三方声明**：随包保留于 `sdk/THIRD_PARTY_NOTICES.txt` 与 `sdk/*.LEGAL.txt`。
