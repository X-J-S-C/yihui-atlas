import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  CLI_NAME,
  CLI_VERSION,
  CliError,
  DEFAULT_TIMEOUT_MS,
  EXIT_CODES,
  MCP_PROTOCOL_VERSION,
} from './constants.mjs';

const MAX_STDERR_BYTES = 16 * 1024;

function sleep(ms) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    t.unref?.();
  });
}

function forceKillChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform === 'win32') {
      child.kill();
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    // process may have already exited
  }
}

export class McpStdioClient {
  constructor({ serverPath, bundleRoot, dataDir = null, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    this.serverPath = serverPath;
    this.bundleRoot = bundleRoot;
    this.dataDir = dataDir;
    this.timeoutMs = timeoutMs;
    this.child = null;
    this.nextId = 1;
    this.pending = new Map();
    this.readBuffer = Buffer.alloc(0);
    this.stderrChunks = [];
    this.stderrSize = 0;
    this.closed = false;
    this.closePromise = null;
    this.childClosePromise = null;
    this.deadlineTimer = null;
    this.deadlineError = null;
    this.serverInfo = null;
    this.negotiatedProtocolVersion = null;
    this._onProcessExit = null;
  }

  getStderrText() {
    return Buffer.concat(this.stderrChunks).toString('utf8').trim();
  }

  async connect() {
    const args = [this.serverPath];
    if (this.dataDir) {
      args.push(`--data_dir=${this.dataDir}`);
    }

    const spawnCwd =
      this.bundleRoot && fs.existsSync(this.bundleRoot)
        ? this.bundleRoot
        : path.dirname(this.serverPath);

    let child;
    try {
      child = spawn(process.execPath, args, {
        cwd: spawnCwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env },
      });
    } catch (err) {
      throw new CliError(
        'MCP_ERROR',
        EXIT_CODES.MCP_ERROR,
        `启动 stdio MCP 服务失败：${err?.message || String(err)}`,
        { serverPath: this.serverPath }
      );
    }

    this.child = child;
    this.childClosePromise = new Promise((resolve) => {
      child.once('close', (code, signal) => resolve({ code, signal }));
    });

    this._onProcessExit = () => {
      forceKillChild(this.child);
    };
    process.once('exit', this._onProcessExit);

    // Overall invocation deadline: guarantees both bounded execution and child cleanup.
    this.deadlineTimer = setTimeout(() => {
      const err = new CliError(
        'MCP_TIMEOUT',
        EXIT_CODES.MCP_TIMEOUT,
        `stdio MCP 调用超过 ${this.timeoutMs}ms 未响应，已终止子进程。`,
        {
          timeoutMs: this.timeoutMs,
          serverPath: this.serverPath,
          pid: child.pid ?? null,
          stderr: this.getStderrText() || undefined,
        }
      );
      this.deadlineError = err;
      this._rejectAll(err);
      void this.close();
    }, this.timeoutMs);
    this.deadlineTimer.unref?.();

    child.stdout.on('data', (chunk) => {
      this._onStdoutChunk(chunk);
    });

    child.stderr.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (this.stderrSize < MAX_STDERR_BYTES) {
        const remaining = MAX_STDERR_BYTES - this.stderrSize;
        const slice = buf.length > remaining ? buf.subarray(0, remaining) : buf;
        this.stderrChunks.push(slice);
        this.stderrSize += slice.length;
      }
    });

    child.on('error', (err) => {
      const wrapped = new CliError(
        'MCP_ERROR',
        EXIT_CODES.MCP_ERROR,
        `stdio MCP 子进程错误：${err?.message || String(err)}`,
        { serverPath: this.serverPath }
      );
      this._rejectAll(wrapped);
    });

    child.on('close', (code, signal) => {
      if (!this.closed && this.pending.size > 0) {
        const err =
          this.deadlineError ||
          new CliError(
            'MCP_ERROR',
            EXIT_CODES.MCP_ERROR,
            `stdio MCP 服务在响应完成前意外退出（code=${code}, signal=${signal}）。`,
            {
              code,
              signal,
              serverPath: this.serverPath,
              stderr: this.getStderrText() || undefined,
            }
          );
        this._rejectAll(err);
      }
    });

    const initResult = await this._request('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: {
        name: CLI_NAME,
        version: CLI_VERSION,
      },
    });

    this.serverInfo = initResult?.serverInfo || null;
    this.negotiatedProtocolVersion = initResult?.protocolVersion || MCP_PROTOCOL_VERSION;

    this._notify('notifications/initialized', {});
    return initResult;
  }

  async callTool(name, toolArgs = {}) {
    const result = await this._request('tools/call', {
      name,
      arguments: toolArgs,
    });
    if (!result || typeof result !== 'object') {
      throw new CliError(
        'MCP_ERROR',
        EXIT_CODES.MCP_ERROR,
        `MCP 工具 ${name} 返回了无效响应结构。`,
        { tool: name }
      );
    }
    if (result.isError) {
      const msg =
        (Array.isArray(result.content)
          ? result.content
              .filter((c) => c?.type === 'text' && typeof c.text === 'string')
              .map((c) => c.text)
              .join('\n')
          : '') || `MCP 工具 ${name} 执行返回错误。`;
      throw new CliError('MCP_ERROR', EXIT_CODES.MCP_ERROR, msg, { tool: name });
    }
    return result;
  }

  _onStdoutChunk(chunk) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    this.readBuffer = this.readBuffer.length === 0 ? buf : Buffer.concat([this.readBuffer, buf]);

    while (true) {
      const nlIndex = this.readBuffer.indexOf(0x0a); // '\n'
      if (nlIndex === -1) break;
      let lineBuf = this.readBuffer.subarray(0, nlIndex);
      this.readBuffer = this.readBuffer.subarray(nlIndex + 1);
      if (lineBuf.length > 0 && lineBuf[lineBuf.length - 1] === 0x0d) {
        lineBuf = lineBuf.subarray(0, lineBuf.length - 1);
      }
      if (lineBuf.length === 0) continue;

      const line = lineBuf.toString('utf8');
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        // Ignore stray non-JSON lines if any, or fail pending if clearly malformed.
        this._rejectAll(
          new CliError(
            'MCP_ERROR',
            EXIT_CODES.MCP_ERROR,
            'stdio MCP 服务输出了无法解析的 JSON-RPC 帧。',
            { sample: line.slice(0, 200) }
          )
        );
        return;
      }

      if (msg && Object.prototype.hasOwnProperty.call(msg, 'id') && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          entry.reject(
            new CliError(
              'MCP_ERROR',
              EXIT_CODES.MCP_ERROR,
              `MCP JSON-RPC 错误（${msg.error.code ?? 'unknown'}）：${msg.error.message || '未知错误'}`,
              { rpcError: msg.error }
            )
          );
        } else {
          entry.resolve(msg.result);
        }
      }
    }
  }

  _send(message) {
    if (this.deadlineError) {
      throw this.deadlineError;
    }
    if (!this.child || !this.child.stdin || this.child.stdin.destroyed || this.child.stdin.writableEnded) {
      throw new CliError('MCP_ERROR', EXIT_CODES.MCP_ERROR, 'stdio MCP 输入流已关闭。');
    }
    const payload = `${JSON.stringify(message)}\n`;
    this.child.stdin.write(payload, 'utf8');
  }

  _request(method, params) {
    if (this.deadlineError) {
      return Promise.reject(this.deadlineError);
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this._send({ jsonrpc: '2.0', id, method, params });
      } catch (err) {
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  _notify(method, params) {
    const msg = { jsonrpc: '2.0', method };
    if (params !== undefined) msg.params = params;
    this._send(msg);
  }

  _rejectAll(err) {
    for (const [, entry] of this.pending) {
      entry.reject(err);
    }
    this.pending.clear();
  }

  async close() {
    if (this.closePromise) return this.closePromise;
    this.closed = true;

    this.closePromise = (async () => {
      if (this.deadlineTimer) {
        clearTimeout(this.deadlineTimer);
        this.deadlineTimer = null;
      }

      const child = this.child;
      if (!child) return;

      try {
        if (child.stdin && !child.stdin.destroyed && !child.stdin.writableEnded) {
          child.stdin.end();
        }
      } catch {
        // ignore
      }

      const waitClose = async (ms) => {
        if (child.exitCode !== null || child.signalCode !== null) return true;
        await Promise.race([this.childClosePromise, sleep(ms)]);
        return child.exitCode !== null || child.signalCode !== null;
      };

      // Give server a brief chance to drain on EOF, then actively terminate.
      let exited = await waitClose(120);
      if (!exited) {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
        exited = await waitClose(200);
      }
      if (!exited) {
        forceKillChild(child);
        await waitClose(300);
      }

      try {
        child.stdout?.destroy();
        child.stderr?.destroy();
      } catch {
        // ignore
      }

      if (this._onProcessExit) {
        process.off('exit', this._onProcessExit);
        this._onProcessExit = null;
      }
    })();

    return this.closePromise;
  }
}

export async function withMcpClient(options, fn) {
  const client = new McpStdioClient(options);
  try {
    await client.connect();
    return await fn(client);
  } finally {
    await client.close();
  }
}
