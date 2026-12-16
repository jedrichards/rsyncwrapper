declare namespace rsync {
  export interface RsyncOptions {
    src: string | Array<string>
    dest: string
    host?: string
    ssh?: boolean
    port?: string | number
    privateKey?: string
    sshOptions?: Record<string, string | number | boolean>
    sshCmdArgs?: Array<string>
    archive?: boolean
    recursive?: boolean
    times?: boolean
    compress?: boolean
    progress?: boolean
    protectArgs?: boolean
    bwlimit?: string | number
    deleteAll?: boolean
    delete?: boolean
    syncDest?: boolean
    syncDestIgnoreExcl?: boolean
    compareMode?: 'checksum' | 'sizeOnly'
    include?: Array<string>
    exclude?: Array<string>
    excludeFirst?: Array<string>
    dryRun?: boolean
    glob?: boolean
    noExec?: boolean
    binary?: string
    cwd?: string
    env?: NodeJS.ProcessEnv
    signal?: AbortSignal
    timeout?: number
    platform?: NodeJS.Platform
    onStdout?: (data: Buffer) => void
    onStderr?: (data: Buffer) => void
    args?: Array<string>
  }

  export interface RsyncResult {
    stdout: string | null
    stderr: string | null
    cmd: string
  }

  export interface RsyncError extends Error {
    code?: number | string | null
    signal?: NodeJS.Signals
    stdout?: string | null
    stderr?: string | null
    cmd?: string
  }

  export type RsyncCallback = (
    error: RsyncError | null,
    stdout: string | null,
    stderr: string | null,
    cmd: string
  ) => void
}

declare function rsync(
  options: rsync.RsyncOptions,
  callback: rsync.RsyncCallback
): void
declare function rsync(
  options: rsync.RsyncOptions
): Promise<rsync.RsyncResult>

export = rsync
