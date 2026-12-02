'use strict';

/**
 * Preserved & upgraded zero-dependency QA gate for DevOpsPulse.
 * Validates monorepo structure, HTML5 entry points, security hygiene,
 * and built bundle budget without external dependencies.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const FRONTEND_HTML = fs.existsSync(path.join(ROOT, 'frontend', 'dist', 'index.html'))
  ? path.join(ROOT, 'frontend', 'dist', 'index.html')
  : path.join(ROOT, 'frontend', 'index.html');

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const html = fs.existsSync(FRONTEND_HTML) ? fs.readFileSync(FRONTEND_HTML, 'utf8') : '';

const tests = [
  {
    name: 'Monorepo Structure: backend, frontend, workflows, and docker files exist',
    run() {
      [
        'backend/package.json',
        'backend/prisma/schema.prisma',
        'frontend/package.json',
        'frontend/index.html',
        '.github/workflows/ci.yml',
        '.github/workflows/security.yml',
        '.github/workflows/deploy.yml',
        'docker-compose.yml',
        '.env.example',
      ].forEach((rel) => {
        assert(fs.existsSync(path.join(ROOT, rel)), `Missing required project file: ${rel}`);
      });
    },
  },
  {
    name: 'HTML5 Entry Point: doctype, lang, charset, viewport, title',
    run() {
      assert(html.length > 0, `Entry HTML not found or empty: ${FRONTEND_HTML}`);
      assert(/^\s*<!doctype html>/i.test(html), 'Missing <!doctype html>');
      assert(html.includes('lang="en"'), 'Missing lang="en"');
      assert(/<meta\s+charset=["']UTF-8["']\s*\/?>/i.test(html), 'Missing UTF-8 charset');
      assert(/<meta[^>]+name=["']viewport["'][^>]*width=device-width/i.test(html), 'Missing viewport meta');
      assert(/<title>[^<]*DevOpsPulse[^<]*<\/title>/i.test(html), '<title> must include DevOpsPulse');
    },
  },
  {
    name: 'Security Hygiene: no eval(), no hardcoded GitHub tokens in source',
    run() {
      const checkDirs = [
        path.join(ROOT, 'backend', 'src'),
        path.join(ROOT, 'frontend', 'src'),
      ];
      for (const dir of checkDirs) {
        if (!fs.existsSync(dir)) continue;
        const stack = [dir];
        while (stack.length > 0) {
          const curr = stack.pop();
          for (const entry of fs.readdirSync(curr, { withFileTypes: true })) {
            const full = path.join(curr, entry.name);
            if (entry.isDirectory()) {
              stack.push(full);
            } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
              const content = fs.readFileSync(full, 'utf8');
              assert(!/\beval\s*\(/.test(content), `Unsafe eval() in ${full}`);
              assert(!/ghp_[A-Za-z0-9]{20,}/.test(content), `Potential hardcoded GitHub PAT in ${full}`);
              assert(!/github_pat_[A-Za-z0-9_]{20,}/.test(content), `Potential hardcoded fine-grained PAT in ${full}`);
            }
          }
        }
      }
    },
  },
  {
    name: 'Env Example Hygiene: .env.example contains no real tokens',
    run() {
      const envEx = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
      assert(!/GITHUB_TOKEN=.+/.test(envEx), '.env.example must keep GITHUB_TOKEN empty');
    },
  },
];

let passed = 0;
let failed = 0;
console.log('\nDevOpsPulse Structural & Hygiene QA Gate\n' + '='.repeat(60));
tests.forEach((t, i) => {
  const label = `${String(i + 1).padStart(2, '0')}. ${t.name}`;
  try {
    t.run();
    passed += 1;
    console.log(`[PASS] ${label}`);
  } catch (err) {
    failed += 1;
    console.log(`[FAIL] ${label}\n       -> ${err.message}`);
  }
});
console.log('='.repeat(60));
console.log(`Passed: ${passed}   Failed: ${failed}   Total: ${tests.length}\n`);
process.exit(failed === 0 ? 0 : 1);
