import type rsyncCjs = require('./rsyncwrapper.js')

export type RsyncOptions = rsyncCjs.RsyncOptions
export type RsyncResult = rsyncCjs.RsyncResult
export type RsyncError = rsyncCjs.RsyncError
export type RsyncCallback = rsyncCjs.RsyncCallback

export declare const rsync: typeof rsyncCjs
export default rsync
