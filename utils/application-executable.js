/** Bounded, read-only Windows application discovery. No work is performed on import. */
import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'

// Query only the selected application paths; never execute registry command strings or read Toolbox accounts/settings.
// Names and relative paths are closed constants, never caller-provided PowerShell source.
const profiles = {
  idea: {exe: 'idea64.exe', relative: 'bin\\idea64.exe', registryName: '^IntelliJ IDEA(?:\\s|$)', folder: /^(?:IntelliJ[ -]?IDEA|idea(?:IU|IC)?(?:[- .]|$))/i, legacy: /^IDEA-(?:U|C)$/i},
  clion: {exe: 'clion64.exe', relative: 'bin\\clion64.exe', registryName: '^CLion(?:\\s|$)', folder: /^CLion(?:[- .]|$)/i, legacy: /^CLion$/i},
  androidStudio: {exe: 'studio64.exe', relative: 'bin\\studio64.exe', registryName: '^Android Studio(?:\\s|$)', folder: /^Android Studio(?:[- .]|$)/i},
  vscode: {exe: 'Code.exe', relative: 'Code.exe', registryName: '^(?:Microsoft )?Visual Studio Code(?: \\(User\\))?$', folder: /^Microsoft VS Code$/i},
  visualStudio: {exe: 'devenv.exe', relative: 'Common7\\IDE\\devenv.exe', registryName: '^(?:Microsoft )?Visual Studio (?:Community|Professional|Enterprise|[0-9])'},
  chrome: {exe: 'chrome.exe', relative: 'Application\\chrome.exe', registryName: '^Google Chrome$', standard: [['program', 'Google\\Chrome'], ['local', 'Google\\Chrome']]},
  thonny: {exe: 'thonny.exe', relative: 'thonny.exe', registryName: '^Thonny(?:\\s|$)', standard: []},
  navicat: {exe: 'navicat.exe', relative: 'navicat.exe', registryName: '^Navicat Premium(?:\\s|$)', standard: [], versioned: [['program', 'PremiumSoft', /^Navicat Premium(?: |$)/i]]},
  quickq: {exe: 'QuickQ.exe', relative: 'QuickQ.exe', registryName: '^QuickQ(?:\\s|$)', standard: [['local', 'QuickQ']]},
  winmtr: {exe: 'WinMTR.exe', relative: 'WinMTR.exe', registryName: '^WinMTR(?:\\s|$)', standard: []},
  tim: {exe: 'QQScLauncher.exe', relative: 'Bin\\QQScLauncher.exe', registryName: '^(?:Tencent )?TIM(?:\\s|$)', standard: [['program', 'Tencent\\TIM']]},
  qqmusic: {exe: 'QQMusic.exe', relative: 'QQMusic.exe', registryName: '^(?:QQMusic|QQ音乐)(?:\\s|$)', standard: [['program', 'Tencent\\QQMusic']], versioned: [['program', 'Tencent\\QQMusic', /^QQMusic/i]]},
  xshell: {exe: 'Xshell.exe', relative: 'Xshell.exe', registryName: '^Xshell(?:\\s|$)', standard: [], versioned: [['program', 'NetSarang', /^Xshell(?: |$)/i]]},
  dockerDesktop: {exe: 'Docker Desktop.exe', relative: 'Docker Desktop.exe', registryName: '^Docker Desktop$', standard: [['program', 'Docker\\Docker']]},
  dockerCli: {exe: 'DockerCli.exe', relative: 'DockerCli.exe', registryName: '^Docker Desktop$', standard: [['program', 'Docker\\Docker']]},
  wezterm: {exe: 'wezterm-gui.exe', relative: 'wezterm-gui.exe', registryName: '^WezTerm(?:\\s|$)', standard: [['program', 'WezTerm']]},
  winscp: {exe: 'WinSCP.exe', relative: 'WinSCP.exe', registryName: '^WinSCP(?:\\s|$)', standard: [['program', 'WinSCP']]},
}
const discoveryScript = profile => String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$results = @()
foreach ($hive in @('HKCU:', 'HKLM:')) {
  foreach ($view in @('SOFTWARE', 'SOFTWARE\WOW6432Node')) {
    $base = "$hive\$view\Microsoft\Windows\CurrentVersion"
    try {
      $key = Get-Item -LiteralPath ($base + '\App Paths\' + '${profile.exe}') -ErrorAction Stop
      $results += @{ path = $key.GetValue(''); rank = 0; version = '' }
    } catch {}
    Get-ChildItem -LiteralPath "$base\Uninstall" | ForEach-Object {
      try {
        $name = $_.GetValue('DisplayName')
        if ($name -match '${profile.registryName}') {
          $location = $_.GetValue('InstallLocation')
          if ($location) { $results += @{ path = (Join-Path $location '${profile.relative}'); rank = 1; version = $_.GetValue('DisplayVersion') } }
          $icon = $_.GetValue('DisplayIcon')
          if ($icon) { $results += @{ path = $icon; rank = 1; version = $_.GetValue('DisplayVersion') } }
        }
      } catch {}
    }
  }
}
Get-Process -Name '${profile.exe.slice(0, -4)}' | ForEach-Object {
  try { if ($_.Path) { $results += @{ path = $_.Path; rank = 2; version = $_.FileVersion } } } catch {}
}
ConvertTo-Json -InputObject @($results) -Compress
`

function readSystemCandidates(profile, run, env) {
  return new Promise(resolve => {
    const executable = path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    try {
      run(executable, ['-NoProfile', '-NonInteractive', '-Command', discoveryScript(profile)],
        {windowsHide: true, timeout: 5000, maxBuffer: 256 * 1024, encoding: 'utf8'}, (error, stdout) => {
          if (error) return resolve([])
          try { const rows = JSON.parse(stdout.trim()); resolve(Array.isArray(rows) ? rows : []) } catch { resolve([]) }
        })
    } catch { resolve([]) }
  })
}

/** The factory keeps cache scoped to this command and permits side-effect-free verification. */
export function createApplicationExecutableResolver(application, {fileSystem = fs, run = execFile, env = process.env, platform = process.platform, now = Date.now, shellSafe = true} = {}) {
  const profile = Object.hasOwn(profiles, application) ? profiles[application] : null
  if (!profile) throw new TypeError('Unsupported application')
  const p = path.win32
  let cached, pending, previousOverride
  const clean = value => typeof value === 'string' ? value.trim().replace(/^"([^"]+)"(?:,\s*-?\d+)?$/, '$1').replace(/,\s*-?\d+$/, '') : ''
  const isFile = file => {
    try { return Boolean(file && (p.isAbsolute(file) || path.isAbsolute(file)) && !/["\r\n\0]/.test(file) && (!shellSafe || !/[%!]/.test(file)) && fileSystem.statSync(file).isFile()) } catch { return false }
  }
  const versionOf = candidate => {
    try {
      const installRoot = p.resolve(candidate.path, ...profile.relative.split('\\').map(() => '..'))
      const infoFile = p.join(installRoot, 'product-info.json')
      if (fileSystem.statSync(infoFile).size < 128 * 1024) {
        const info = JSON.parse(fileSystem.readFileSync(infoFile, 'utf8'))
        if (typeof info.version === 'string') return info.version
      }
    } catch {}
    return candidate.version || p.basename(p.dirname(p.dirname(candidate.path)))
  }
  const discover = async () => {
    if (platform !== 'win32') return null
    let directoryBudget = 64
    const directories = directory => {
      if (directoryBudget-- <= 0) return []
      try { return fileSystem.readdirSync(directory, {withFileTypes: true}).filter(entry => entry.isDirectory()).slice(0, 100).map(entry => p.join(directory, entry.name)) } catch { return [] }
    }
    // vswhere is part of an existing Visual Studio installer; never download it here.
    if (application === 'visualStudio') {
      const installerRoots = [env['ProgramFiles(x86)'], env.ProgramFiles, 'C:\\Program Files (x86)'].filter(Boolean)
      for (const root of new Set(installerRoots)) {
        const tool = p.join(root, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe')
        if (!isFile(tool)) continue
        const rows = await new Promise(resolve => {
          try {
            run(tool, ['-legacy', '-latest', '-property', 'installationPath', '-utf8'], {windowsHide: true, timeout: 5000, maxBuffer: 64 * 1024, encoding: 'utf8'}, (error, stdout) => resolve(error ? [] : String(stdout).trim().split(/\r?\n/)))
          } catch { resolve([]) }
        })
        const found = rows.map(clean).filter(Boolean).map(root => p.join(root, profile.relative)).find(file => p.basename(file).toLowerCase() === 'devenv.exe' && isFile(file))
        if (found) return found
      }
    }
    let candidates = (await readSystemCandidates(profile, run, env)).filter(row => row && [0, 1, 2].includes(row.rank))
    const addInstall = directory => {
      if (candidates.length < 512) candidates.push({path: p.join(directory, profile.relative), rank: 3, version: application === 'visualStudio' ? p.basename(p.dirname(directory)) : p.basename(directory)})
    }
    const programRoots = [...new Set([env.ProgramW6432, env.ProgramFiles || 'C:\\Program Files', env['ProgramFiles(x86)']].filter(Boolean))]
    if (application === 'visualStudio') {
      for (const root of programRoots) {
        for (const year of directories(p.join(root, 'Microsoft Visual Studio'))) {
          for (const edition of directories(year)) addInstall(edition)
        }
      }
    } else if (profile.standard) {
      const rootsFor = kind => kind === 'local' ? [env.LOCALAPPDATA].filter(Boolean) : programRoots
      for (const [kind, relative] of profile.standard) {
        for (const root of rootsFor(kind)) addInstall(p.join(root, relative))
      }
      for (const [kind, relative, prefix] of profile.versioned || []) {
        for (const root of rootsFor(kind)) {
          for (const directory of directories(p.join(root, relative))) {
            if (prefix.test(p.basename(directory))) addInstall(directory)
          }
        }
      }
    } else if (application === 'vscode') {
      if (env.LOCALAPPDATA) addInstall(p.join(env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code'))
      for (const root of programRoots) addInstall(p.join(root, 'Microsoft VS Code'))
    } else {
      const roots = programRoots.map(root => p.join(root, application === 'androidStudio' ? 'Android' : 'JetBrains'))
      if (env.LOCALAPPDATA) roots.push(p.join(env.LOCALAPPDATA, 'Programs'))
      for (const root of new Set(roots)) {
        for (const directory of directories(root)) {
          if (profile.folder.test(p.basename(directory))) addInstall(directory)
        }
      }
      // Legacy Toolbox: apps / product / channel / build, never a recursive drive search.
      if (env.LOCALAPPDATA && profile.legacy) {
        const legacyRoot = p.join(env.LOCALAPPDATA, 'JetBrains', 'Toolbox', 'apps')
        for (const product of directories(legacyRoot).filter(dir => profile.legacy.test(p.basename(dir)))) {
          addInstall(product)
          for (const channel of directories(product)) {
            addInstall(channel)
            for (const build of directories(channel)) addInstall(build)
          }
        }
      }
    }
    const seen = new Set()
    candidates.sort((a, b) => a.rank - b.rank)
    candidates = candidates.map(row => ({...row, path: clean(row.path)})).filter(row => {
      const key = row.path.toLowerCase()
      if (seen.has(key) || p.basename(row.path).toLowerCase() !== profile.exe.toLowerCase() || !isFile(row.path)) return false
      seen.add(key)
      return true
    }).map(row => ({...row, version: versionOf(row)}))
    // Prefer registration over running-process paths, then fixed roots. Within a tier,
    // choose the highest numeric version (including EAP), with a stable path tie-break.
    const numbers = value => (String(value).match(/\d+(?:\.\d+)*/) || ['0'])[0].split('.').map(Number)
    candidates.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      const av = numbers(a.version), bv = numbers(b.version)
      for (let i = 0; i < Math.max(av.length, bv.length); i++) {
        const difference = (bv[i] || 0) - (av[i] || 0)
        if (difference) return difference
      }
      return a.path.toLowerCase().localeCompare(b.path.toLowerCase(), 'en')
    })
    return candidates[0]?.path || null
  }
  const resolve = async configured => {
    const override = clean(configured)
    if (previousOverride !== override) { cached = undefined; previousOverride = override }
    if (isFile(override)) return override
    if (cached?.key === override && cached.expires > now() && (!cached.path || isFile(cached.path))) return cached.path
    if (pending?.key === override) return pending.promise
    const promise = discover().then(file => {
      cached = {key: override, path: file, expires: now() + (file ? 60000 : 15000)}
      return file
    }).finally(() => { if (pending?.promise === promise) pending = undefined })
    pending = {key: override, promise}
    return promise
  }
  return async (configured, fallbackCandidates = []) =>
    await resolve(configured) || fallbackCandidates.map(clean).find(isFile) || null
}

// Shared helpers can reuse bounded caches without introducing settings or global discovery scans.
const resolvers = new Map()
export function resolveApplicationExecutable(application, configured = '', fallbackCandidates = [], {shellSafe = true} = {}) {
  const key = application + ':' + shellSafe
  if (!resolvers.has(key)) resolvers.set(key, createApplicationExecutableResolver(application, {shellSafe}))
  return resolvers.get(key)(configured, fallbackCandidates)
}
