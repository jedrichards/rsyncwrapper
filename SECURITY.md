# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 4.x     | Yes       |
| < 4.0.0 | No        |

## Reporting a Vulnerability

Please report security vulnerabilities privately using [GitHub Security Advisories](https://github.com/jedrichards/rsyncwrapper/security/advisories/new) rather than opening a public issue.

## Security Notes for Consumers

- `rsyncwrapper` >= 4.0.0 executes `rsync` directly via `child_process.spawn` without a shell (`/bin/sh` / `cmd.exe`), separates flags from paths with `--`, and validates `host`, `port`, `privateKey`, `bwlimit`, and `sshOptions`.
- If you pass user-supplied filenames into `src`, set `glob: false` so untrusted input cannot expand wildcards (e.g. `*.env`).
- Never pass untrusted user input into `args`, `sshCmdArgs`, or `binary` — those options intentionally pass raw flags or executables to `rsync`/`ssh`.
- When syncing to/from remote SSH hosts using older GNU `rsync` (< 3.2.4), set `protectArgs: true` (`--protect-args`) to prevent the remote shell from interpreting characters in remote paths.
