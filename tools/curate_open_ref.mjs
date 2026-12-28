#!/usr/bin/env node
// Three-source open-license art & photography curator CLI + ESM module for Yihui Atlas v4.0.
// Sources:
//   - Cleveland Museum of Art Open Access API (CC0 1.0)
//   - Wikimedia Commons API (Public domain / CC0 / CC BY / CC BY-SA only)
//   - Openverse API (cc0 / pdm / by only, width >= 500)
// Pipeline: curl.exe (system proxy) -> ffmpeg offline WebP (min(840,iw):-2, q=84) -> pixel validation -> Chrome contact sheet.
//
// CLI usage:
//   node tools/curate_open_ref.mjs search --source=cleveland|wikimedia|openverse|all --q="<query>" --limit=8
//   node tools/curate_open_ref.mjs fetch --url="<imageUrl>" --slug="<slug>" --out-dir="data/refs"
//   node tools/curate_open_ref.mjs batch --manifest=<jsonPath> --concurrency=4 [--out-dir="data/refs"]
//   node tools/curate_open_ref.mjs sheet --slugs=a,b,c --refs-dir=data/refs --out=.tmp/review_sheet.jpg --cols=5

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const USER_AGENT = 'YihuiAtlas/4.0 (https://github.com/X-J-S-C/yihui-atlas)';
const CURL_BIN = process.platform === 'win32' ? 'curl.exe' : 'curl';
const FFMPEG_BIN = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';

let cachedWinProxy = undefined;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function execFileAsync(bin, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        maxBuffer: opts.maxBuffer ?? 16 * 1024 * 1024,
        encoding: opts.encoding ?? 'utf8',
        windowsHide: true,
        timeout: opts.timeout ?? 45000,
      },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
        } else {
          resolve({ stdout, stderr });
        }
      }
    );
  });
}

async function detectWindowsSystemProxy() {
  if (cachedWinProxy !== undefined) return cachedWinProxy;
  if (
    process.platform !== 'win32' ||
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy
  ) {
    cachedWinProxy = null;
    return null;
  }
  try {
    const { stdout } = await execFileAsync(
      'reg.exe',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { timeout: 4000 }
    );
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(stdout);
    const serverMatch = stdout.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
    if (enabled && serverMatch && serverMatch[1].trim()) {
      const raw = serverMatch[1].trim();
      const first = raw.includes(';') ? (raw.match(/https=([^;]+)/i)?.[1] || raw.split(';')[0]) : raw;
      cachedWinProxy = /^https?:\/\//i.test(first) ? first : `http://${first}`;
      return cachedWinProxy;
    }
  } catch {
    // Ignore registry read failure
  }
  cachedWinProxy = null;
  return null;
}

async function curlRequest(url, opts = {}) {
  const maxAttempts = (opts.retries ?? 2) + 1;
  const timeoutSec = opts.timeoutSec ?? 25;
  const outFile = opts.outFile || null;
  const winProxy = await detectWindowsSystemProxy();

  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const args = [
      '-sS',
      '-L',
      '--max-time', String(timeoutSec),
      '--connect-timeout', '12',
      '-A', USER_AGENT,
      '-H', 'Accept: application/json, image/*, */*;q=0.8',
    ];
    if (winProxy) {
      args.push('-x', winProxy);
    }
    if (outFile) {
      args.push('-o', outFile, '-w', '%{http_code}');
    } else {
      args.push('-w', '\n%{http_code}');
    }
    args.push(url);

    try {
      const { stdout } = await execFileAsync(CURL_BIN, args, {
        timeout: (timeoutSec + 10) * 1000,
        maxBuffer: 24 * 1024 * 1024,
      });

      let statusCode = 0;
      let body = '';
      if (outFile) {
        statusCode = parseInt(String(stdout).trim(), 10) || 0;
      } else {
        const idx = stdout.lastIndexOf('\n');
        if (idx >= 0) {
          body = stdout.slice(0, idx);
          statusCode = parseInt(stdout.slice(idx + 1).trim(), 10) || 0;
        } else {
          statusCode = parseInt(stdout.trim(), 10) || 0;
        }
      }

      if (statusCode >= 200 && statusCode < 300) {
        return { statusCode, body };
      }

      lastError = new Error(`HTTP ${statusCode} for ${url}`);
      lastError.statusCode = statusCode;

      const isRateLimited = statusCode === 429 || statusCode === 503;
      const isRetryable = isRateLimited || statusCode >= 500 || statusCode === 408;
      if (attempt < maxAttempts && isRetryable) {
        const backoff = isRateLimited ? 1500 * attempt : 800 * attempt;
        await sleep(backoff);
        continue;
      }
      throw lastError;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const is429 = err?.statusCode === 429;
        await sleep(is429 ? 1500 * attempt : 900 * attempt);
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error(`Request failed: ${url}`);
}

function stripHtml(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(str, maxLen = 120) {
  const s = String(str || '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trimEnd()}…`;
}

// ── Source 1: Cleveland Museum of Art Open Access API (Strict CC0) ───────────

export async function searchCleveland(query, limit = 8) {
  const fetchLimit = Math.min(40, Math.max(limit * 2, limit));
  const url =
    `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}` +
    `&has_image=1&cc0=1&limit=${fetchLimit}`;

  const { body } = await curlRequest(url, { retries: 2, timeoutSec: 20 });
  const json = JSON.parse(body);
  const items = Array.isArray(json?.data) ? json.data : [];

  const results = [];
  for (const item of items) {
    if (results.length >= limit) break;
    if (String(item.share_license_status || '').toUpperCase() !== 'CC0') continue;
    const web = item.images?.web;
    if (!web?.url) continue;
    const width = parseInt(web.width, 10) || 0;
    const height = parseInt(web.height, 10) || 0;
    if (width > 0 && width < 360) continue;

    const creators = Array.isArray(item.creators)
      ? item.creators.map((c) => c.name || c.description).filter(Boolean)
      : [];
    const author = truncate(creators.join(', ') || item.culture?.[0] || 'Unknown', 100);

    results.push({
      provider: 'cleveland',
      title: truncate(stripHtml(item.title || 'Untitled'), 120),
      author,
      date: stripHtml(item.creation_date || ''),
      medium: truncate(stripHtml(item.technique || item.type || ''), 100),
      license: 'CC0 1.0 (Cleveland Museum of Art)',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      source: item.url || `https://www.clevelandart.org/art/${item.accession_number || item.id}`,
      imageUrl: web.url,
      width,
      height,
    });
  }
  return results;
}

// ── Source 2: Wikimedia Commons API (Strict PD / CC0 / CC BY / CC BY-SA) ─────

function classifyWikimediaLicense(ext) {
  const shortName = stripHtml(ext?.LicenseShortName?.value || '');
  const usageTerms = stripHtml(ext?.UsageTerms?.value || '');
  const code = stripHtml(ext?.License?.value || '').toLowerCase();
  const rawUrl = stripHtml(ext?.LicenseUrl?.value || '');
  const copyrighted = stripHtml(ext?.Copyrighted?.value || '').toLowerCase();
  const nonFree = stripHtml(ext?.NonFree?.value || '').toLowerCase();

  if (nonFree === 'true' || nonFree === '1') return null;

  const combined = `${shortName} ${usageTerms} ${code}`;
  // Hard reject NC, ND, Fair use, Copyrighted, All rights reserved, GFDL-only
  if (
    /\b(nc|nd|non-?commercial|no-?deriv|fair\s*use|all\s*rights\s*reserved|restricted|copyrighted\s*free\s*use)\b/i.test(combined) ||
    /by-nc|by-nd|cc-by-nc|cc-by-nd/i.test(combined) ||
    (/copyrighted/i.test(shortName) && !/cc/i.test(shortName))
  ) {
    return null;
  }

  // Strictly accept ONLY Public domain, CC0, CC BY, CC BY-SA
  if (/^public\s*domain\b/i.test(shortName) || /^pd\b/i.test(code) || (/public\s*domain/i.test(usageTerms) && copyrighted !== 'true')) {
    return {
      license: 'Public domain (Wikimedia Commons)',
      licenseUrl: /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : 'https://creativecommons.org/publicdomain/mark/1.0/',
    };
  }
  if (/^cc0\b/i.test(shortName) || /^cc0\b/i.test(code) || /cc0\s*1\.0/i.test(usageTerms)) {
    return {
      license: 'CC0 1.0 (Wikimedia Commons)',
      licenseUrl: /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : 'https://creativecommons.org/publicdomain/zero/1.0/',
    };
  }
  const ccBySaMatch = shortName.match(/^CC[\s-]BY[\s-]SA(?:\s+(\d+\.\d+))?/i);
  if (ccBySaMatch && !/nc|nd/i.test(shortName)) {
    const ver = ccBySaMatch[1] || '4.0';
    return {
      license: `CC BY-SA ${ver} (Wikimedia Commons)`,
      licenseUrl: /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : `https://creativecommons.org/licenses/by-sa/${ver}/`,
    };
  }
  const ccByMatch = shortName.match(/^CC[\s-]BY(?:\s+(\d+\.\d+))?$/i);
  if (ccByMatch && !/nc|nd/i.test(shortName)) {
    const ver = ccByMatch[1] || '4.0';
    return {
      license: `CC BY ${ver} (Wikimedia Commons)`,
      licenseUrl: /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : `https://creativecommons.org/licenses/by/${ver}/`,
    };
  }
  return null;
}

export async function searchWikimedia(query, limit = 8) {
  const gsrLimit = Math.min(24, Math.max(limit * 2 + 2, 8));
  const gsrSearch = `filetype:bitmap ${query}`;
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: gsrSearch,
    gsrlimit: String(gsrLimit),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '960',
    format: 'json',
  });
  const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;

  let json = null;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { body } = await curlRequest(url, { retries: 2, timeoutSec: 22 });
    json = JSON.parse(body);
    if (!json?.error) {
      lastErr = null;
      break;
    }
    const code = String(json.error.code || 'api-error');
    const info = String(json.error.info || '');
    lastErr = new Error(`Wikimedia API ${code}: ${info}`);
    const transient = /busy|rate|maxlag|timeout|readonly|backend/i.test(`${code} ${info}`);
    if (transient && attempt < 3) {
      await sleep(1500 * attempt);
      continue;
    }
    throw lastErr;
  }
  if (lastErr) throw lastErr;

  const pagesObj = json?.query?.pages || {};
  const pages = Object.values(pagesObj).sort((a, b) => (a.index ?? 999) - (b.index ?? 999));

  const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  const results = [];
  for (const page of pages) {
    if (results.length >= limit) break;
    const ii = page?.imageinfo?.[0];
    if (!ii) continue;

    const mime = String(ii.mime || '').toLowerCase();
    const rawTitle = String(page.title || '');
    if (mime.includes('svg') || /\.svg$/i.test(rawTitle) || !allowedMimes.has(mime)) continue;

    const origW = Number(ii.width) || 0;
    const origH = Number(ii.height) || 0;
    if (origW < 500 || origH < 360) continue;

    const ext = ii.extmetadata || {};
    const lic = classifyWikimediaLicense(ext);
    if (!lic) continue;

    const imageUrl = ii.thumburl || ii.url;
    if (!imageUrl) continue;

    const objectName = stripHtml(ext.ObjectName?.value || '');
    const cleanFileTitle = rawTitle.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    const title = truncate(objectName || cleanFileTitle || 'Untitled', 120);
    const authorRaw = stripHtml(ext.Artist?.value || ext.Credit?.value || 'Unknown');
    const author = truncate(authorRaw || 'Unknown', 100);
    const date = truncate(
      stripHtml(ext.DateTimeOriginal?.value || '').replace(/\s*date\s+QS:.*$/i, '').trim(),
      60
    );

    results.push({
      provider: 'wikimedia',
      title,
      author,
      date,
      license: lic.license,
      licenseUrl: lic.licenseUrl,
      source: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(rawTitle.replace(/ /g, '_'))}`,
      imageUrl,
      width: Number(ii.thumbwidth) || origW,
      height: Number(ii.thumbheight) || origH,
      originalWidth: origW,
      originalHeight: origH,
    });
  }
  return results;
}

// ── Source 3: Openverse API (Strict cc0 / pdm / by, width >= 500) ────────────

function formatOpenverseLicense(code, version) {
  const c = String(code || '').toLowerCase();
  const ver = version ? String(version) : '4.0';
  if (c === 'cc0') return 'CC0 1.0 (Openverse)';
  if (c === 'pdm') return 'Public Domain Mark 1.0 (Openverse)';
  if (c === 'by') return `CC BY ${ver} (Openverse)`;
  return null;
}

export async function searchOpenverse(query, limit = 8) {
  const pageSize = Math.min(50, Math.max(limit * 3, 12));
  const params = new URLSearchParams({
    q: query,
    license: 'cc0,pdm,by',
    page_size: String(pageSize),
  });
  const url = `https://api.openverse.org/v1/images/?${params.toString()}`;

  const { body } = await curlRequest(url, { retries: 2, timeoutSec: 22 });
  const json = JSON.parse(body);
  const items = Array.isArray(json?.results) ? json.results : [];

  const allowed = new Set(['cc0', 'pdm', 'by']);
  const results = [];
  for (const item of items) {
    if (results.length >= limit) break;
    const licCode = String(item.license || '').toLowerCase();
    if (!allowed.has(licCode)) continue;

    const width = Number(item.width) || 0;
    const height = Number(item.height) || 0;
    if (width < 500 || (height > 0 && height < 300)) continue;

    const imgUrl = String(item.url || '');
    const filetype = String(item.filetype || '').toLowerCase();
    if (!imgUrl || filetype === 'svg' || /\.svg(\?|$)/i.test(imgUrl)) continue;

    const licenseLabel = formatOpenverseLicense(licCode, item.license_version);
    if (!licenseLabel) continue;

    results.push({
      provider: 'openverse',
      title: truncate(stripHtml(item.title || 'Untitled'), 120),
      author: truncate(stripHtml(item.creator || 'Unknown'), 100),
      license: licenseLabel,
      licenseUrl:
        item.license_url ||
        (licCode === 'cc0'
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : licCode === 'pdm'
            ? 'https://creativecommons.org/publicdomain/mark/1.0/'
            : `https://creativecommons.org/licenses/by/${item.license_version || '4.0'}/`),
      source: item.foreign_landing_url || item.detail_url || imgUrl,
      imageUrl: imgUrl,
      width,
      height,
    });
  }
  return results;
}

export async function searchArt({ source = 'all', query, limit = 8 }) {
  if (!query || !String(query).trim()) {
    throw new Error('Missing --q="<query>"');
  }
  const src = String(source || 'all').toLowerCase();
  const n = Math.max(1, Math.min(50, Number(limit) || 8));

  const tasks = [];
  if (src === 'cleveland' || src === 'all') {
    tasks.push(['cleveland', searchCleveland(query, n)]);
  }
  if (src === 'wikimedia' || src === 'all') {
    tasks.push(['wikimedia', searchWikimedia(query, n)]);
  }
  if (src === 'openverse' || src === 'all') {
    tasks.push(['openverse', searchOpenverse(query, n)]);
  }
  if (tasks.length === 0) {
    throw new Error(`Invalid --source="${source}". Use cleveland|wikimedia|openverse|all.`);
  }

  const settled = await Promise.allSettled(tasks.map(([, p]) => p));
  const bySource = {};
  const errors = {};
  const results = [];

  for (let i = 0; i < tasks.length; i++) {
    const name = tasks[i][0];
    const outcome = settled[i];
    if (outcome.status === 'fulfilled') {
      bySource[name] = outcome.value;
      results.push(...outcome.value);
    } else {
      bySource[name] = [];
      errors[name] = outcome.reason?.message || String(outcome.reason);
    }
  }

  return {
    query,
    source: src,
    limit: n,
    count: results.length,
    counts: Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, v.length])),
    errors: Object.keys(errors).length ? errors : undefined,
    sources: bySource,
    results,
  };
}

// ── WebP Validation (Magic + Dimensions + Non-solid Pixel Check) ─────────────

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
    return null;
  }
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X' && buf.length >= 30) {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width: w, height: h };
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    // Lossy VP8 bitstream: sync code 0x9d 0x01 0x2a at offset 23
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { width: w, height: h };
    }
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    if (buf[20] === 0x2f) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const w = 1 + (((b1 & 0x3f) << 8) | b0);
      const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width: w, height: h };
    }
  }
  return null;
}

export async function validateWebp(filePath) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, reason: 'FILE_MISSING' };
  }
  const buf = fs.readFileSync(filePath);
  const bytes = buf.length;
  if (bytes < 4096) {
    return { ok: false, bytes, reason: `FILE_TOO_SMALL (${bytes} B < 4096 B)` };
  }
  const isRiffWebp =
    bytes >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isRiffWebp) {
    return { ok: false, bytes, reason: 'INVALID_WEBP_MAGIC' };
  }

  let dims = parseWebpDimensions(buf);
  if (!dims) {
    try {
      const { stdout } = await execFileAsync(
        'ffprobe',
        ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', filePath],
        { timeout: 10000 }
      );
      const parsed = JSON.parse(stdout);
      const stream = parsed?.streams?.[0];
      if (stream?.width && stream?.height) {
        dims = { width: Number(stream.width), height: Number(stream.height) };
      }
    } catch {
      // Fallback failed
    }
  }
  if (!dims || !dims.width || !dims.height) {
    return { ok: false, bytes, reason: 'UNREADABLE_DIMENSIONS' };
  }
  if (dims.width < 360 || dims.height < 200) {
    return {
      ok: false,
      bytes,
      width: dims.width,
      height: dims.height,
      reason: `DIMENSIONS_TOO_SMALL (${dims.width}x${dims.height}, require >= 360x200)`,
    };
  }

  // Decode 64x64 RGB24 via ffmpeg to verify full decodability & reject solid black/white/flat frames
  let rawRgb;
  try {
    const res = await execFileAsync(
      FFMPEG_BIN,
      ['-v', 'error', '-i', filePath, '-frames:v', '1', '-vf', 'scale=64:64', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
      { encoding: 'buffer', timeout: 15000, maxBuffer: 1024 * 1024 }
    );
    rawRgb = res.stdout;
  } catch (err) {
    return {
      ok: false,
      bytes,
      width: dims.width,
      height: dims.height,
      reason: `DECODE_FAILED (${err?.stderr?.toString?.() || err.message})`,
    };
  }

  if (!rawRgb || rawRgb.length < 64 * 64 * 3) {
    return {
      ok: false,
      bytes,
      width: dims.width,
      height: dims.height,
      reason: 'INCOMPLETE_PIXEL_DECODE',
    };
  }

  const pixelCount = 64 * 64;
  let sum = 0;
  let sumSq = 0;
  const buckets = new Set();
  for (let i = 0; i < pixelCount * 3; i += 3) {
    const r = rawRgb[i];
    const g = rawRgb[i + 1];
    const b = rawRgb[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += luma;
    sumSq += luma * luma;
    buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
  }
  const lumaMean = sum / pixelCount;
  const variance = Math.max(0, sumSq / pixelCount - lumaMean * lumaMean);
  const lumaStd = Math.sqrt(variance);
  const distinctColors = buckets.size;

  if (lumaStd < 3.0 || distinctColors < 6) {
    return {
      ok: false,
      bytes,
      width: dims.width,
      height: dims.height,
      lumaMean: Number(lumaMean.toFixed(2)),
      lumaStd: Number(lumaStd.toFixed(2)),
      distinctColors,
      reason: `SOLID_OR_FLAT_IMAGE (mean=${lumaMean.toFixed(1)}, std=${lumaStd.toFixed(2)}, colors=${distinctColors})`,
    };
  }
  if ((lumaMean < 5 && lumaStd < 8) || (lumaMean > 250 && lumaStd < 8)) {
    return {
      ok: false,
      bytes,
      width: dims.width,
      height: dims.height,
      lumaMean: Number(lumaMean.toFixed(2)),
      lumaStd: Number(lumaStd.toFixed(2)),
      distinctColors,
      reason: `NEAR_PURE_BLACK_OR_WHITE (mean=${lumaMean.toFixed(1)}, std=${lumaStd.toFixed(2)})`,
    };
  }

  return {
    ok: true,
    bytes,
    width: dims.width,
    height: dims.height,
    lumaMean: Number(lumaMean.toFixed(2)),
    lumaStd: Number(lumaStd.toFixed(2)),
    distinctColors,
    status: 'OK',
  };
}

// ── Fetch & Transcode to Offline WebP ────────────────────────────────────────

function sanitizeSlug(raw) {
  const safe = path.basename(String(raw || '')).replace(/[^a-z0-9_-]/gi, '');
  if (!safe) throw new Error(`Invalid slug: "${raw}"`);
  return safe;
}

export async function fetchRef({ url, slug, outDir = 'data/refs' }) {
  if (!url) throw new Error('Missing --url');
  const safeSlug = sanitizeSlug(slug);
  const resolvedOutDir = path.isAbsolute(outDir) ? outDir : path.resolve(PROJECT_ROOT, outDir);
  fs.mkdirSync(resolvedOutDir, { recursive: true });

  const finalPath = path.join(resolvedOutDir, `${safeSlug}.webp`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yihui-curate-'));
  const rawTmpPath = path.join(tmpDir, `${safeSlug}.download`);
  const webpTmpPath = path.join(tmpDir, `${safeSlug}.webp`);

  try {
    // 1. Download source image with retry + 429 backoff
    await curlRequest(url, { outFile: rawTmpPath, retries: 2, timeoutSec: 35 });
    if (!fs.existsSync(rawTmpPath) || fs.statSync(rawTmpPath).size < 256) {
      throw new Error('Downloaded file is missing or too small');
    }

    // 2. Transcode to offline WebP via ffmpeg
    await execFileAsync(
      FFMPEG_BIN,
      [
        '-y',
        '-v', 'error',
        '-i', rawTmpPath,
        '-vf', "scale='min(840,iw)':-2",
        '-frames:v', '1',
        '-c:v', 'libwebp',
        '-quality', '84',
        '-compression_level', '5',
        webpTmpPath,
      ],
      { timeout: 30000 }
    );

    // 3. Validate magic header, decoded dimensions, non-solid pixels, >= 4 KB
    const check = await validateWebp(webpTmpPath);
    if (!check.ok) {
      return {
        ok: false,
        slug: safeSlug,
        url,
        path: finalPath,
        width: check.width || 0,
        height: check.height || 0,
        bytes: check.bytes || 0,
        status: 'VALIDATION_FAILED',
        error: check.reason,
      };
    }

    // 4. Atomic copy/replace into target outDir
    fs.copyFileSync(webpTmpPath, finalPath);

    return {
      ok: true,
      slug: safeSlug,
      url,
      path: finalPath,
      width: check.width,
      height: check.height,
      bytes: check.bytes,
      lumaMean: check.lumaMean,
      lumaStd: check.lumaStd,
      distinctColors: check.distinctColors,
      status: 'OK',
    };
  } catch (err) {
    return {
      ok: false,
      slug: safeSlug,
      url,
      path: finalPath,
      width: 0,
      height: 0,
      bytes: 0,
      status: 'FETCH_ERROR',
      error: err?.message || String(err),
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    } catch {
      // Ignore transient Windows temp cleanup error
    }
  }
}

// ── Batch Concurrent Fetch ───────────────────────────────────────────────────

export async function batchFetch({ manifestPath, concurrency = 4, outDir = 'data/refs' }) {
  const fullManifestPath = path.isAbsolute(manifestPath)
    ? manifestPath
    : path.resolve(PROJECT_ROOT, manifestPath);
  const parsed = JSON.parse(fs.readFileSync(fullManifestPath, 'utf8'));
  const items = Array.isArray(parsed) ? parsed : (parsed.items || parsed.entries || []);
  if (!Array.isArray(items) || items.length === 0) {
    return { total: 0, ok: 0, failed: 0, results: [] };
  }

  const maxWorkers = Math.max(1, Math.min(8, Number(concurrency) || 4));
  const results = new Array(items.length);
  let nextIdx = 0;
  let lastWikimediaTs = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) return;
      const item = items[idx];
      const url = item.imageUrl || item.url;
      const slug = item.slug;
      const itemOutDir = item.outDir || outDir;

      // Polite spacing for Wikimedia downloads to avoid 429 throttling
      if (url && /wikimedia\.org/i.test(url)) {
        const now = Date.now();
        const wait = Math.max(0, lastWikimediaTs + 450 - now);
        lastWikimediaTs = now + wait;
        if (wait > 0) await sleep(wait);
      }

      results[idx] = await fetchRef({ url, slug, outDir: itemOutDir });
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(maxWorkers, items.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  const okCount = results.filter((r) => r?.ok).length;
  return {
    total: results.length,
    ok: okCount,
    failed: results.length - okCount,
    results,
  };
}

// ── Headless Chrome Review Contact Sheet ─────────────────────────────────────

function findBrowser() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.CHROME_PATH,
    process.env.BROWSER_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    localAppData ? path.join(localAppData, 'Google/Chrome/Application/chrome.exe') : '',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    localAppData ? path.join(localAppData, 'Microsoft/Edge/Application/msedge.exe') : '',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

function loadTermLookup() {
  const map = new Map();
  const termsPath = path.join(PROJECT_ROOT, 'data', 'terms.json');
  if (!fs.existsSync(termsPath)) return map;
  try {
    const raw = JSON.parse(fs.readFileSync(termsPath, 'utf8'));
    const list = Array.isArray(raw) ? raw : (raw.terms || []);
    for (const t of list) {
      if (t?.slug) map.set(t.slug, t);
    }
  } catch {
    // Ignore parse failure
  }
  return map;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function buildSheetHtml(entries, cols, fitMode, mimeType) {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Yihui Atlas Ref Review Sheet</title>
</head>
<body style="margin:0;background:#11100f;color:#f5f2eb;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;">
<div id="status">Composing review sheet...</div>
<script>
  const ENTRIES = ${JSON.stringify(entries)};
  const COLS = ${JSON.stringify(cols)};
  const FIT = ${JSON.stringify(fitMode)};
  const MIME = ${JSON.stringify(mimeType)};

  function loadImg(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function ellipsize(ctx, text, maxW) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxW) return str;
    let lo = 0, hi = str.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(str.slice(0, mid) + '…').width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return str.slice(0, lo) + '…';
  }

  async function run() {
    const count = ENTRIES.length;
    const cols = Math.max(1, Math.min(COLS, count || 1));
    const rows = Math.max(1, Math.ceil(count / cols));

    const PAD = 16;
    const GAP = 14;
    const HEADER_H = 44;
    const CELL_W = 360;
    const IMG_H = 225; // 16:10 matte preview
    const CAPTION_H = 56;
    const CELL_H = IMG_H + CAPTION_H;

    const totalW = PAD * 2 + cols * CELL_W + (cols - 1) * GAP;
    const totalH = PAD * 2 + HEADER_H + rows * CELL_H + (rows - 1) * GAP;

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Gallery dark backdrop
    ctx.fillStyle = '#11100f';
    ctx.fillRect(0, 0, totalW, totalH);

    // Header bar
    ctx.fillStyle = '#f5f2eb';
    ctx.font = '600 15px system-ui, "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleStr = 'Yihui Atlas v4.0 · Review Sheet (' + count + ' items · ' + FIT + ')';
    ctx.fillText(ellipsize(ctx, titleStr, totalW - PAD * 2), PAD, PAD + 16);

    const imgs = await Promise.all(ENTRIES.map((e) => (e.exists ? loadImg('/refs/' + encodeURIComponent(e.file)) : Promise.resolve(null))));

    for (let i = 0; i < count; i++) {
      const e = ENTRIES[i];
      const img = imgs[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = PAD + col * (CELL_W + GAP);
      const y = PAD + HEADER_H + row * (CELL_H + GAP);

      // Card shell
      ctx.fillStyle = '#1a1917';
      ctx.fillRect(x, y, CELL_W, CELL_H);
      ctx.strokeStyle = '#33302b';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, CELL_W - 1, CELL_H - 1);

      // Matte preview box
      ctx.fillStyle = '#0d0c0b';
      ctx.fillRect(x + 1, y + 1, CELL_W - 2, IMG_H - 1);

      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const dstW = CELL_W - 2;
        const dstH = IMG_H - 2;
        const srcR = iw / ih;
        const dstR = dstW / dstH;

        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 1, y + 1, dstW, dstH);
        ctx.clip();
        if (FIT === 'cover') {
          let csx = 0, csy = 0, csw = iw, csh = ih;
          if (srcR > dstR) {
            csw = ih * dstR;
            csx = (iw - csw) / 2;
          } else {
            csh = iw / dstR;
            csy = (ih - csh) / 2;
          }
          ctx.drawImage(img, csx, csy, csw, csh, x + 1, y + 1, dstW, dstH);
        } else {
          let rw = dstW, rh = dstH, rx = x + 1, ry = y + 1;
          if (srcR > dstR) {
            rh = dstW / srcR;
            ry = y + 1 + (dstH - rh) / 2;
          } else {
            rw = dstH * srcR;
            rx = x + 1 + (dstW - rw) / 2;
          }
          ctx.drawImage(img, 0, 0, iw, ih, rx, ry, rw, rh);
        }
        ctx.restore();

        // Dimension pill (top-right inside preview)
        const dimLabel = iw + '×' + ih;
        ctx.font = '600 10px ui-monospace, Consolas, monospace';
        const dw = ctx.measureText(dimLabel).width + 10;
        ctx.fillStyle = 'rgba(15, 14, 13, 0.78)';
        ctx.fillRect(x + CELL_W - dw - 6, y + 6, dw, 16);
        ctx.fillStyle = 'rgba(245, 242, 235, 0.88)';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(dimLabel, x + CELL_W - 11, y + 14);
      } else {
        ctx.fillStyle = '#cf6679';
        ctx.font = '600 13px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MISSING / UNDECODABLE', x + CELL_W / 2, y + IMG_H / 2);
      }

      // Divider
      ctx.fillStyle = '#2c2925';
      ctx.fillRect(x + 1, y + IMG_H, CELL_W - 2, 1);

      // Caption line 1: slug | zh
      const line1 = e.slug + ' | ' + (e.zh || '—');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f5f2eb';
      ctx.font = '600 12.5px system-ui, "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(ellipsize(ctx, line1, CELL_W - 16), x + 8, y + IMG_H + 18);

      // Caption line 2: author | license
      const line2 = (e.author || 'Unknown') + ' | ' + (e.license || '—');
      ctx.fillStyle = '#b9b2a6';
      ctx.font = '400 11px system-ui, "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(ellipsize(ctx, line2, CELL_W - 16), x + 8, y + IMG_H + 39);
    }

    const dataUrl = canvas.toDataURL(MIME, MIME === 'image/jpeg' ? 0.9 : undefined);
    await fetch('/__sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ width: totalW, height: totalH, dataUrl }),
    });
    document.getElementById('status').textContent = 'DONE';
  }

  run().catch(async (err) => {
    await fetch('/__sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: err?.message || String(err) }),
    });
  });
</script>
</body>
</html>`;
}

export async function generateSheet({
  slugs,
  refsDir = 'data/refs',
  outPath = '.tmp/review_sheet.jpg',
  cols = 5,
  fit = 'contain',
  manifestPath = null,
}) {
  const browser = findBrowser();
  if (!browser) {
    throw new Error('Chrome/Edge executable not found. Set CHROME_PATH or BROWSER_PATH.');
  }

  const resolvedRefsDir = path.isAbsolute(refsDir) ? refsDir : path.resolve(PROJECT_ROOT, refsDir);
  const resolvedOutPath = path.isAbsolute(outPath) ? outPath : path.resolve(PROJECT_ROOT, outPath);
  fs.mkdirSync(path.dirname(resolvedOutPath), { recursive: true });

  const manifestMap = new Map();
  let manifestSlugs = [];
  if (manifestPath) {
    const fullM = path.isAbsolute(manifestPath) ? manifestPath : path.resolve(PROJECT_ROOT, manifestPath);
    if (fs.existsSync(fullM)) {
      const parsed = JSON.parse(fs.readFileSync(fullM, 'utf8'));
      const arr = Array.isArray(parsed) ? parsed : (parsed.items || parsed.entries || []);
      for (const item of arr) {
        if (item?.slug) {
          manifestMap.set(item.slug, item);
          manifestSlugs.push(item.slug);
        }
      }
    }
  }

  const slugList = Array.isArray(slugs) && slugs.length > 0
    ? slugs
    : manifestSlugs.length > 0
      ? manifestSlugs
      : fs.existsSync(resolvedRefsDir)
        ? fs.readdirSync(resolvedRefsDir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5))
        : [];

  if (slugList.length === 0) {
    throw new Error('No slugs provided and no .webp files found in refsDir.');
  }

  const termMap = loadTermLookup();
  const entries = slugList.map((rawSlug) => {
    const safeSlug = sanitizeSlug(rawSlug);
    const term = termMap.get(safeSlug);
    const meta = manifestMap.get(safeSlug);
    const file = `${safeSlug}.webp`;
    const exists = fs.existsSync(path.join(resolvedRefsDir, file));
    return {
      slug: safeSlug,
      file,
      exists,
      zh: meta?.zh || term?.zh || safeSlug,
      author: meta?.author || term?.ref?.author || 'Unknown',
      license: meta?.license || term?.ref?.license || 'Unknown',
    };
  });

  const ext = path.extname(resolvedOutPath).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';
  const html = buildSheetHtml(entries, Math.max(1, Number(cols) || 5), fit === 'cover' ? 'cover' : 'contain', mimeType);

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/sheet') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    if (u.pathname.startsWith('/refs/')) {
      const name = path.basename(decodeURIComponent(u.pathname.slice('/refs/'.length)));
      const fp = path.join(resolvedRefsDir, name);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        res.writeHead(200, { 'Content-Type': 'image/webp' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }
    if (u.pathname === '/__sheet' && req.method === 'POST') {
      const raw = (await readRequestBody(req)).toString('utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      try {
        resolveDone(JSON.parse(raw));
      } catch (err) {
        rejectDone(err);
      }
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'yihui-sheet-'));
  let proc = null;

  try {
    proc = spawn(
      browser,
      [
        '--headless=new',
        `--user-data-dir=${tmpProfile}`,
        '--disable-gpu',
        '--no-sandbox',
        '--disable-extensions',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-sync',
        '--mute-audio',
        '--window-size=800,600',
        `http://127.0.0.1:${port}/sheet`,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    let stderrTail = '';
    proc.stderr.on('data', (d) => {
      stderrTail = (stderrTail + d.toString()).slice(-1500);
    });

    const timeoutId = setTimeout(() => {
      rejectDone(new Error(`Sheet generation timed out. Stderr: ${stderrTail}`));
    }, Math.max(30000, entries.length * 1500));

    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        rejectDone(new Error(`Browser exited with code ${code}. Stderr: ${stderrTail}`));
      }
    });

    const payload = await donePromise;
    clearTimeout(timeoutId);
    if (payload.error) {
      throw new Error(payload.error);
    }
    const dataUrl = String(payload.dataUrl || '');
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) {
      throw new Error('Invalid image data URL from browser');
    }
    const imgBuf = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
    fs.writeFileSync(resolvedOutPath, imgBuf);

    return {
      ok: true,
      outPath: resolvedOutPath,
      count: entries.length,
      missing: entries.filter((e) => !e.exists).map((e) => e.slug),
      width: payload.width,
      height: payload.height,
      bytes: imgBuf.length,
      cols: Math.max(1, Number(cols) || 5),
      fit: fit === 'cover' ? 'cover' : 'contain',
    };
  } finally {
    if (proc && !proc.killed) {
      const closed = new Promise((res) => proc.once('close', res));
      proc.kill();
      await Promise.race([closed, new Promise((res) => setTimeout(res, 2000))]);
    }
    server.close();
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // Ignore transient Windows lock
    }
  }
}

// ── CLI Argument Parser & Entrypoint ─────────────────────────────────────────

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > 0) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { flags } = parseFlags(rest);

  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(
      [
        'Usage:',
        '  node tools/curate_open_ref.mjs search --source=cleveland|wikimedia|openverse|all --q="<query>" --limit=8',
        '  node tools/curate_open_ref.mjs fetch --url="<imageUrl>" --slug="<slug>" --out-dir="data/refs"',
        '  node tools/curate_open_ref.mjs batch --manifest=<jsonPath> --concurrency=4 [--out-dir="data/refs"]',
        '  node tools/curate_open_ref.mjs sheet --slugs=a,b,c --refs-dir=data/refs --out=.tmp/review_sheet.jpg --cols=5',
      ].join('\n')
    );
    return;
  }

  if (cmd === 'search') {
    const out = await searchArt({
      source: flags.source || 'all',
      query: flags.q || flags.query || '',
      limit: Number(flags.limit) || 8,
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === 'fetch') {
    const out = await fetchRef({
      url: flags.url || '',
      slug: flags.slug || '',
      outDir: flags['out-dir'] || flags.outDir || 'data/refs',
    });
    console.log(JSON.stringify(out, null, 2));
    if (!out.ok) process.exitCode = 1;
    return;
  }

  if (cmd === 'batch') {
    if (!flags.manifest) throw new Error('Missing --manifest=<jsonPath>');
    const out = await batchFetch({
      manifestPath: flags.manifest,
      concurrency: Number(flags.concurrency) || 4,
      outDir: flags['out-dir'] || flags.outDir || 'data/refs',
    });
    console.log(JSON.stringify(out, null, 2));
    if (out.failed > 0) process.exitCode = 1;
    return;
  }

  if (cmd === 'sheet') {
    const slugs = flags.slugs
      ? String(flags.slugs).split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const out = await generateSheet({
      slugs,
      refsDir: flags['refs-dir'] || flags.refsDir || 'data/refs',
      outPath: flags.out || '.tmp/review_sheet.jpg',
      cols: Number(flags.cols) || 5,
      fit: flags.fit || 'contain',
      manifestPath: flags.manifest || null,
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  throw new Error(`Unknown subcommand "${cmd}". Use search | fetch | batch | sheet.`);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error(err?.stack || String(err));
    process.exit(1);
  });
}
