## rsyncwrapper

An async wrapper around the `rsync` command line utility for Node.js, with zero runtime dependencies and full TypeScript + ESM/CJS support.

### Release notes

- `4.1.0`
  - Add Promise / `async`/`await` API when `callback` is omitted (returns `Promise<{ stdout, stderr, cmd }>`, attaches `stdout`/`stderr`/`cmd`/`code`/`signal` to errors).
  - Add native ESM entrypoint (`import rsync from 'rsyncwrapper'`) and clean up TypeScript declarations (`lib/rsyncwrapper.d.ts` + `lib/rsyncwrapper.d.mts`).
  - Add `glob: false` option to disable local wildcard expansion for untrusted paths.
  - Add `archive`, `compress`, `progress`, `protectArgs`, `bwlimit`, `sshOptions`, `cwd`, `env`, `signal`, `timeout`, and `binary` options.
  - Add `SECURITY.md` and rename test file to `lib/rsyncwrapper.test.js`.
- `4.0.0`
  - **Security:** Fix OS command injection by spawning `rsync` directly without a shell (`/bin/sh` / `cmd.exe`), separating flags from paths with `--`, validating `port` and `host`, and quoting `privateKey` inside `--rsh`.
  - Replace shell-based wildcard expansion in `src` with Node's built-in `fs.globSync` (zero runtime dependencies).
  - Remove `escapeSpaces` (no longer needed without a shell; callers should pass literal paths rather than shell-escaped paths).
  - Handle child process `error` events cleanly and emit callback on `close`.
  - Require Node.js `>=22.0.0` and migrate tests to `node:test`.
- `3.1.0`
  - Replace deprecated Node util functions
  - Add error code to the error object
- `3.0.1`
  - Add TypeScript types
- `3.0.0`
  - Node LTS Carbon `v8.11.3` now minimum Node version
  - Remove lodash dependency
  - Port tests to Jest
- `2.0.1` Upgrade to modern lodash `~4.15.0`
- `2.0.0` Escape non-escaped spaces in argument paths [#47](https://github.com/jedrichards/rsyncwrapper/pull/47)
- `1.0.1` Improved error handling in [#45](https://github.com/jedrichards/rsyncwrapper/pull/45). Added a `times` option for preserving modification times in [#44](https://github.com/jedrichards/rsyncwrapper/pull/44).
- `1.0.0` Bumped to version 1! Export `rsync` function directly as the module value.
- `0.5.1` Added `sshCmdArgs` option.
- `0.4.3` Added `excludeFirst` option.
- `0.4.2` Add default `chmod` arguments on Windows to fix NTFS permissions.
- `0.4.1` Renamed `syncDest` and `syncDestIgnoreExcl` to `deleteAll` and `delete`.
- `0.4.0` Pass `process.stdin` on Windows for SSH passphrase prompts.
- `0.3.0` Include patterns placed before exclude patterns.
- `0.2.0` Switched to `child_process.spawn`.
- `0.1.0` Initial wildcard & SSH improvements.
- `0.0.1` Initial release.

### Prerequisites

- Node.js `>=22.0.0`
- `rsync` (`>=2.6.9`) available in your `PATH` (or specify `options.binary`).

### Installation

```bash
npm install rsyncwrapper
```

### Usage

#### Async / Promise API (recommended)

Works with both ESM (`import`) and CommonJS (`require`):

```javascript
import rsync from 'rsyncwrapper'
// or: const rsync = require('rsyncwrapper')

try {
  const { stdout, stderr, cmd } = await rsync({
    src: './dist/',
    dest: './backup/',
    recursive: true,
  })
  console.log('Synced:', cmd)
} catch (err) {
  console.error(err.message, err.code, err.stderr)
}
```

When `callback` is omitted, `rsync(options)` returns a `Promise<{ stdout, stderr, cmd }>`. On failure, the rejected `Error` includes `code`, `signal` (if killed), `stdout`, `stderr`, and `cmd`.

#### Callback API

```javascript
const rsync = require('rsyncwrapper')

rsync(options, (error, stdout, stderr, cmd) => {
  if (error) {
    console.error(error.message)
    return
  }
  console.log(stdout)
})
```

### Options

##### `src [String|Array<String>] *required`

Path to src. Can be a single filename or an array of filenames. Local wildcard expansion (via Node's `fs.globSync`) is enabled by default and supports `*`, `?`, `[...]`, and brace expansion `{a,b}`:

```javascript
src: './dist/'
src: ['./dir-a/file1', './dir-b/file2']
src: './*.foo'
src: 'foo{1,2,3}.txt'
```

Set `glob: false` to treat `src` strictly as literal paths (recommended when `src` includes user-supplied filenames).

##### `dest [String] *required`

Path to destination, e.g. `"/var/www/mysite.tld"` or `"user@1.2.3.4:/var/www/site"`.

##### `host [String]`

Optional remote host (e.g. `"user@example.com"` or `"user@[2001:db8::1]"`). When provided, prepends `host:` to `dest` and enables `--rsh ssh`.

##### `ssh [Boolean] default: false`

Run rsync over SSH. If `true` (and `host` is not set), specify the remote host directly in `src` or `dest` (e.g. `user@1.2.3.4:/var/www/site`).

##### `port [String|Number]`

Non-standard SSH port (`1–65535`), e.g. `1234` or `"1234"`.

##### `privateKey [String]`

Path to an SSH private key file, e.g. `"~/.ssh/aws.pem"`.

##### `sshOptions [Object]`

Structured SSH `-o` options (safer than raw `sshCmdArgs`). Booleans map to `yes`/`no`:

```javascript
sshOptions: {
  StrictHostKeyChecking: false,
  ConnectTimeout: 10,
}
```

##### `sshCmdArgs [Array<String>]`

Array of additional raw arguments appended to the `--rsh` SSH command, e.g. `['-o StrictHostKeyChecking=no']`. Do not pass untrusted user input here.

##### `archive [Boolean] default: false`

Enable archive mode (`--archive`).

##### `recursive [Boolean] default: false`

Recurse into directories (`--recursive`).

##### `times [Boolean] default: false`

Preserve modification times (`--times`).

##### `compress [Boolean] default: false`

Compress file data during transfer (`--compress`).

##### `progress [Boolean] default: false`

Show transfer progress (`--progress`).

##### `protectArgs [Boolean] default: false`

Pass `--protect-args` (`-s`) so remote paths are not interpreted by the remote shell on older GNU `rsync` (< 3.2.4). Note: Apple's `openrsync` on macOS does not support this flag.

##### `bwlimit [String|Number]`

Limit I/O bandwidth (`--bwlimit`), e.g. `500` or `'1.5m'`.

##### :exclamation: `deleteAll [Boolean] default: false`

Take care with this option, since misconfiguration can cause data loss. Deletes files in `dest` that aren't present in `src`, including excluded files (`--delete --delete-excluded`). Alias: `syncDest`.

##### :exclamation: `delete [Boolean] default: false`

Same as `deleteAll`, without `--delete-excluded` (`--delete`). Alias: `syncDestIgnoreExcl`.

##### `compareMode [String] enum: "checksum"|"sizeOnly"`

Compare files by checksum (`--checksum`) or file size only (`--size-only`) instead of default mtime + size.

##### `include [Array<String>]`

Array of rsync patterns to include (`--include=...`). Placed after `excludeFirst` and before `exclude`.

##### `exclude [Array<String>]`

Array of rsync patterns to exclude (`--exclude=...`). Placed after `include`.

##### `excludeFirst [Array<String>]`

Array of rsync patterns to exclude (`--exclude=...`), placed *before* `include`.

##### `dryRun [Boolean] default: false`

Perform a trial run with no changes made (`--dry-run --verbose`).

##### `glob [Boolean] default: true`

Expand local wildcards in `src` via `fs.globSync`. Set to `false` to treat `src` strictly as literal paths.

##### `noExec [Boolean] default: false`

Build and return the formatted `cmd` string without executing `rsync`.

##### `cwd [String]`

Working directory for both local glob expansion and spawning `rsync`.

##### `env [Object]`

Custom environment variables passed to `child_process.spawn`.

##### `signal [AbortSignal]`

`AbortSignal` to cancel a running `rsync` process (e.g. `AbortSignal.timeout(30_000)`).

##### `timeout [Number]`

Maximum duration in milliseconds before terminating `rsync`.

##### `binary [String] default: "rsync"`

Path or name of the local `rsync` executable to invoke. Do not pass untrusted user input here.

##### `onStdout [Function]`

Called with each `Buffer` chunk emitted on `stdout`.

##### `onStderr [Function]`

Called with each `Buffer` chunk emitted on `stderr`.

##### `args [Array<String>]`

Array of additional raw `rsync` CLI flags. Placed before `--`. Do not pass untrusted user input here.

For full details on `rsync` behavior and flags, consult the [rsync manpage](https://download.samba.org/pub/rsync/rsync.1).

### Security

- `rsyncwrapper` spawns `rsync` directly without a shell (`/bin/sh` or `cmd.exe`), places `--` before positional paths, and validates structured options (`host`, `port`, `privateKey`, `bwlimit`, `sshOptions`).
- When passing untrusted/user-supplied filenames in `src`, set `glob: false`.
- Never pass untrusted user input into raw pass-through options (`args`, `sshCmdArgs`, `binary`).

### Tests

Tests use Node's built-in test runner (`node:test`) with zero external dependencies:

```bash
npm test
```

### Examples

Copy a single file:

```javascript
import rsync from 'rsyncwrapper'

await rsync({
  src: 'file.txt',
  dest: 'tmp/file.txt',
})
```

Copy a directory's contents excluding `.txt` files:

```javascript
await rsync({
  src: 'src-folder/',
  dest: 'dest-folder',
  recursive: true,
  exclude: ['*.txt'],
})
```

Sync to a remote host over SSH with a timeout:

```javascript
await rsync({
  src: 'local-src/',
  dest: 'user@1.2.3.4:/var/www/remote-dest',
  ssh: true,
  sshOptions: { StrictHostKeyChecking: false, ConnectTimeout: 10 },
  recursive: true,
  compress: true,
  deleteAll: true, // Careful, this could cause data loss
  signal: AbortSignal.timeout(60_000),
})
```
