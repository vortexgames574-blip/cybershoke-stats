import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Finds a usable Python interpreter with awpy installed.
 * PYTHON may point to a custom interpreter; otherwise the project venv and
 * standard system launchers are checked in that order.
 */
export async function resolvePythonRunner(projectDir, env = process.env, platform = process.platform) {
  const candidates = [];
  const add = (executable, prefixArgs = []) => {
    if (!executable) return;
    const key = `${executable}\0${prefixArgs.join('\0')}`;
    if (!candidates.some(item => item.key === key)) candidates.push({ executable, prefixArgs, key });
  };

  if (env.PYTHON) add(env.PYTHON);

  const localPython = platform === 'win32'
    ? path.join(projectDir, 'venv', 'Scripts', 'python.exe')
    : path.join(projectDir, 'venv', 'bin', 'python');
  if (fs.existsSync(localPython)) add(localPython);

  const dotPython = path.join(projectDir,'.venv',...(platform==='win32'?['Scripts','python.exe']:['bin','python']));
  if(fs.existsSync(dotPython))add(dotPython);
  if (platform === 'win32') {
    add('py', ['-3']);
    add('python');
  } else {
    add('python3');
    add('python');
  }

  let pythonFound = false;
  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate.executable, [...candidate.prefixArgs, '--version'], {
        env, windowsHide: true, timeout: 10000, encoding: 'utf8'
      });
      pythonFound = true;
      try {
        await execFileAsync(candidate.executable, [...candidate.prefixArgs, '-c', 'from awpy import Demo; assert callable(getattr(Demo, "load", None))'], {
          env, windowsHide: true, timeout: 15000, encoding: 'utf8'
        });
        return { ...candidate, available: true };
      } catch {
        // Keep looking: another interpreter may have awpy installed.
      }
    } catch {
      // Candidate is not installed or cannot be started.
    }
  }

  return {
    available: false,
    reason: pythonFound
      ? 'Python найден, но пакет awpy не установлен ни в одном проверенном интерпретаторе.'
      : 'Не найден Python. Установите Python 3.11+ или создайте локальное окружение venv.'
  };
}

export async function runDemoParser(runner, scriptPath, demoPath, outputPath, options = {}) {
  if (!runner?.available) throw new Error(runner?.reason || 'Python-парсер недоступен.');
  return execFileAsync(
    runner.executable,
    [...runner.prefixArgs, scriptPath, demoPath, outputPath],
    {
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1'
      },
      windowsHide: true,
      timeout: options.timeout ?? 30 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
      encoding: 'utf8'
    }
  );
}
