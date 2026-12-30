#!/usr/bin/env node
import process from 'node:process';
import { runCli } from '../src/cli.mjs';

function writeAll(stream, text) {
  return new Promise((resolve) => {
    if (!text) return resolve();
    const ok = stream.write(text, 'utf8');
    if (ok) return resolve();
    stream.once('drain', resolve);
  });
}

process.stdout.on('error', (err) => {
  if (err && err.code === 'EPIPE') {
    process.exit(0);
  }
});

process.stderr.on('error', (err) => {
  if (err && err.code === 'EPIPE') {
    process.exit(0);
  }
});

const result = await runCli(process.argv.slice(2));
if (result.stdout) {
  await writeAll(process.stdout, result.stdout);
}
if (result.stderr) {
  await writeAll(process.stderr, result.stderr);
}
process.exitCode = result.exitCode;
