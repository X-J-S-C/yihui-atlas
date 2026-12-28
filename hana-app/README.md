# 意会图鉴（Yihui Atlas）

一个词，顶一段话。面向视觉创作、动效镜头、声音设计、建筑空间、软件工程与 AI 协作的离线交互式专业术语图鉴（Hana v2 App，`manifestVersion: 2`）。

## 次级动作 · 3.1.11 后的本地修订

- Eadweard Muybridge（1830–1904），*Animal Locomotion*, Plate 44（*Man walking and taking off a hat*），1884–1886（1887 年出版），USC Libraries Special Collections / [Wikimedia Commons 原档](https://commons.wikimedia.org/wiki/File:Man_walking_and_taking_off_a_hat_(rbm-QP301M8-1887-044).jpg)，[Public Domain](https://creativecommons.org/publicdomain/mark/1.0/)。9628×7750 原档 SHA-1 与 Commons API 一致：`5bbda0ca4cd051e4b76330690cd39a50ba58e464`。封面裁去扫描黑边与底部校色条，保留 1887 原版 12 格全图与镌刻题名（`840×650` WebP），不带演示标记；图集 `data/frames/secondary-action.webp`（`1440×800`，6 列 × 2 行，每格 `240×400`）按真实地面线对齐，全程锁死机位，区分主动作（双腿稳步前行）与主动次级动作（行进中脱帽致意，非被动惯性）。
- 复用已核开源核心算法：[d3-interpolate 3.0.1 · basis.js](https://github.com/d3/d3-interpolate/blob/v3.0.1/src/basis.js)（ISC，计算草帽二维连续弧线与步幅锚点）、[d3-shape 3.2.0 · monotone.js](https://github.com/d3/d3-shape/blob/v3.2.0/src/curve/monotone.js)（ISC，绘制主/次双层单调三次 Hermite 曲线）与 [d3-ease 3.0.1 · sin.js](https://github.com/d3/d3-ease/blob/v3.0.1/src/sin.js)（BSD-3-Clause，微调步态节奏）。许可全文均保留于 `src/visuals/vendor/` 及小花构建产物。

## 挤压与拉伸 · 3.1.11 后的本地修订

- Weisensee P, Tian J, Miljkovic N, King W（2016），*Water droplet impact on elastic superhydrophobic surfaces*，*Scientific Reports*，DOI `10.1038/srep30328`，Supplementary Video S2，[Wikimedia Commons 原档](https://commons.wikimedia.org/wiki/File:Water-droplet-impact-on-elastic-superhydrophobic-surfaces-srep30328-s3.ogv)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0)。800×600 原片 SHA-1 与 Commons API 一致：`017a3187e4653a963841f75fe991743fcdf50dd4`；经由 Commons 480p WebM（640×480）在 0.00–5.85 秒等距提取 60 帧，排成 10 列 × 6 行图集 `data/frames/squash-and-stretch.webp`（`2400×1080`，每格 `240×180`），第 17 帧最扁瞬间另作无标记封面（`640×480` WebP）。机位全程静止，以逐像素背景差分实测全部 60 帧液滴宽高比（压扁 `1.87× / 0.19×` → 拉长 `0.83× / 2.04×`）。
- Mike Bostock，[d3-shape 3.2.0 · monotone.js](https://github.com/d3/d3-shape/blob/v3.2.0/src/curve/monotone.js)（ISC，npm SHA-1 `a1a839cbd9ba45f28674c69d7f855bcf91dfc6a5`）。`src/visuals/vendor/d3-monotone.js` 原实现未改并附 ISC 许可全文，以 Steffen 单调三次 Hermite 样条绘制横向宽 `W/D₀` 与纵向高 `H/D₀` 反相双曲线，无插值过冲；并复用 [bezier-easing 2.1.0](https://github.com/gre/bezier-easing/blob/v2.1.0/src/index.js)（MIT）控制触面压扁与弹起拉伸两段节奏。

## 预备动作 · 3.1.11 后的本地修订

- Eadweard Muybridge（1830–1904），*Animal Locomotion*, Plate 163（*Man in pelvis cloth jumping, standing broad jump*），1884–1886（1887 年出版），USC Libraries Special Collections / [Wikimedia Commons 原档](https://commons.wikimedia.org/wiki/File:Man_in_pelvis_cloth_jumping,_standing_broad_jump_(rbm-QP301M8-1887-163).jpg)，[Public Domain](https://creativecommons.org/publicdomain/mark/1.0/)。9559×7767 原档 SHA-1 与 Commons API 一致：`7aeeff544309240cf35b14fad4325b2cda43244f`。封面裁去扫描黑边与底部校色条，保留 1887 原版完整三行画格与镌刻题名（`840×764` WebP），不带演示标记；图集 `data/frames/anticipation.webp`（`1680×736`，6 列 × 2 行，每格 `280×368`）取前两行 12 帧侧视实拍并按真实地面线对齐。演示全程锁死机位，不以镜头运动冒充主体动作。
- Gaëtan Renaudeau，[bezier-easing 2.1.0](https://github.com/gre/bezier-easing/blob/v2.1.0/src/index.js)（MIT，npm SHA-1 `c04dfe8b926d6ecaca1813d69ff179b7c2025d86`）。`src/visuals/vendor/bezier-easing.js` 仅改为 ESM `export default` 并保留 MIT 许可全文，驱动预备蓄力减速停顿（F01→F04）、主动作爆发（F04→F08）与落地缓冲（F08→F12）三段时序重映射。
- Mike Bostock，[d3-interpolate 3.0.1 · basis.js](https://github.com/d3/d3-interpolate/blob/v3.0.1/src/basis.js)（ISC，npm SHA-1 `3c47aa5b32c5b3dfb56ef3fd4342078a632b400d`）。`src/visuals/vendor/d3-basis.js` 原实现未改并附 ISC 许可全文，对 Plate 163 实测的 12 帧双臂前后摆幅与肩高序列做三次 B 样条插值，在右侧绘出「后摆蓄力负区 → 前摆爆发正区」曲线。

## 卡点 · 3.1.11 后的本地修订

- 清代苏州彩色木版画[《石榴上的鳥兒》](https://www.clevelandart.org/art/2025.108)，1700–1750。馆方说明为署款 Ding Liangxian，未据此断定本人独作。The Cleveland Museum of Art, Purchase from the J. H. Wade Fund, 2025.108。[馆方 API](https://openaccess-api.clevelandart.org/api/artworks/679347) 标为 CC0。封面呈现全图，演示依次选取枝头、翅羽、鸟头和较宽的全鸟画面。无配乐，按 120 BPM 节拍线切镜，不做音频检测。
- Mike Bostock，[d3-interpolate 3.0.1](https://github.com/d3/d3-interpolate/tree/v3.0.1/src)，ISC。`discrete.js` 选择四段镜头，`zoom.js` 计算镜内位置与取景宽度。两份原实现不改，仅添加来源及许可头。素材裁切与节拍标记由图鉴编排。

## 形态补间 · 3.1.11 后的本地修订

- Paul Cézanne, *Three Pears*, 1878/1879，Collection of Mr. and Mrs. Paul Mellon，[NGA 136014](https://www.nga.gov/artworks/136014-three-pears)。[馆方捐赠的 Commons 图档](https://commons.wikimedia.org/wiki/File:Paul_C%C3%A9zanne,_Three_Pears,_1878-1879,_NGA_136014.jpg)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。与奇数构图共用同一幅作品，封面保留全画。
- [Flubber 0.4.2](https://github.com/veltman/flubber)，Noah Veltman，MIT。`src/visuals/vendor/flubber-rings.js` 提取 rotate 和 math 中的循环对齐及坐标插值，删去字符串输出与无需的预处理；保留许可全文。两只梨各取 19 个同向控制点，实时插值遮罩路径，原画不变形。

## 变速曲线 · 3.1.10 后的本地修订

- [Stock Footage - Time Lapse Blooming Flowers - Camera Two](https://archive.org/details/IMB_SF_C9)，Ivan Bridgewater，2006，[CC BY 2.5](https://creativecommons.org/licenses/by/2.5/)。作者请求不要单独转售素材。仅取花卉画面，无人像、无音频。对延时原片做裁切、取帧、变速和曲线叠加。原始下载 `IMB_SF_C9_512kb.mp4`，SHA-1 与[馆方文件表](https://archive.org/metadata/IMB_SF_C9)一致：`eb5d101cadb5a61045b426e9191ee91825de75a9`。
- 32–52 秒闭区间等距取 120 帧（最近帧，29.97 fps），每帧取左上 (10,32) 起 300×188 像素，按行排成 12 列 × 10 行 WebP；第 61 帧另作封面。4 秒演示以延时片为时间基准，1.25× 是相对两端放慢，仍快于原片播放。
- [D3 Ease v3.0.1 · sin.js](https://github.com/d3/d3-ease/blob/v3.0.1/src/sin.js)，Mike Bostock、Robert Penner，BSD-3-Clause。保留原文 sinOut、sinIn 及所需常量，删去 sinInOut；许可全文见 `src/visuals/vendor/d3-ease-sin.js` 及小花构建产物。两段各控制一半源时间，混合 25% 匀速进度以避免中点停帧。曲线显示连续时间映射的导数，取样按最近帧显示。

## 共享元素转场 · 3.1.10 后的本地修订

- 画作沿用下方夏尔丹馆藏，静物无人像。封面保留全画；画册三格取自同一幅作品。左格悬鱼在切页时保持可见，直至整幅画展开。
- 镜头使用 Mike Bostock 的 [d3-interpolate v3.0.1 · zoom.js](https://github.com/d3/d3-interpolate/blob/v3.0.1/src/zoom.js)（ISC）。原实现未改，版权与许可见 `src/visuals/vendor/d3-zoom-interpolator.js` 文件头。`motion_a.js` 将画册和展厅视口转换成相对悬鱼的坐标，由 `interpolateZoom` 计算取景中心及视宽，另编排裁切、背景和拖动时序。

## v3.1.10 动效演示（仅供本地验收）

- 补回 7 项，动效分类的 18 词都有演示。全库 440 词，350 条带图，90 条暂缓。未公开发行。
- 共享元素转场使用 Jean-Siméon Chardin 的 [Still Life with Herrings，约 1735 年](https://clevelandart.org/art/1974.1)，据克利夫兰艺术博物馆本地开放馆藏记录采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，WebP 转码，演示中缩放、移位。其余六项由本地程序独立绘制，卡点为无声节拍示意。
- 横向移动指针可查看动作各阶段。「减少动态效果」开启时默认静止，手动操作可更新帧。

## v3.1.9 取景与投影（仅供本地验收）

- 23 张旧图全部撤下。13 项使用独立程序帧，3 项换成有离线 CC0 馆藏记录的作品，7 项暂留文字。440 词，343 条带图，97 条暂缓。旧包和历史版本不能直接公开。
- 横移指针比较近景与远山的位移，或观察拱门变化时红球的直径。等距视角可比较两块红色立方体的边长。惯性滚动的速度曲线和列表位置由同一运动模型生成。
- 三分法、留白、低调布光分别使用克利夫兰艺术博物馆馆藏 [1944.92](https://clevelandart.org/art/1944.92)、[2025.110](https://clevelandart.org/art/2025.110)、[1980.6](https://clevelandart.org/art/1980.6)，详情页可复制作品信息和许可。

## v3.1.8 双层网格与本地出处（仅供本地验收）

- 10 个编程词条直接由本项目演示绘制。网格定位改为先选一格、再在放大图里细分，不显示模拟置信度。共 440 词，350 条带图，90 条暂缓。旧许可及历史包尚待复核，请勿再分发。
- 网格定位：[Agnolo Bronzino, Portrait of a Woman, c. 1550](https://clevelandart.org/art/1972.121)。封面：[佚名，Bird on Pomegranate，1700–1750](https://clevelandart.org/art/2025.108)。两件作品据克利夫兰艺术博物馆开放馆藏记录采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。图片均转为 WebP，封面裁切并使用 Noto Serif SC 排版，定位演示含局部放大与网格标注。

## v3.1.7 共享许可复核（仅供本地验收）

- 撤下 24 张 CC BY-SA、1 张 FAL 与 1 张标注 OFL 的旧图。22 项改用独立绘制的程序帧，框中框、借景、焦散光影、半侧光暂缓配图。440 词，350 条带图，90 条仅文字。其余素材及历史版本未完成权利审查，请勿再分发。
- 黄金螺旋改用对数曲线，视觉对齐按三角形外框校准；背压队列读数同步，示例评估的版本差值用百分点表示。高侧窗改用展厅剖面，字重和字宽是示意，不内置第三方字体。

## v3.1.6 截图与摄影素材复核（仅供本地验收）

- 旧版的 40 张文档截图及 5 张 Unsplash 配图均已撤下。8 个词条换用本地程序绘制的演示帧，其余 37 个保留文字。共 440 词，354 条带图，86 条暂缓配图。其余许可和旧包尚未审完，请勿公开分发。
- 缓入缓出和过冲回弹可横向移动指针查看曲线与位移；错峰演示改为四张唱片与对应时间条。行高、字距、滚动示例采用渡船主题，微交互开关从当前显示状态切换。

## v3.1.5 旧图来源复核（仅供本地验收）

- 32 张缺少许可记录的旧图中，5 张补入作品名、作者、来源、许可及改动说明；其余 27 张暂缓使用。另通过源码重渲染核对并登记「可撤销宽限期」。440 条文字均保留，391 条带图，49 条暂时只显示文字。
- 构建前核对参考图清单、文件、来源和许可字段。此检查只能发现登记错误；既有官方文档截图、其他第三方许可及历史版本仍待逐项复核，请勿再分发。

## v3.1.4 肖像与素材复核（本地验收）

- 头顶留空、视线留白、图底分离、焦点孤立改用克利夫兰艺术博物馆的四件 CC0 馆藏。旧版中 22 个含人物或授权不明的图例改为仅文字，保留检索、收藏、选词和释义。
- 作品许可不代表取得被摄者同意。近现代真人肖像必须有可核验且覆盖预期改编和公开分发的肖像授权。授权待核的图例不进入包内。其余素材仍需逐项审核，本包不能作为全库开源许可证明。

## v3.1.3 小花图像研习版

- 15 个构图词、15 个材质词采用摄影和馆藏原作，详情页可切换完整参考图和交互演示，展开「作品出处与许可」复制署名、出处与许可链接。
- 构图演示使用 [d3-interpolate 3.0.1 的 zoom 插值](https://github.com/d3/d3-interpolate/blob/v3.0.1/src/zoom.js)，ISC，Copyright 2010–2021 Mike Bostock。许可全文保留在 `ui/assets/yihui-visuals.js` 中。

## v3.1.2 小花本地修复版

- 按需启动时直接使用 `manifest.json` 中的检索工具声明，修复分类扩充后注册失败、侧栏初始化报 HTTP 500 的问题。
- 沿用 `glossary_state_v1` 保存收藏和私有词条，未新增权限。

## 核心特性

- **离线术语库**：覆盖光线、构图、色彩、材质、绘画、动画、镜头、声音、建筑、软件工程与 AI 协作等领域，支持自定义私有词条。
- **参考图与实时演示**：可在词条详情中切换参考图和 Canvas 动效。
- **大白话反查 + 选词篮直发改写**：不会专业术语时直接搜大白话别名，挑词加入选词篮，一键复制提示词或直接发给小花按专业词与隐性规范改写需求。
- **Agent 只读检索工具**：向模型暴露只读工具 `match_yihui_terms`，按需激活、零常驻占用。
- **100% 纯离线、零外网请求**：所有词库、参考图与实时演示引擎均内置打包，不声明任何 `allowedHosts`，无外部服务调用，无遥测上报。

## 权限与外部服务说明

| 声明能力 | 用途说明 |
| --- | --- |
| `app/tools.expose-to-model` | 注册只读工具 `match_yihui_terms`（`readOnly: true`），供 Agent 按大白话检索本地词库与 Prompt 模板 |
| `app/session.start-turn` | 支持在选词篮中点击「发给小花改写」时，把选中的专业术语与用户补充说明直接发送到当前对话 |
| `app/ui.clipboard-write` | 支持点击「复制术语」「复制 Prompt」「复制提示词」「复制口令」写入系统剪贴板 |

- **外部网络服务**：无（纯离线运行，未声明 `network.allowedHosts`）。
- **子进程 / 文件系统越界**：无（仅读取包内 `data/*.json` 并通过官方 `sdk.storage.global` 保存用户收藏与私有词条）。

## 第三方许可与素材归属

- 随包附带的 Hana App SDK 第三方许可声明位于 `sdk/THIRD_PARTY_NOTICES.txt` 与 `ui/assets/THIRD_PARTY_NOTICES.txt`。
- 内置参考图的作者、出处与许可信息（包括 Public Domain、CC 许可及官方文档教学截图等）均完整记录在 `data/terms.json` 各词条的 `ref` 元数据中。
