import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePythonRunner } from '../python-runner.js';

test('resolvePythonRunner accepts a configured interpreter with awpy', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geimeri-python-'));
  const fakePython = path.join(dir, 'fake-python');
  fs.writeFileSync(fakePython, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo Python 3.11.0; exit 0; fi\nif [ "$1" = "-c" ]; then exit 0; fi\nexit 1\n', { mode: 0o755 });
  try {
    const runner = await resolvePythonRunner(dir, { ...process.env, PYTHON: fakePython }, 'linux');
    assert.equal(runner.available, true);
    assert.equal(runner.executable, fakePython);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolvePythonRunner reports a missing interpreter without throwing', async () => {
  const runner = await resolvePythonRunner('/definitely/not/a/project', {
    PATH: '',
    PYTHON: '/definitely/missing/python'
  }, 'linux');
  assert.equal(runner.available, false);
  assert.match(runner.reason, /Python/);
});
