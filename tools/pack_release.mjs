#!/usr/bin/env node
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function assertExists(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Missing required build artifact: ${relPath}. Run "npm run build" first.`);
  }
  return abs;
}

function copyFileTo(srcAbs, destAbs) {
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.copyFileSync(srcAbs, destAbs);
}

function copyDirTo(srcAbs, destAbs) {
  if (!fs.existsSync(srcAbs)) return;
  fs.cpSync(srcAbs, destAbs, { recursive: true });
}

function copyWebpRefsTo(srcDirAbs, destDirAbs) {
  if (!fs.existsSync(srcDirAbs)) return 0;
  fs.mkdirSync(destDirAbs, { recursive: true });
  let count = 0;
  for (const file of fs.readdirSync(srcDirAbs).sort()) {
    if (!file.endsWith(".webp")) continue;
    fs.copyFileSync(path.join(srcDirAbs, file), path.join(destDirAbs, file));
    count++;
  }
  return count;
}

function collectFiles(dir, baseDir = dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, baseDir, out);
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      out.push({ fullPath, relPosix });
    }
  }
  return out;
}

function createZip(stageDir, outZipPath) {
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  if (fs.existsSync(outZipPath)) {
    fs.unlinkSync(outZipPath);
  }
  const files = collectFiles(stageDir);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { fullPath, relPosix } of files) {
    const nameBuf = Buffer.from(relPosix, "utf8");
    const raw = fs.readFileSync(fullPath);
    const compressed = deflateRawSync(raw);
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw) >>> 0;

    // Local file header (30 bytes + filename)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed: 2.0
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mod time
    lfh.writeUInt16LE(0x5421, 12); // mod date
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localParts.push(lfh, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(offset, 42); // local header offset

    centralParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outZipPath, Buffer.concat([...localParts, centralBuf, eocd]));
}

function sha256AndSize(filePath) {
  const buf = fs.readFileSync(filePath);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return { sha256, size: buf.length };
}

function loadIconDataUri() {
  const candidates = [
    path.join(ROOT, "assets", "icon-512.png"),
    path.join(ROOT, "assets", "icon.png"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return `data:image/png;base64,${fs.readFileSync(p).toString("base64")}`;
    }
  }
  const svgPath = path.join(ROOT, "hana-app", "assets", "icon.svg");
  if (fs.existsSync(svgPath)) {
    return `data:image/svg+xml;base64,${fs.readFileSync(svgPath).toString("base64")}`;
  }
  return "";
}

function main() {
  const pkg = readJson(path.join(ROOT, "package.json"));
  const version = pkg.version;
  if (!version) {
    throw new Error("package.json is missing version");
  }

  assertExists("dist/app.html");
  assertExists("dist/server.cjs");
  assertExists("hana-app/ui/panel.html");
  assertExists("hana-app/shared/categories.js");

  const refsDir = path.join(ROOT, "data", "refs");
  const releaseDir = path.join(ROOT, "release");
  fs.mkdirSync(releaseDir, { recursive: true });

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yihui-atlas-pack-"));
  try {
    // 1. Antigravity plugin zip
    const agStage = path.join(tmpRoot, "antigravity");
    const agTop = path.join(agStage, "yihui-atlas");
    for (const rel of [
      "plugin.json",
      "mcp_config.json",
      "assets/logo.svg",
      "dist/app.html",
      "dist/server.cjs",
      "data/terms.json",
      "README.md",
    ]) {
      const src = path.join(ROOT, rel);
      if (fs.existsSync(src)) {
        copyFileTo(src, path.join(agTop, rel));
      }
    }
    const agRefCount = copyWebpRefsTo(refsDir, path.join(agTop, "data", "refs"));
    const agZip = path.join(releaseDir, `yihui-atlas-antigravity-v${version}.zip`);
    createZip(agStage, agZip);

    // 2. Hana App v2 zip + entry.json
    const hanaStage = path.join(tmpRoot, "hana-app");
    const hanaRoot = path.join(ROOT, "hana-app");
    for (const file of ["index.js", "manifest.json", "README.md"]) {
      const src = path.join(hanaRoot, file);
      if (fs.existsSync(src)) {
        copyFileTo(src, path.join(hanaStage, file));
      }
    }
    for (const dir of ["assets", "data", "sdk", "shared", "ui"]) {
      copyDirTo(path.join(hanaRoot, dir), path.join(hanaStage, dir));
    }
    const hanaZipName = `app-yihui-atlas-${version}.zip`;
    const hanaZip = path.join(releaseDir, hanaZipName);
    createZip(hanaStage, hanaZip);
    const { sha256, size } = sha256AndSize(hanaZip);

    const hanaManifest = readJson(path.join(hanaRoot, "manifest.json"));
    const entryJson = {
      kind: "app",
      id: hanaManifest.id || "yihui-atlas",
      name: hanaManifest.name || "意会图鉴",
      publisher: "X-J-S-C",
      description: hanaManifest.description || "",
      version,
      permissions: (hanaManifest.capabilities || []).map((capability) => ({ capability })),
      compatibility: {
        minAppVersion: hanaManifest.minAppVersion || "1.0.11",
      },
      icon: loadIconDataUri(),
      archive: {
        url: `{{BASE_URL}}/${hanaZipName}`,
        sha256,
        size,
        format: "zip",
      },
    };
    const hanaEntryPath = path.join(releaseDir, `app-yihui-atlas-${version}.entry.json`);
    fs.writeFileSync(hanaEntryPath, `${JSON.stringify(entryJson, null, 2)}\n`, "utf8");

    // 3. Claude Desktop .mcpb (MCP Bundle)
    const mcpbStage = path.join(tmpRoot, "claude-desktop");
    for (const rel of ["dist/server.cjs", "dist/app.html", "data/terms.json", "README.md"]) {
      copyFileTo(path.join(ROOT, rel), path.join(mcpbStage, rel));
    }
    const mcpbRefCount = copyWebpRefsTo(refsDir, path.join(mcpbStage, "data", "refs"));
    const iconSrc = path.join(ROOT, "assets", "icon-512.png");
    const hasIcon = fs.existsSync(iconSrc);
    if (hasIcon) {
      copyFileTo(iconSrc, path.join(mcpbStage, "icon.png"));
    }

    const mcpbManifest = {
      manifest_version: "0.3",
      name: "yihui-atlas",
      display_name: "意会图鉴 · Yihui Atlas",
      version,
      description:
        "160 个跨领域视觉、动效、镜头、光线、构图、排版、声音、建筑空间、代码、产品与 AI 协作专业术语图鉴（纯离线、零外网）。",
      author: {
        name: "X-J-S-C",
        url: "https://github.com/X-J-S-C/yihui-atlas",
      },
      repository: {
        type: "git",
        url: "https://github.com/X-J-S-C/yihui-atlas",
      },
      ...(hasIcon ? { icon: "icon.png" } : {}),
      server: {
        type: "node",
        entry_point: "dist/server.cjs",
        mcp_config: {
          command: "node",
          args: ["${__dirname}/dist/server.cjs", "--data_dir=${__dirname}/data"],
        },
      },
      tools: [
        {
          name: "open_yihui_atlas",
          description: "打开意会图鉴交互式 MCP App 视图（60fps 实时演示与术语检索）",
        },
        {
          name: "match_yihui_terms",
          description: "按大白话或关键词检索本地 160 个专业术语，返回大白话、专业定义与参考表达",
        },
      ],
    };
    fs.writeFileSync(
      path.join(mcpbStage, "manifest.json"),
      `${JSON.stringify(mcpbManifest, null, 2)}\n`,
      "utf8"
    );
    const mcpbPath = path.join(releaseDir, `yihui-atlas-claude-desktop-v${version}.mcpb`);
    createZip(mcpbStage, mcpbPath);

    console.log("Packed release artifacts:");
    console.log(`- ${path.relative(ROOT, agZip)} (${agRefCount} data/refs/*.webp)`);
    console.log(`- ${path.relative(ROOT, hanaZip)}`);
    console.log(`- ${path.relative(ROOT, hanaEntryPath)}`);
    console.log(`- ${path.relative(ROOT, mcpbPath)} (${mcpbRefCount} data/refs/*.webp)`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main();
