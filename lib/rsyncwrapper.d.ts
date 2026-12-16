/// <reference types="typescript" />

interface RsyncOptions {
  src: string | Array<string>
  dest: string
  host?: string
  ssh?: boolean
  port?: string | number
  privateKey?: string
  sshCmdArgs?: Array<string>
  recursive?: boolean
  deleteAll?: boolean
  delete?: boolean
  syncDest?: boolean
  syncDestIgnoreExcl?: boolean
  compareMode?: 'checksum' | 'sizeOnly'
  include?: Array<string>
  exclude?: Array<string>
  excludeFirst?: Array<string>
  dryRun?: boolean
  noExec?: boolean
  platform?: NodeJS.Platform
  onStdout?: (data: Buffer | string) => void
  onStderr?: (data: Buffer | string) => void
  times?: boolean
  args?: Array<string>
}

interface RsyncError extends Error {
  code?: number | string | null
  signal?: NodeJS.Signals
}

type RsyncCallback = (
  error: RsyncError | null,
  stdout: string | null,
  stderr: string | null,
  cmd: string
) => void

declare function rsync(options: RsyncOptions, callback?: RsyncCallback): void

export = rsync
