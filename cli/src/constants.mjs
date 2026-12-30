export const CLI_NAME = 'yihui';
export const CLI_VERSION = '3.2.0';
export const SCHEMA_VERSION = '1.0';
export const MCP_PROTOCOL_VERSION = '2025-11-25';

export const DEFAULT_TIMEOUT_MS = 10000;
export const MIN_TIMEOUT_MS = 50;
export const MAX_TIMEOUT_MS = 120000;

export const SEARCH_DEFAULT_LIMIT = 6;
export const SEARCH_MIN_LIMIT = 1;
export const SEARCH_MAX_LIMIT = 15;

export const EXIT_CODES = Object.freeze({
  OK: 0,
  INVALID_ARGUMENT: 2,
  NOT_FOUND: 3,
  BUNDLE_UNAVAILABLE: 4,
  MCP_TIMEOUT: 5,
  MCP_ERROR: 6,
});

export class CliError extends Error {
  constructor(code, exitCode, message, details = undefined) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.exitCode = exitCode;
    this.details = details;
  }
}

export const GENERAL_HELP_TEXT = `意会图鉴离线命令行工具（${CLI_NAME} v${CLI_VERSION}）
通过本地 stdio MCP 服务（dist/server.cjs）只读检索术语词库，零外网、不写盘、不复制词库。

用法：
  ${CLI_NAME} <command> [arguments] [options]

命令：
  search <query...>    按大白话、中文名、英文名、别名或标签匹配术语（调用 MCP match_yihui_terms）
  show <slug>          按 slug 查看单个词条完整详情（含参考图状态 ok / withheld）
  list                 列出词条，支持按分类、参考图状态与分页筛选
  categories           列出全部分类分组与各分类实时词条统计
  help [command]       显示总帮助或指定子命令帮助
  version              显示 CLI 版本、Node 版本与检测到的本地 bundle 信息

通用选项：
  --json               以稳定 JSON 格式输出到 stdout（出错时 JSON 错误写入 stderr，stdout 保持空白）
  --timeout <ms>       stdio MCP 调用总超时毫秒数（${MIN_TIMEOUT_MS}-${MAX_TIMEOUT_MS}，默认 ${DEFAULT_TIMEOUT_MS}，也可设 YIHUI_TIMEOUT_MS）
  --bundle-dir <path>  指定含 dist/server.cjs 与 data/terms.json 的 bundle 根目录（也可设 YIHUI_BUNDLE_DIR）
  --server <path>      指定 stdio MCP 服务脚本路径（也可设 YIHUI_MCP_SERVER）
  --data-dir <path>    指定只读数据目录传给 --data_dir（仅读取已有私有词/收藏，不创建或修改文件）
  -h, --help           显示帮助信息
  -v, --version        显示版本信息

退出码：
  0  成功
  2  参数或命令非法（INVALID_ARGUMENT）
  3  词条未找到（NOT_FOUND，例如 show 传入不存在的 slug）
  4  未找到可用的本地 MCP 服务或词库 bundle（BUNDLE_UNAVAILABLE）
  5  stdio MCP 调用超时并已清理子进程（MCP_TIMEOUT）
  6  stdio MCP 服务启动失败或协议/工具执行错误（MCP_ERROR）

示例：
  ${CLI_NAME} search 画面往前推进 --json
  ${CLI_NAME} search 甩镜转场 --category camera --limit 3
  ${CLI_NAME} show whip-pan --json
  ${CLI_NAME} show dolly-in-out --json
  ${CLI_NAME} list --category lighting --status ok --limit 10
  ${CLI_NAME} categories --non-empty --json
`;

export const COMMAND_HELP = Object.freeze({
  search: `用法：${CLI_NAME} search <query...> [options]
别名：match, find

说明：
  调用本地 stdio MCP 的 match_yihui_terms 工具，按大白话、中文、英文、别名或标签检索术语。

选项：
  -c, --category <id>  限定分类 ID（可先通过 "${CLI_NAME} categories" 查看全部合法 ID）
  -n, --limit <1-15>   最大返回条数（默认 ${SEARCH_DEFAULT_LIMIT}，范围 ${SEARCH_MIN_LIMIT}-${SEARCH_MAX_LIMIT}，与 MCP schema 一致）
  --json               输出稳定 JSON
  --timeout <ms>       MCP 超时毫秒数（默认 ${DEFAULT_TIMEOUT_MS}）
  --bundle-dir <path>  指定 bundle 根目录
  --server <path>      指定 MCP 服务路径
  --data-dir <path>    指定只读数据目录
`,
  show: `用法：${CLI_NAME} show <slug> [options]
别名：get, term

说明：
  通过本地 stdio MCP 的 glossary_get_data 获取权威词库并按精确 slug 返回词条完整信息。
  对于参考图暂缓展示（ref.status === "withheld"）的词条，将明确标注 withheld 且不伪造图片路径。

选项：
  --json               输出稳定 JSON
  --timeout <ms>       MCP 超时毫秒数（默认 ${DEFAULT_TIMEOUT_MS}）
  --bundle-dir <path>  指定 bundle 根目录
  --server <path>      指定 MCP 服务路径
  --data-dir <path>    指定只读数据目录
`,
  list: `用法：${CLI_NAME} list [options]
别名：ls

说明：
  通过本地 stdio MCP 的 glossary_get_data 列出词条，支持按分类、参考图状态与分页过滤。

选项：
  -c, --category <id>       按分类 ID 过滤（或 "all"）
  --status <all|ok|withheld> 按参考图状态过滤（默认 all）
  -n, --limit <n>           最多返回条数（正整数）
  --offset <n>              起始偏移量（非负整数，默认 0）
  --json                    输出稳定 JSON
  --timeout <ms>            MCP 超时毫秒数（默认 ${DEFAULT_TIMEOUT_MS}）
  --bundle-dir <path>       指定 bundle 根目录
  --server <path>           指定 MCP 服务路径
  --data-dir <path>         指定只读数据目录
`,
  categories: `用法：${CLI_NAME} categories [options]
别名：cats

说明：
  通过本地 stdio MCP 的 glossary_get_data 获取全部分类分组及各分类实时词条统计（总数 / ok / withheld）。

选项：
  --non-empty          仅展示词条数大于 0 的分类
  --json               输出稳定 JSON
  --timeout <ms>       MCP 超时毫秒数（默认 ${DEFAULT_TIMEOUT_MS}）
  --bundle-dir <path>  指定 bundle 根目录
  --server <path>      指定 MCP 服务路径
  --data-dir <path>    指定只读数据目录
`,
  help: `用法：${CLI_NAME} help [command]

说明：
  显示总帮助，或指定子命令（search / show / list / categories / version）的详细说明。
`,
  version: `用法：${CLI_NAME} version [--json]

说明：
  输出 CLI 版本、Schema 版本、Node.js 运行时版本，以及当前可发现的本地 bundle 路径与版本（不启动 MCP 子进程，不写盘）。
`,
});
