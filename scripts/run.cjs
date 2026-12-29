#!/usr/bin/env node
/**
 * Unified cross-platform interactive launcher, dev supervisor & task runner.
 * Usage:
 *   node scripts/run.cjs                  # Open interactive selector
 *   node scripts/run.cjs <action> [args]  # Run an action directly
 */
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '..');
const IS_WIN = process.platform === 'win32';
const FROM_PICKER = process.env.RUN_FROM_PICKER === '1';
const BACK_EXIT_CODE = 2;
const canColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
const paint = (code, s) => (canColor ? `\x1b[${code}m${s}\x1b[0m` : s);

const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

function readJson(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return null;
  }
}

function collectTestFiles(relDir, pattern) {
  const start = path.join(ROOT, relDir);
  if (!fs.existsSync(start)) return [];
  const results = [];
  const stack = [start];
  while (stack.length) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.venv') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (pattern.test(entry.name)) results.push(path.relative(ROOT, full));
    }
  }
  return results.sort();
}

const pkg = readJson('package.json') || {};
const cfg = pkg.run || {};
const NAME = pkg.name || path.basename(ROOT);

const webDir = exists('client/web') ? 'client/web' : exists('client') ? 'client' : exists('src') ? '.' : null;
const webPkg = webDir && webDir !== '.' ? readJson(`${webDir}/package.json`) : null;
const hasServer = exists('server/main.py');
const hasRequirements = exists('server/requirements.txt');
const hasDesktop = exists('client/desktop');
const hasDesktopLaunch = exists('client/desktop/launch.cjs');
const hasDesktopBuildServer = exists('client/desktop/build-server.mjs');
const hasDesktopMain = exists('client/desktop/main.cjs');
const hasExtension = exists('client/extension');
const hasMobile = exists('client/mobile');
const cliPath = exists('scripts/cli/televault.py')
  ? 'scripts/cli/televault.py'
  : exists('cli/televault.py')
    ? 'cli/televault.py'
    : null;
const hasCli = Boolean(cliPath);
const cliTestsDir = exists('scripts/cli/tests') ? 'scripts/cli/tests' : 'cli/tests';
const serverTestFiles = collectTestFiles('server/tests', /^test_.*\.py$/);
const cliTestFiles = collectTestFiles(cliTestsDir, /^test_.*\.py$/);
const clientTestFiles = webDir ? collectTestFiles(`${webDir}/tests`, /\.test\.(mjs|cjs|js)$/) : [];
const extTestFiles = collectTestFiles('client/extension/tests', /\.test\.(mjs|cjs|js|ts)$/);

const SERVER_PORT = Number(process.env.SERVER_PORT || process.env.BACKEND_PORT || cfg.serverPort || 8000);
const CLIENT_PORT = Number(process.env.CLIENT_PORT || process.env.FRONTEND_PORT || cfg.clientPort || 5173);

function quoteWinArg(arg) {
  const s = String(arg);
  if (!/[\s"&|<>^()]/.test(s)) return s;
  return `"${s.replace(/"/g, '\\"')}"`;
}

function isForeignVenv(venvDir) {
  if (!venvDir) return false;
  const resolved = path.resolve(venvDir);
  const parent = path.dirname(ROOT);
  const rel = path.relative(parent, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const owner = rel.split(path.sep)[0];
  return Boolean(owner && owner !== path.basename(ROOT) && owner !== '.venv' && owner !== 'venv');
}

function stripForeignVenvFromEnv(baseEnv) {
  const venv = baseEnv.VIRTUAL_ENV;
  if (!isForeignVenv(venv)) return { env: baseEnv, foreignVenv: null };
  const binDir = path.resolve(venv, IS_WIN ? 'Scripts' : 'bin').toLowerCase();
  const pathKey = Object.keys(baseEnv).find((k) => k.toLowerCase() === 'path') || 'PATH';
  const filteredPath = (baseEnv[pathKey] || '')
    .split(path.delimiter)
    .filter((entry) => entry && path.resolve(entry).toLowerCase() !== binDir)
    .join(path.delimiter);
  const env = { ...baseEnv, [pathKey]: filteredPath };
  delete env.VIRTUAL_ENV;
  return { env, foreignVenv: venv };
}

function readTargetPythonVersion() {
  const verFile = path.join(ROOT, 'server', '.python-version');
  if (!fs.existsSync(verFile)) return null;
  const raw = fs.readFileSync(verFile, 'utf8').trim();
  const m = raw.match(/^(\d+\.\d+)/);
  return m ? m[1] : null;
}

function getRequiredModules() {
  const reqFile = path.join(ROOT, 'server', 'requirements.txt');
  if (!fs.existsSync(reqFile)) return [];
  const txt = fs.readFileSync(reqFile, 'utf8');
  const mods = [];
  if (/\bfastapi\b/i.test(txt)) mods.push('fastapi');
  if (/\buvicorn\b/i.test(txt)) mods.push('uvicorn');
  if (/\bpydantic[-_]settings\b/i.test(txt)) mods.push('pydantic_settings');
  if (/\bsqlalchemy\b/i.test(txt)) mods.push('sqlalchemy');
  if (/\bdjango\b/i.test(txt)) mods.push('django');
  if (/\bflask\b/i.test(txt)) mods.push('flask');
  return mods;
}

function probePython(pyPath, requiredMods) {
  const checkScript = `import sys,importlib.util as u;print(f'{sys.version_info[0]}.{sys.version_info[1]}',sum(1 for m in ${JSON.stringify(requiredMods)} if u.find_spec(m)))`;
  try {
    const res = spawnSync(pyPath, ['-c', checkScript], { encoding: 'utf8', windowsHide: true, timeout: 8000 });
    if (res.status !== 0) return null;
    const [ver, scoreStr] = (res.stdout || '').trim().split(/\s+/);
    return { path: pyPath, ver: ver || '', score: Number(scoreStr) || 0, total: requiredMods.length };
  } catch {
    return null;
  }
}

let cachedPython = null;
function findPython() {
  if (cachedPython) return cachedPython;
  const targetVer = readTargetPythonVersion();
  const requiredMods = getRequiredModules();
  const localCands = [];
  for (const rel of ['.venv/Scripts/python.exe', '.venv/bin/python', 'venv/Scripts/python.exe', 'venv/bin/python']) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) localCands.push(full);
  }
  const { env } = stripForeignVenvFromEnv(process.env);
  const candidates = [...localCands];
  if (localCands.length > 0 && requiredMods.length > 0) {
    const localProbe = probePython(localCands[0], requiredMods);
    if (localProbe && localProbe.score === localProbe.total) {
      cachedPython = localCands[0];
      return cachedPython;
    }
  } else if (localCands.length > 0) {
    cachedPython = localCands[0];
    return cachedPython;
  }
  if (IS_WIN) {
    try {
      const out = execFileSync('where.exe', ['python'], { encoding: 'utf8', env, windowsHide: true });
      for (const line of out.split(/\r?\n/)) {
        const p = line.trim();
        if (p && !candidates.includes(p)) candidates.push(p);
      }
    } catch {
      // Fall back below
    }
    const localApps = process.env.LOCALAPPDATA || '';
    if (localApps) {
      const storePy = path.join(localApps, 'Microsoft', 'WindowsApps', 'python.exe');
      if (!candidates.includes(storePy)) candidates.push(storePy);
    }
  } else {
    for (const name of ['python3.12', 'python3.11', 'python3', 'python']) {
      try {
        const p = execFileSync('which', [name], { encoding: 'utf8', env }).trim();
        if (p && !candidates.includes(p)) candidates.push(p);
      } catch {
        // Not installed
      }
    }
  }

  if (candidates.length === 0) {
    cachedPython = IS_WIN ? 'python' : 'python3';
    return cachedPython;
  }

  const probed = candidates
    .map((p) => probePython(p, requiredMods))
    .filter(Boolean);

  if (probed.length > 0) {
    probed.sort((a, b) => {
      // 1. Prefer interpreter with all required server packages installed
      if (a.score !== b.score) return b.score - a.score;
      // 2. Prefer exact server/.python-version match
      const aMatch = targetVer && a.ver === targetVer ? 1 : 0;
      const bMatch = targetVer && b.ver === targetVer ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      // 3. Prefer older stable 3.11/3.12 over bleeding-edge 3.14 when tied
      return a.ver.localeCompare(b.ver);
    });
    cachedPython = probed[0].path;
    return cachedPython;
  }

  cachedPython = candidates[0];
  return cachedPython;
}

function hasRuff(py) {
  const { env } = stripForeignVenvFromEnv(process.env);
  if (spawnSync(py, ['-m', 'ruff', '--version'], { cwd: ROOT, stdio: 'ignore', env }).status === 0) {
    return { cmd: py, baseArgs: ['-m', 'ruff'] };
  }
  if (spawnSync('ruff --version', { cwd: ROOT, stdio: 'ignore', shell: IS_WIN, env }).status === 0) {
    return { cmd: 'ruff', baseArgs: [] };
  }
  return null;
}

function run(cmd, args = [], opts = {}) {
  const useShell = opts.shell ?? (IS_WIN && !path.isAbsolute(cmd) && !['node', 'python', 'python3'].includes(cmd));
  const { env: baseEnv } = stripForeignVenvFromEnv(process.env);
  const spawnOpts = {
    cwd: opts.cwd ? path.resolve(ROOT, opts.cwd) : ROOT,
    stdio: 'inherit',
    env: { ...baseEnv, ...(opts.env || {}) },
    shell: useShell,
  };
  const res = useShell
    ? spawnSync([cmd, ...args.map(quoteWinArg)].join(' '), spawnOpts)
    : spawnSync(cmd, args, spawnOpts);
  if (res.error) {
    console.error(`[${NAME}] Failed to start ${cmd}: ${res.error.message}`);
    return 1;
  }
  return res.status ?? 1;
}

function runBin(binName, args = [], opts = {}) {
  const localWin = path.join(ROOT, 'node_modules', '.bin', `${binName}.cmd`);
  const localUnix = path.join(ROOT, 'node_modules', '.bin', binName);
  if (IS_WIN && fs.existsSync(localWin)) return run(`"${localWin}"`, args, { ...opts, shell: true });
  if (!IS_WIN && fs.existsSync(localUnix)) return run(localUnix, args, { ...opts, shell: false });
  return run('npx', [binName, ...args], opts);
}

function npmRun(prefix, scriptName, extraArgs = []) {
  const args = prefix && prefix !== '.' ? ['run', scriptName, '--prefix', prefix] : ['run', scriptName];
  if (extraArgs.length) args.push('--', ...extraArgs);
  return run('npm', args);
}

// ── Dev Supervisor (merged from dev.cjs) ─────────────────────────────────────
function readEnvSettings() {
  const settings = {};
  for (const file of ['../../.env', '../../.env.local', '.env', '.env.local']) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      const quoted = match[2].match(/^(["'])(.*)\1$/);
      settings[match[1]] = quoted ? quoted[2] : match[2].split(' #')[0].trim();
    }
  }
  return settings;
}

function isPortBusy(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function stopTree(pid) {
  if (!pid) return;
  try {
    if (IS_WIN) execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
    else process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // Already exited
    }
  }
}

function getListeningPids(port) {
  const pids = new Set();
  try {
    if (IS_WIN) {
      const out = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true });
      const target = `:${port}`;
      for (const line of out.split(/\r?\n/)) {
        if (!/LISTENING/i.test(line)) continue;
        const cols = line.trim().split(/\s+/);
        if (cols.length < 5) continue;
        const pid = Number(cols[cols.length - 1]);
        if ((cols[1] || '').endsWith(target) && Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
          pids.add(pid);
        }
      }
    } else {
      const out = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
      for (const raw of out.split(/\r?\n/)) {
        const pid = Number(raw.trim());
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) pids.add(pid);
      }
    }
  } catch {
    // Nothing listening
  }
  return Array.from(pids);
}

function stopListener(port) {
  for (const pid of getListeningPids(port)) {
    stopTree(pid);
    console.log(paint('90', `[dev] Freed port ${port} (PID ${pid})`));
  }
}

function prefixStream(stream, tag, out) {
  if (!stream) return;
  let buf = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? '';
    for (const line of lines) out.write(`${tag} ${line}\n`);
  });
  stream.on('end', () => {
    if (buf) out.write(`${tag} ${buf}\n`);
  });
}

function buildSideSpec(side) {
  if (side === 'server') {
    const args = ['-u', 'server/main.py'];
    if (cfg.serverFlags) args.push('--port', String(SERVER_PORT), '--reload');
    return { cmd: findPython(), args, shell: false, port: SERVER_PORT, tag: paint('32', '[server]') };
  }
  const tag = paint('36', '[client]');
  if (cfg.useRootVite && webDir && webDir !== '.') {
    const localWin = path.join(ROOT, 'node_modules', '.bin', 'vite.cmd');
    const localUnix = path.join(ROOT, 'node_modules', '.bin', 'vite');
    const vArgs = [webDir, '--config', `${webDir}/vite.config.ts`, '--port', String(CLIENT_PORT)];
    if (cfg.strictPort) vArgs.push('--strictPort');
    if (IS_WIN && fs.existsSync(localWin)) return { cmd: `"${localWin}"`, args: vArgs, shell: true, port: CLIENT_PORT, tag };
    if (!IS_WIN && fs.existsSync(localUnix)) return { cmd: localUnix, args: vArgs, shell: false, port: CLIENT_PORT, tag };
    return { cmd: IS_WIN ? 'npx.cmd' : 'npx', args: ['vite', ...vArgs], shell: IS_WIN, port: CLIENT_PORT, tag };
  }
  if (webDir && webDir !== '.' && webPkg?.scripts?.dev) {
    const npmArgs = ['run', 'dev', '--prefix', webDir];
    if (cfg.strictPort) npmArgs.push('--', '--port', String(CLIENT_PORT), '--strictPort');
    return { cmd: IS_WIN ? 'npm.cmd' : 'npm', args: npmArgs, shell: IS_WIN, port: CLIENT_PORT, tag };
  }
  return { cmd: IS_WIN ? 'npx.cmd' : 'npx', args: ['vite', '--port', String(CLIENT_PORT)], shell: IS_WIN, port: CLIENT_PORT, tag };
}

function printDevBanner(sides) {
  const rows = sides.map((s) => {
    const label = s === 'server' ? paint('32', 'server') : paint('36', 'client');
    const url = `http://localhost:${s === 'server' ? SERVER_PORT : CLIENT_PORT}`;
    return { text: `${label}  ${paint('97', url)}`, plainLen: `${s}  ${url}`.length };
  });
  const inner = Math.max(NAME.length + 12, ...rows.map((r) => r.plainLen)) + 2;
  const title = ` ${NAME} dev `;
  const fill = Math.max(0, inner - title.length);
  console.log(`\n${paint('90', '╭─')}${paint('1;36', title)}${paint('90', `${'─'.repeat(fill)}╮`)}`);
  for (const r of rows) {
    console.log(`${paint('90', '│')} ${r.text}${' '.repeat(Math.max(0, inner - r.plainLen))}${paint('90', '│')}`);
  }
  console.log(`${paint('90', `╰${'─'.repeat(inner + 1)}╯`)}\n`);
}

async function runDev(sides, extraArgs = []) {
  const killPorts = !extraArgs.includes('--no-kill');
  for (const side of sides) {
    const port = side === 'server' ? SERVER_PORT : CLIENT_PORT;
    if (killPorts) stopListener(port);
    for (let tries = 0; (await isPortBusy(port)) && tries < 10; tries++) {
      await new Promise((done) => setTimeout(done, 300));
    }
    if (await isPortBusy(port)) {
      console.error(paint('31', `[dev] Port ${port} is already in use.`));
      return 1;
    }
  }

  printDevBanner(sides);

  const { env: cleanEnv, foreignVenv } = stripForeignVenvFromEnv(process.env);
  if (foreignVenv && sides.includes('server')) {
    console.log(paint('33', `[dev] Skipping foreign venv (${path.relative(path.dirname(ROOT), foreignVenv)}); using project/system Python.`));
  }
  const env = {
    ...cleanEnv,
    ...readEnvSettings(),
    SERVER_PORT: String(SERVER_PORT),
    BACKEND_PORT: String(SERVER_PORT),
    CLIENT_PORT: String(CLIENT_PORT),
    FRONTEND_PORT: String(CLIENT_PORT),
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    FORCE_COLOR: '1',
    WORKSPACE_SUPERVISOR_ACTIVE: '1',
  };

  return new Promise((resolve) => {
    const running = [];
    let stopping = false;
    const stop = (code = 0) => {
      if (stopping) return;
      stopping = true;
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.removeListener(signal, onSignal);
      for (const child of running) stopTree(child.pid);
      resolve(code);
    };
    const onSignal = () => stop(0);
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, onSignal);

    for (const side of sides) {
      const spec = buildSideSpec(side);
      const spawnOpts = {
        cwd: ROOT,
        env,
        shell: spec.shell,
        detached: !IS_WIN,
        stdio: ['ignore', 'pipe', 'pipe'],
      };
      const child = spec.shell
        ? spawn([spec.cmd, ...spec.args.map(quoteWinArg)].join(' '), spawnOpts)
        : spawn(spec.cmd, spec.args, spawnOpts);
      prefixStream(child.stdout, spec.tag, process.stdout);
      prefixStream(child.stderr, spec.tag, process.stderr);
      child.on('exit', (code) => {
        if (!stopping) {
          console.error(paint('31', `[dev] ${side} stopped (code ${code ?? 0}).`));
          stop(code ?? 1);
        }
      });
      child.on('error', (err) => {
        if (!stopping) {
          console.error(paint('31', `[dev] Failed to start ${side}: ${err.message}`));
          stop(1);
        }
      });
      running.push(child);
    }
  });
}

// ── Build / Test / Platform Helpers ──────────────────────────────────────────
function runVite(subcommand, extraArgs = []) {
  const portArgs = [];
  const port = subcommand === 'preview' ? (cfg.previewPort || cfg.clientPort) : cfg.clientPort;
  if (port) portArgs.push('--port', String(port));
  if (cfg.strictPort) portArgs.push('--strictPort');
  if (cfg.useRootVite && webDir && webDir !== '.') {
    return runBin('vite', [subcommand, webDir, '--config', `${webDir}/vite.config.ts`, ...portArgs, ...extraArgs]);
  }
  if (webDir && webDir !== '.' && webPkg?.scripts?.[subcommand]) return npmRun(webDir, subcommand, extraArgs);
  return runBin('vite', subcommand === 'dev' ? [...portArgs, ...extraArgs] : [subcommand, ...portArgs, ...extraArgs]);
}

function runTypecheck() {
  if (cfg.typecheckProject) return runBin('tsc', ['-p', cfg.typecheckProject, '--noEmit']);
  if (cfg.rootTypecheck) return runBin('tsc', ['--noEmit']);
  if (webDir === 'client/web') {
    const code = webPkg?.scripts?.typecheck
      ? npmRun('client/web', 'typecheck')
      : runBin('tsc', ['-p', 'client/web/tsconfig.json', '--noEmit']);
    if (code !== 0 || !hasExtension || !exists('client/extension/tsconfig.json')) return code;
    const extPkg = readJson('client/extension/package.json');
    return extPkg?.scripts?.typecheck
      ? npmRun('client/extension', 'typecheck')
      : runBin('tsc', ['-p', 'client/extension/tsconfig.json', '--noEmit']);
  }
  if (webDir === 'client') {
    if (webPkg?.scripts?.typecheck) return npmRun('client', 'typecheck');
    if (exists('client/tsconfig.json')) return runBin('tsc', ['-p', 'client/tsconfig.json', '--noEmit']);
  }
  return runBin('tsc', ['--noEmit']);
}

function runBuildClient() {
  if (cfg.useRootVite && webDir && webDir !== '.') {
    return runBin('vite', ['build', webDir, '--config', `${webDir}/vite.config.ts`]);
  }
  if (webDir && webDir !== '.' && webPkg?.scripts?.build) return npmRun(webDir, 'build');
  if (cfg.tscBuild) {
    const tc = runBin('tsc', ['-b']);
    if (tc !== 0) return tc;
  }
  return runBin('vite', ['build']);
}

const desktopEnv = () => (cfg.desktopAppUrl ? { APP_URL: cfg.desktopAppUrl } : {});
const ACTIONS = [];
const addAction = (id, label, fn, aliases = []) => ACTIONS.push({ id, label, fn, aliases });

if (hasServer && webDir) {
  addAction('dev', 'Start dev server (server + client)', (args) => runDev(['server', 'client'], args));
  addAction('dev:client', 'Start web client only', (args) => runDev(['client'], args));
  addAction('dev:server', 'Start Python API server only', (args) => runDev(['server'], args));
} else if (webDir) {
  addAction('dev', 'Start dev server', (args) => runVite('dev', args));
} else if (hasServer) {
  addAction('dev', 'Start Python API server', (args) => runDev(['server'], args));
}

if (webDir) {
  addAction('build', hasExtension ? 'Build web client + extension' : 'Build production bundle', () => {
    const code = runBuildClient();
    return code === 0 && hasExtension ? npmRun('client/extension', 'build') : code;
  });
}
if (hasExtension) {
  addAction('build:client', 'Build web client only', () => runBuildClient(), ['build:frontend']);
  addAction('build:extension', 'Build browser extension', () => npmRun('client/extension', 'build'));
}
if (webDir) {
  addAction('preview', 'Preview production build', (args) => runVite('preview', args));
  addAction('typecheck', 'Run TypeScript typecheck', () => runTypecheck());
  addAction('lint', hasServer ? 'Lint (TypeScript + Python)' : 'Lint (TypeScript check)', () => {
    const tsCode = runTypecheck();
    if (tsCode !== 0 || !hasServer) return tsCode;
    const ruff = hasRuff(findPython());
    if (!ruff) {
      console.log(`[${NAME}] Note: ruff not found, skipped Python lint.`);
      return 0;
    }
    return run(ruff.cmd, [...ruff.baseArgs, 'check', 'server', '--select', 'E9,F63,F7,F82']);
  });
}

addAction('test', 'Run tests', (args) => {
  const py = findPython();
  let ran = false;
  if (serverTestFiles.length || cliTestFiles.length) {
    ran = true;
    const targets = [...(serverTestFiles.length ? ['server/tests'] : []), ...(cliTestFiles.length ? [cliTestsDir] : [])];
    const pArgs = cfg.pytestArgs ? ['-m', 'pytest', ...cfg.pytestArgs, ...args] : ['-m', 'pytest', ...targets, '-v', ...args];
    const code = run(py, pArgs, { cwd: cfg.pytestCwd });
    if (code !== 0) return code;
  }
  if (clientTestFiles.length) {
    ran = true;
    const code = run('node', ['--test', ...clientTestFiles]);
    if (code !== 0) return code;
  }
  if (extTestFiles.length) {
    ran = true;
    const code = run('node', ['--test', ...extTestFiles]);
    if (code !== 0) return code;
  }
  if (!ran) console.log(`[${NAME}] No tests configured yet.`);
  return 0;
});

if (extTestFiles.length) {
  addAction('test:ext', 'Run browser extension tests', () => run('node', ['--test', ...extTestFiles]));
}

if (hasDesktop) {
  addAction('desktop:dev', 'Launch Electron desktop app', () => {
    if (hasDesktopLaunch) {
      const b = runBuildClient();
      return b !== 0 ? b : run('node', ['client/desktop/launch.cjs', '--dev'], { env: desktopEnv() });
    }
    if (cfg.desktopBuildOnDev !== false && hasDesktopMain) {
      const b = runBuildClient();
      return b !== 0 ? b : runBin('electron', ['client/desktop/main.cjs'], { env: desktopEnv() });
    }
    return runBin('electron', ['.'], { env: desktopEnv() });
  });
  if (hasDesktopLaunch) {
    addAction('desktop:smoke', 'Run desktop smoke test', () => {
      const b = runBuildClient();
      return b !== 0 ? b : run('node', ['client/desktop/launch.cjs', '--smoke'], { env: desktopEnv() });
    });
  }
  if (hasDesktopBuildServer) {
    addAction('desktop:build-server', 'Build desktop server bundle', () => run('node', ['client/desktop/build-server.mjs']));
  }
  if (exists('client/desktop/electron-builder.json')) {
    addAction('desktop:dir', 'Package unpacked Electron folder', () => {
      const b = runBuildClient();
      return b !== 0 ? b : runBin('electron-builder', cfg.desktopDirArgs || ['--dir', '--config', 'client/desktop/electron-builder.json'], { env: desktopEnv() });
    });
  }
  addAction('desktop:win', 'Build Windows Electron installer', () => {
    const b = runBuildClient();
    if (b !== 0) return b;
    if (hasDesktopBuildServer) {
      const s = run('node', ['client/desktop/build-server.mjs']);
      if (s !== 0) return s;
    }
    return runBin('electron-builder', cfg.desktopWinArgs || ['--win', '--config', 'client/desktop/electron-builder.json'], { env: desktopEnv() });
  }, ['desktop:package']);
  if (cfg.freezeBackendArgs) {
    addAction('desktop:freeze-backend', 'Freeze Python backend (PyInstaller)', () => run('pyinstaller', cfg.freezeBackendArgs));
  }
}

if (hasMobile) {
  addAction('mobile:sync', 'Build web & sync Capacitor Android', () => {
    const b = runBuildClient();
    return b !== 0 ? b : runBin('cap', ['sync', 'android']);
  }, ['android:sync']);
  addAction('mobile:open', 'Open Android project in Android Studio', () => runBin('cap', ['open', 'android']), ['android:open']);
  addAction('mobile:run', 'Run Android app via Capacitor', () => runBin('cap', ['run', 'android']), ['android:run']);
}

if (hasCli) {
  addAction('cli', 'Run TeleVault Python CLI', (args) => run(findPython(), [cliPath, ...args]));
  if (cfg.cliExeArgs) addAction('cli:exe', 'Build standalone CLI executable', () => run('pyinstaller', cfg.cliExeArgs));
}

if (hasRequirements) {
  addAction('install:python', 'Install Python dependencies', () =>
    run(findPython(), ['-m', 'pip', 'install', '-r', 'server/requirements.txt']),
  );
}

addAction('clean', 'Remove build outputs', () => {
  const targets = cfg.cleanPaths || ['dist', 'client/dist', 'client/web/dist', 'client/extension/dist', 'dist-electron', 'release', 'server.js'];
  let removed = 0;
  for (const rel of targets) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) {
      fs.rmSync(full, { recursive: true, force: true });
      console.log(`[${NAME}] Removed ${rel}`);
      removed++;
    }
  }
  if (!removed) console.log(`[${NAME}] Nothing to clean.`);
  return 0;
});

const findAction = (id) => ACTIONS.find((a) => a.id === id || a.aliases.includes(id));

// ── Boxed Interactive Arrow-Key Selector ─────────────────────────────────────
function actionColor(id) {
  if (id.startsWith('dev')) return '32';
  if (id.startsWith('build') || id === 'preview') return '36';
  if (id === 'typecheck' || id === 'lint' || id.startsWith('test')) return '33';
  if (id.startsWith('desktop') || id.startsWith('mobile') || id.startsWith('cli')) return '35';
  return '90';
}

function fit(text, max) {
  if (max <= 0) return '';
  if (text.length <= max) return text;
  return max <= 1 ? text.slice(0, max) : `${text.slice(0, max - 1)}…`;
}

function selectMenu({ title, subtitle, items }) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    let cursor = 0;
    let scroll = 0;
    let rendered = 0;
    let closed = false;

    const restore = () => stdout.write('\x1b[?25h');
    const clearBlock = () => {
      if (rendered > 0) {
        stdout.write(`\x1b[${rendered}A\x1b[J`);
        rendered = 0;
      }
    };

    const render = () => {
      if (closed) return;
      clearBlock();
      const cols = Math.max(40, (stdout.columns || 80) - 1);
      const idCol = Math.max(...items.map((it) => it.id.length)) + 2;
      const maxDesc = Math.max(...items.map((it) => (it.desc || '').length));
      const boxW = Math.min(cols, Math.max(46, Math.min(cols, idCol + maxDesc + 6)));
      const innerW = boxW - 4;
      const descW = Math.max(6, innerW - idCol - 2);

      const headerBar = ` ${title} `;
      const topFill = Math.max(0, boxW - headerBar.length - 3);
      const topBorder = `${paint('90', '╭─')}${paint('1;36', fit(headerBar, boxW - 3))}${paint('90', `${'─'.repeat(topFill)}╮`)}`;
      const botBorder = paint('90', `╰${'─'.repeat(Math.max(0, boxW - 2))}╯`);
      const sepLine = paint('90', `├${'─'.repeat(Math.max(0, boxW - 2))}┤`);
      const side = paint('90', '│');

      const mainItems = items.filter((it) => !it.footer);
      const footerItems = items.filter((it) => it.footer);

      const chromeRows = 2 + (subtitle ? 1 : 0) + (footerItems.length ? footerItems.length + 1 : 0) + 1;
      const win = Math.max(4, Math.min(mainItems.length, (stdout.rows || 24) - chromeRows - 2));

      if (cursor < mainItems.length) {
        if (cursor < scroll) scroll = cursor;
        if (cursor >= scroll + win) scroll = cursor - win + 1;
      }
      scroll = Math.max(0, Math.min(scroll, Math.max(0, mainItems.length - win)));

      const padRow = (plainText, styledText) => `${side} ${styledText}${' '.repeat(Math.max(0, innerW - plainText.length))} ${side}`;

      const renderItem = (item, active) => {
        const prefix = active ? '› ' : '  ';
        const idText = fit(item.id, idCol).padEnd(idCol);
        const descPlain = fit(item.desc || '', descW);
        const plainFull = `${prefix}${idText}${descPlain}`;
        const pad = ' '.repeat(Math.max(0, innerW - plainFull.length));

        if (active) {
          const idColor = item.footer ? '1;97' : `1;${actionColor(item.id)}`;
          const styled = canColor
            ? `\x1b[48;5;237m ${paint('1;36', '›')} ${paint(idColor, idText)}${paint('97', descPlain)}${pad} \x1b[0m`
            : ` ${prefix}${idText}${descPlain}${pad} `;
          return `${side}${styled}${side}`;
        }
        if (item.footer) return padRow(plainFull, `  ${paint('90', idText)}${paint('90', descPlain)}`);
        return padRow(plainFull, `  ${paint(actionColor(item.id), idText)}${paint('90', descPlain)}`);
      };

      const lines = [topBorder];
      if (subtitle) {
        const sub = fit(subtitle, innerW);
        lines.push(padRow(sub, paint('90', sub)));
      }
      if (scroll > 0) {
        const upTxt = fit(`  ↑ ${scroll} more`, innerW);
        lines.push(padRow(upTxt, paint('90', upTxt)));
      }
      const end = Math.min(mainItems.length, scroll + win);
      for (let i = scroll; i < end; i++) lines.push(renderItem(mainItems[i], i === cursor));
      const below = mainItems.length - end;
      if (below > 0) {
        const dnTxt = fit(`  ↓ ${below} more`, innerW);
        lines.push(padRow(dnTxt, paint('90', dnTxt)));
      }
      if (footerItems.length) {
        lines.push(sepLine);
        footerItems.forEach((item, fi) => lines.push(renderItem(item, mainItems.length + fi === cursor)));
      }
      lines.push(botBorder);
      const hint = FROM_PICKER
        ? '  ↑/↓ move  ·  Enter select  ·  ←/Esc back  ·  q quit'
        : '  ↑/↓ move  ·  Enter select  ·  Esc/q quit';
      lines.push(paint('90', fit(hint, cols)));

      stdout.write(`${lines.join('\n')}\n`);
      rendered = lines.length;
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      stdin.removeListener('keypress', onKey);
      stdout.removeListener('resize', render);
      process.removeListener('exit', restore);
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      restore();
    };

    const finish = (result, message) => {
      clearBlock();
      cleanup();
      if (message) stdout.write(`${message}\n`);
      resolve(result);
    };

    const onKey = (_str, key = {}) => {
      if ((key.ctrl && key.name === 'c') || key.name === 'q') return finish({ kind: 'quit' }, '');
      if (key.name === 'escape' || key.name === 'left' || key.name === 'backspace') {
        return finish({ kind: FROM_PICKER ? 'back' : 'quit' }, '');
      }
      if (key.name === 'up' || key.name === 'k') { cursor = (cursor - 1 + items.length) % items.length; return render(); }
      if (key.name === 'down' || key.name === 'j') { cursor = (cursor + 1) % items.length; return render(); }
      if (key.name === 'home') { cursor = 0; return render(); }
      if (key.name === 'end') { cursor = items.length - 1; return render(); }
      if (key.name === 'return' || key.name === 'enter' || key.name === 'space' || key.name === 'right') {
        const chosen = items[cursor];
        if (chosen.isBack) return finish({ kind: 'back' }, '');
        if (chosen.isQuit) return finish({ kind: 'quit' }, '');
        return finish({ kind: 'action', item: chosen }, `${paint('1;36', '›')} ${paint('1;97', title)} ${paint('90', '→')} ${paint('1;32', chosen.id)}\n`);
      }
    };

    readline.emitKeypressEvents(stdin);
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdout.write('\x1b[?25l');
    process.on('exit', restore);
    stdout.on('resize', render);
    stdin.on('keypress', onKey);
    render();
  });
}

async function main() {
  const [, , actionId, ...rest] = process.argv;
  if (actionId) {
    const action = findAction(actionId);
    if (!action) {
      console.error(`[${NAME}] Unknown action "${actionId}". Available: ${ACTIONS.map((a) => a.id).join(', ')}`);
      process.exit(1);
    }
    process.exit(await action.fn(rest));
  }
  if (!process.stdin.isTTY) {
    console.log(`Usage: node scripts/run.cjs <action>\nAvailable: ${ACTIONS.map((a) => a.id).join(', ')}`);
    process.exit(0);
  }
  const stack = [
    webDir ? `web: ${webDir}` : null,
    hasServer ? 'py' : null,
    hasDesktop ? 'desktop' : null,
    hasExtension ? 'ext' : null,
    hasMobile ? 'mobile' : null,
    hasCli ? 'cli' : null,
  ].filter(Boolean);

  const items = [
    ...ACTIONS.map((a) => ({ id: a.id, desc: a.label, fn: a.fn })),
    ...(FROM_PICKER
      ? [{ id: '← Back', desc: 'Return to project picker', isBack: true, footer: true }]
      : [{ id: 'Quit', desc: 'Exit launcher', isQuit: true, footer: true }]),
  ];

  const res = await selectMenu({ title: NAME, subtitle: stack.join(' · '), items });
  if (res.kind === 'back') process.exit(BACK_EXIT_CODE);
  if (res.kind !== 'action') process.exit(0);
  process.exit(await res.item.fn([]));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
