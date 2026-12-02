import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();

function launch(name, cwd, command, args) {
  const child = spawn(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => {
    process.stdout.write(`[${name}] ${chunk}`);
  });

  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[${name}] ${chunk}`);
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return child;
}

const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

const backend = launch('backend', path.join(ROOT, 'backend'), process.execPath, [
  tsxCli,
  'watch',
  'src/index.ts',
]);
const frontend = launch('frontend', path.join(ROOT, 'frontend'), process.execPath, [viteBin]);

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
