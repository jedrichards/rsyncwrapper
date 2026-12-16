'use strict'

const { spawn } = require('child_process')
const fs = require('fs')

const HAS_GLOB_REGEX = /[*?[\]{}]/
const IPV6_HOST_REGEX = /^(?:[^@:\s/]+@)?\[[0-9a-fA-F:.%]+\]$/
const CONTROL_CHAR_REGEX = /[\x00\r\n]/
const SAFE_RSH_TOKEN_REGEX = /^[^\s'"]+$/
const SAFE_DISPLAY_ARG_REGEX = /^[a-zA-Z0-9._/=@:,+-]+$/

const noop = () => {}

const assertNoNullBytes = (value, label) => {
  if (typeof value !== 'string') {
    throw new Error(`Invalid '${label}' option: must be a string`)
  }
  if (value.indexOf('\0') !== -1) {
    throw new Error(`Invalid '${label}' option: contains null byte`)
  }
}

const validateHostPart = (hostPart, label) => {
  if (typeof hostPart !== 'string' || hostPart.length === 0) {
    throw new Error(`Invalid '${label}' option: host must be a non-empty string`)
  }
  if (/\s/.test(hostPart) || /[\x00-\x1f\x7f]/.test(hostPart)) {
    throw new Error(
      `Invalid '${label}' option: host contains whitespace or control characters`
    )
  }
  if (hostPart.indexOf('/') !== -1) {
    throw new Error(`Invalid '${label}' option: host cannot contain '/'`)
  }
  if (hostPart.startsWith('-')) {
    throw new Error(`Invalid '${label}' option: host cannot start with '-'`)
  }

  const atIdx = hostPart.lastIndexOf('@')
  if (atIdx !== -1) {
    const userPart = hostPart.slice(0, atIdx)
    const hostnamePart = hostPart.slice(atIdx + 1)
    if (userPart.length === 0 || hostnamePart.length === 0) {
      throw new Error(`Invalid '${label}' option: malformed user@host`)
    }
    if (userPart.startsWith('-') || hostnamePart.startsWith('-')) {
      throw new Error(
        `Invalid '${label}' option: user and host cannot start with '-'`
      )
    }
  }
}

const SAFE_HOST_CHARS_REGEX = /^[a-zA-Z0-9._@:%[\]-]+$/

const validateHostOption = host => {
  validateHostPart(host, 'host')
  if (!SAFE_HOST_CHARS_REGEX.test(host)) {
    throw new Error(`Invalid 'host' option: contains unsupported characters`)
  }
  if (host.indexOf(':') !== -1 && !IPV6_HOST_REGEX.test(host)) {
    throw new Error(`Invalid 'host' option: invalid host syntax`)
  }
}

const isWindowsDrivePath = pathStr => /^[a-zA-Z]:[\\/]/.test(pathStr)

const extractRemoteHost = (pathStr, isWin) => {
  if (pathStr.startsWith('rsync://')) {
    const rest = pathStr.slice('rsync://'.length)
    const slashIdx = rest.indexOf('/')
    const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx)
    return { isRemote: true, isRsyncUrl: true, hostPart: authority }
  }

  if (isWin && isWindowsDrivePath(pathStr)) {
    return { isRemote: false, isRsyncUrl: false, hostPart: null }
  }

  const ipv6Match = pathStr.match(/^((?:[^@/\s]+@)?\[[^\]]+\]):/)
  if (ipv6Match) {
    return { isRemote: true, isRsyncUrl: false, hostPart: ipv6Match[1] }
  }

  const colonIdx = pathStr.indexOf(':')
  if (colonIdx > 0) {
    const beforeColon = pathStr.slice(0, colonIdx)
    if (
      beforeColon.indexOf('/') === -1 &&
      (!isWin || beforeColon.indexOf('\\') === -1)
    ) {
      return { isRemote: true, isRsyncUrl: false, hostPart: beforeColon }
    }
  }

  return { isRemote: false, isRsyncUrl: false, hostPart: null }
}

const validateRemoteSpec = (pathStr, isWin, label) => {
  const remote = extractRemoteHost(pathStr, isWin)
  if (!remote.isRemote) {
    return
  }

  if (remote.isRsyncUrl) {
    const hostWithoutPort = remote.hostPart.replace(/:\d+$/, '')
    if (hostWithoutPort.startsWith('-')) {
      throw new Error(`Invalid '${label}' option: host cannot start with '-'`)
    }
    const atIdx = hostWithoutPort.lastIndexOf('@')
    if (atIdx !== -1 && hostWithoutPort.slice(atIdx + 1).startsWith('-')) {
      throw new Error(`Invalid '${label}' option: host cannot start with '-'`)
    }
    return
  }

  if (remote.hostPart.startsWith('-')) {
    throw new Error(
      `Invalid '${label}' option: remote host cannot start with '-'`
    )
  }
  const atIdx = remote.hostPart.lastIndexOf('@')
  if (atIdx !== -1) {
    const userPart = remote.hostPart.slice(0, atIdx)
    const hostnamePart = remote.hostPart.slice(atIdx + 1)
    if (userPart.startsWith('-') || hostnamePart.startsWith('-')) {
      throw new Error(
        `Invalid '${label}' option: remote user and host cannot start with '-'`
      )
    }
  }
}

const sanitizeLocalPath = (pathStr, isWin) => {
  if (!extractRemoteHost(pathStr, isWin).isRemote && pathStr.startsWith('-')) {
    return './' + pathStr
  }
  return pathStr
}

const expandLocalGlob = (pattern, isWin) => {
  if (extractRemoteHost(pattern, isWin).isRemote) {
    return [pattern]
  }
  if (!HAS_GLOB_REGEX.test(pattern)) {
    return [pattern]
  }

  let matches
  try {
    matches = fs.globSync(pattern)
  } catch (err) {
    return [pattern]
  }

  if (!Array.isArray(matches) || matches.length === 0) {
    return [pattern]
  }

  const preserveTrailingSlash = pattern.endsWith('/')
  const preserveDotSlash = pattern.startsWith('./')

  return matches
    .map(match => {
      let normalized = match
      if (preserveTrailingSlash && !normalized.endsWith('/')) {
        normalized += '/'
      }
      if (
        (preserveDotSlash && !normalized.startsWith('./')) ||
        (!isWin && /^[^/]*:/.test(normalized))
      ) {
        normalized = './' + normalized
      }
      return normalized
    })
    .sort()
}

// rsync parses --rsh by splitting on whitespace and stripping matching quotes
// (it does not invoke /bin/sh). Quoting prevents spaces or quotes in a value
// from splitting into additional ssh flags.
const quoteRshArg = value => {
  if (SAFE_RSH_TOKEN_REGEX.test(value)) {
    return value
  }
  return "'" + value.replace(/'/g, "'\"'\"'") + "'"
}

// Formats an argument for the human-readable debug `cmd` string only.
// This string is NEVER passed to a shell.
const formatArgForDisplay = arg => {
  if (arg.length === 0) {
    return "''"
  }
  if (SAFE_DISPLAY_ARG_REGEX.test(arg)) {
    return arg
  }
  return "'" + arg.replace(/'/g, "'\\''") + "'"
}

module.exports = function(options, callback) {
  options = Object.assign({}, options || {})
  callback = typeof callback === 'function' ? callback : noop

  const platform = options.platform || process.platform // Enable process.platform to be mocked in options for testing
  const isWin = platform === 'win32'

  if (typeof options.src === 'undefined') {
    throw new Error("'src' directory is missing from options")
  }

  if (typeof options.dest === 'undefined') {
    throw new Error("'dest' directory is missing from options")
  }

  assertNoNullBytes(options.dest, 'dest')

  let dest = options.dest
  if (typeof options.host !== 'undefined') {
    validateHostOption(options.host)
    dest = options.host + ':' + options.dest
  } else {
    validateRemoteSpec(dest, isWin, 'dest')
    dest = sanitizeLocalPath(dest, isWin)
  }

  const rawSrcList = Array.isArray(options.src) ? options.src : [options.src]
  if (rawSrcList.length === 0) {
    throw new Error("'src' directory is missing from options")
  }

  const srcPaths = []
  rawSrcList.forEach(srcEntry => {
    assertNoNullBytes(srcEntry, 'src')
    validateRemoteSpec(srcEntry, isWin, 'src')
    const expanded = expandLocalGlob(srcEntry, isWin)
    expanded.forEach(item => srcPaths.push(sanitizeLocalPath(item, isWin)))
  })

  if (typeof options.args !== 'undefined') {
    if (!Array.isArray(options.args)) {
      throw new Error("Invalid 'args' option: must be an array of strings")
    }
    options.args.forEach(arg => assertNoNullBytes(arg, 'args'))
  }

  const args = []

  // [rsync failed on windows, copying permissions](https://github.com/jedrichards/rsyncwrapper/issues/28)
  // [set chmod flag by default on Windows](https://github.com/jedrichards/rsyncwrapper/pull/29)
  const chmodArg = (options.args || []).find(arg => arg.match(/--chmod=/))
  if (isWin && !chmodArg) {
    args.push('--chmod=ugo=rwX')
  }

  if (typeof options.host !== 'undefined' || options.ssh) {
    const rshParts = ['ssh']

    if (typeof options.port !== 'undefined') {
      const portStr = String(options.port)
      if (!/^\d+$/.test(portStr)) {
        throw new Error(
          "Invalid 'port' option: must be a valid TCP port (1-65535)"
        )
      }
      const portNum = Number(portStr)
      if (portNum < 1 || portNum > 65535) {
        throw new Error(
          "Invalid 'port' option: must be a valid TCP port (1-65535)"
        )
      }
      rshParts.push('-p', portStr)
    }

    if (typeof options.privateKey !== 'undefined') {
      if (
        typeof options.privateKey !== 'string' ||
        options.privateKey.length === 0
      ) {
        throw new Error(
          "Invalid 'privateKey' option: must be a non-empty string"
        )
      }
      if (CONTROL_CHAR_REGEX.test(options.privateKey)) {
        throw new Error(
          "Invalid 'privateKey' option: contains invalid control characters"
        )
      }
      rshParts.push('-i', quoteRshArg(options.privateKey))
    }

    if (typeof options.sshCmdArgs !== 'undefined') {
      if (!Array.isArray(options.sshCmdArgs)) {
        throw new Error(
          "Invalid 'sshCmdArgs' option: must be an array of strings"
        )
      }
      options.sshCmdArgs.forEach(sshArg => {
        if (typeof sshArg !== 'string' || CONTROL_CHAR_REGEX.test(sshArg)) {
          throw new Error(
            "Invalid 'sshCmdArgs' entry: must be a string without control characters"
          )
        }
        rshParts.push(sshArg)
      })
    }

    args.push('--rsh', rshParts.join(' '))
  }

  if (options.recursive === true) {
    args.push('--recursive')
  }

  if (options.times === true) {
    args.push('--times')
  }

  const shouldDelete =
    options.syncDest === true ||
    options.deleteAll === true ||
    options.syncDestIgnoreExcl === true ||
    options.delete === true

  if (shouldDelete) {
    args.push('--delete')
  }

  if (options.syncDest === true || options.deleteAll === true) {
    args.push('--delete-excluded')
  }

  if (options.dryRun === true) {
    args.push('--dry-run')
    args.push('--verbose')
  }

  if (
    typeof options.excludeFirst !== 'undefined' &&
    Array.isArray(options.excludeFirst)
  ) {
    options.excludeFirst.forEach(value => {
      assertNoNullBytes(value, 'excludeFirst')
      args.push('--exclude=' + value)
    })
  }

  if (typeof options.include !== 'undefined' && Array.isArray(options.include)) {
    options.include.forEach(value => {
      assertNoNullBytes(value, 'include')
      args.push('--include=' + value)
    })
  }

  if (typeof options.exclude !== 'undefined' && Array.isArray(options.exclude)) {
    options.exclude.forEach(value => {
      assertNoNullBytes(value, 'exclude')
      args.push('--exclude=' + value)
    })
  }

  switch (options.compareMode) {
    case 'sizeOnly':
      args.push('--size-only')
      break
    case 'checksum':
      args.push('--checksum')
      break
  }

  if (typeof options.args !== 'undefined' && Array.isArray(options.args)) {
    options.args.forEach(arg => {
      args.push(arg)
    })
  }

  // End option parsing before positional src/dest paths so paths starting with '-'
  // cannot be interpreted as rsync flags (e.g. '--rsh=...').
  if (!args.includes('--')) {
    args.push('--')
  }

  srcPaths.forEach(srcPath => args.push(srcPath))
  args.push(dest)

  const onStdout = options.onStdout || noop
  const onStderr = options.onStderr || noop

  const cmd = 'rsync ' + args.map(formatArgForDisplay).join(' ')

  if (options.noExec) {
    callback(null, null, null, cmd)
    return
  }

  try {
    let stdout = ''
    let stderr = ''
    let finished = false

    const finish = err => {
      if (finished) {
        return
      }
      finished = true
      callback(err, stdout, stderr, cmd)
    }

    const spawnOptions = {
      windowsHide: true,
    }
    if (isWin) {
      spawnOptions.stdio = [process.stdin, 'pipe', 'pipe']
    }

    const child = spawn('rsync', args, spawnOptions)

    child.on('error', err => {
      finish(err)
    })

    child.stdout.on('data', data => {
      onStdout(data)
      stdout += data
    })

    child.stderr.on('data', data => {
      onStderr(data)
      stderr += data
    })

    child.on('close', (code, signal) => {
      let err = null
      if (code !== 0) {
        err = new Error(
          signal
            ? 'rsync killed with signal ' + signal
            : 'rsync exited with code ' + code
        )
        err.code = code
        if (signal) {
          err.signal = signal
        }
      }
      finish(err)
    })
  } catch (err) {
    callback(err, null, null, cmd)
  }
}
