import { spawn } from 'node:child_process'
import { access, readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(SCRIPT_DIR, '..')
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const SYNTAX_ROOTS = ['backend', 'electron', 'scripts']
const GENERAL_IGNORED_DIRS = new Set(['node_modules', '.git'])
const BACKEND_IGNORED_DIRS = new Set([
  ...GENERAL_IGNORED_DIRS,
  'data',
  'covers',
  'uploads',
])
const DIST_DIR = path.join(ROOT, 'frontend', 'dist')
const REQUIRED_DIST_DIRS = ['fonts', 'pdfjs']
const FORBIDDEN_HOSTS = ['googleapis.com', 'gstatic.com']

const CHECK_DEFINITIONS = [
  {
    id: 'syntax',
    label: 'Backend, Electron, and scripts syntax check',
    run: runSyntaxCheck,
  },
  {
    id: 'lint',
    label: 'Frontend ESLint',
    run: () => runFrontendScript('lint'),
  },
  {
    id: 'smoke',
    label: 'Backend smoke test',
    command: NPM,
    args: ['--prefix', 'backend', 'test'],
  },
  {
    id: 'build',
    label: 'Frontend production build',
    run: () => runFrontendScript('build'),
  },
  {
    id: 'offline',
    label: 'Offline asset audit',
    run: runOfflineAudit,
  },
]

function parseArgs(argv) {
  const options = { only: null, skipBuild: false, verbose: false, help: false }

  for (const arg of argv) {
    if (arg === '--verbose') {
      options.verbose = true
    } else if (arg === '--skip-build') {
      options.skipBuild = true
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg.startsWith('--only=')) {
      options.only = arg
        .slice('--only='.length)
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }

  return options
}

function printHelp() {
  console.log(`Usage: node scripts/verify-all.js [options]

Options:
  --only=<ids>   Run only comma-separated check ids (syntax,lint,smoke,build,offline)
  --skip-build   Skip frontend production build (offline audit still checks existing dist)
  --verbose      Print captured command output for passing checks
  --help, -h     Show this help`)
}

function runCommand(command, args, cwd = ROOT) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false

    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', (error) => {
      finish({ code: 1, stdout, stderr: `${stderr}${error.message}` })
    })
    child.on('close', (code) => {
      finish({ code: code ?? 1, stdout, stderr })
    })
  })
}

function combineOutput(result) {
  return [result.stdout.trimEnd(), result.stderr.trimEnd()]
    .filter(Boolean)
    .join('\n')
}

function buildCommandFailure(result) {
  return combineOutput(result) || `Process exited with code ${result.code}`
}

async function runFrontendScript(script) {
  const pnpmCheck = await runCommand(PNPM, ['--version'])
  const usePnpm = pnpmCheck.code === 0
  const command = usePnpm ? PNPM : NPM
  const args = usePnpm
    ? ['--dir', 'frontend', 'run', script]
    : ['--prefix', 'frontend', 'run', script]
  const result = await runCommand(command, args)
  return result.code === 0
    ? { ok: true, output: combineOutput(result) }
    : { ok: false, detail: buildCommandFailure(result) }
}

function formatDuration(durationMs) {
  return `${(durationMs / 1000).toFixed(1)}s`
}

function indentBlock(text, prefix) {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n')
}

async function collectSyntaxFiles() {
  const files = []

  async function walk(directory, ignoredDirs) {
    const entries = await readdir(directory, { withFileTypes: true })
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (!ignoredDirs.has(entry.name)) {
          await walk(entryPath, ignoredDirs)
        }
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        files.push(entryPath)
      }
    }
  }

  for (const rootName of SYNTAX_ROOTS) {
    const rootPath = path.join(ROOT, rootName)
    try {
      await access(rootPath)
    } catch {
      throw new Error(`Required syntax-check directory is missing: ${rootName}/`)
    }
    const ignoredDirs =
      rootName === 'backend' ? BACKEND_IGNORED_DIRS : GENERAL_IGNORED_DIRS
    await walk(rootPath, ignoredDirs)
  }

  return files.sort()
}

async function runSyntaxCheck() {
  const files = await collectSyntaxFiles()
  if (files.length === 0) {
    return { ok: false, detail: 'No JavaScript files found in syntax-check roots' }
  }

  const failures = []
  for (const file of files) {
    const relativePath = path.relative(ROOT, file).split(path.sep).join('/')
    const result = await runCommand(process.execPath, ['--check', file])
    if (result.code !== 0) {
      failures.push(`${relativePath}:\n${buildCommandFailure(result)}`)
    }
  }

  if (failures.length > 0) {
    return { ok: false, detail: failures.join('\n\n') }
  }

  return { ok: true, summary: `${files.length} files checked` }
}

async function listAllFiles(directory, files = []) {
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await listAllFiles(entryPath, files)
    } else if (entry.isFile()) {
      files.push(entryPath)
    }
  }
  return files
}

async function runOfflineAudit() {
  const issues = []
  let distIsDirectory = false

  try {
    const distStats = await stat(DIST_DIR)
    distIsDirectory = distStats.isDirectory()
    if (!distIsDirectory) {
      issues.push('frontend/dist exists but is not a directory')
    }
  } catch {
    issues.push('Missing build output directory: frontend/dist/')
  }

  for (const directoryName of REQUIRED_DIST_DIRS) {
    try {
      const directoryStats = await stat(path.join(DIST_DIR, directoryName))
      if (!directoryStats.isDirectory()) {
        issues.push(
          `frontend/dist/${directoryName} exists but is not a directory`,
        )
      }
    } catch {
      issues.push(`Missing build output directory: frontend/dist/${directoryName}/`)
    }
  }

  const findings = []
  let filesScanned = 0

  if (distIsDirectory) {
    const files = await listAllFiles(DIST_DIR)
    filesScanned = files.length
    for (const file of files) {
      const contents = await readFile(file)
      const relativePath = path
        .relative(DIST_DIR, file)
        .split(path.sep)
        .join('/')

      for (const host of FORBIDDEN_HOSTS) {
        const needle = Buffer.from(host, 'utf8')
        let index = contents.indexOf(needle)
        let matches = 0
        while (index !== -1) {
          matches += 1
          index = contents.indexOf(needle, index + needle.length)
        }
        if (matches > 0) {
          findings.push(
            `frontend/dist/${relativePath}: ${host} (${matches} occurrence${matches === 1 ? '' : 's'})`,
          )
        }
      }
    }
  }

  if (findings.length > 0) {
    issues.push(
      'Forbidden external references found:',
      ...findings.map((finding) => `  ${finding}`),
    )
  }

  if (issues.length > 0) {
    return { ok: false, detail: issues.join('\n') }
  }

  return {
    ok: true,
    summary: `${REQUIRED_DIST_DIRS.length} asset directories present; ${filesScanned} files scanned; 0 forbidden references`,
  }
}

function selectChecks(options) {
  const knownIds = new Set(CHECK_DEFINITIONS.map((check) => check.id))

  if (options.only) {
    const unknownIds = options.only.filter((id) => !knownIds.has(id))
    if (unknownIds.length > 0) {
      throw new Error(`Unknown check id(s) for --only: ${unknownIds.join(', ')}`)
    }
  }

  const checks = CHECK_DEFINITIONS.filter((check) => {
    if (options.skipBuild && check.id === 'build') return false
    if (options.only && !options.only.includes(check.id)) return false
    return true
  })

  if (checks.length === 0) {
    throw new Error('No checks selected')
  }

  return checks
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    printHelp()
    return
  }

  const checks = selectChecks(options)
  const results = []

  for (const check of checks) {
    console.log(`[RUN ] ${check.id.padEnd(8)} ${check.label}`)
    const startedAt = process.hrtime.bigint()
    let outcome

    try {
      if (check.run) {
        outcome = await check.run()
      } else {
        const commandResult = await runCommand(check.command, check.args)
        const output = combineOutput(commandResult)
        outcome =
          commandResult.code === 0
            ? { ok: true, output }
            : { ok: false, detail: buildCommandFailure(commandResult) }
      }
    } catch (error) {
      outcome = { ok: false, detail: error.stack ?? error.message }
    }

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6
    const result = { ...check, ...outcome, durationMs }
    results.push(result)

    const status = result.ok ? 'PASS' : 'FAIL'
    const summary = result.summary ? ` (${result.summary})` : ''
    console.log(
      `[${status}] ${check.id.padEnd(8)} ${check.label}${summary}  ${formatDuration(durationMs)}`,
    )

    if (!result.ok && result.detail) {
      console.log(indentBlock(result.detail, '         '))
    } else if (options.verbose && result.output) {
      console.log(indentBlock(result.output, '         '))
    }
  }

  const passed = results.filter((result) => result.ok).length
  const failedResults = results.filter((result) => !result.ok)
  const failed = failedResults.length
  const totalMs = results.reduce((sum, result) => sum + result.durationMs, 0)

  console.log('')
  console.log(
    `Result: ${failed === 0 ? 'PASS' : 'FAIL'} — ${passed}/${results.length} checks passed in ${formatDuration(totalMs)}`,
  )
  if (failed > 0) {
    console.log(`Failed checks: ${failedResults.map((result) => result.id).join(', ')}`)
  }

  process.exitCode = failed === 0 ? 0 : 1
}

try {
  await main()
} catch (error) {
  console.error(`[FAIL] verify-all: ${error.message}`)
  process.exitCode = 1
}
