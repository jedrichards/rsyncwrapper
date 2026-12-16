const { describe, test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const rsync = require('../lib/rsyncwrapper')

const runRsync = options =>
  new Promise(resolve => {
    rsync(options, (err, stdout, stderr, cmd) => {
      resolve({ err, stdout, stderr, cmd })
    })
  })

describe('rsyncwrapper', () => {
  beforeEach(() => {
    fs.mkdirSync('./tmp', { recursive: true })
    fs.mkdirSync('./tmp with spaces', { recursive: true })
  })

  afterEach(() => {
    fs.rmSync('./tmp', { recursive: true, force: true })
    fs.rmSync('./tmp with spaces', { recursive: true, force: true })
  })

  test('errors when src does not exist', async () => {
    const { err } = await runRsync({
      src: 'fixtures/does-not-exist.txt',
      dest: 'tmp/does-not-exist.txt',
    })
    assert.ok(err instanceof Error)
    assert.equal(typeof err.code, 'number')
    assert.notEqual(err.code, 0)
  })

  test('errors when dest does not exist', async () => {
    const { err } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/does-not-exist/file.txt',
    })
    assert.ok(err instanceof Error)
  })

  test('syncs a single file', async () => {
    const { err } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/file.txt',
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/file.txt'), true)
  })

  test('syncs a single file with spaces in filename', async () => {
    const { err } = await runRsync({
      src: 'fixtures/file with spaces.txt',
      dest: 'tmp/',
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/file with spaces.txt'), true)
  })

  test('syncs a single file with spaces in filename and dest folder', async () => {
    const { err } = await runRsync({
      src: 'fixtures/file with spaces.txt',
      dest: 'tmp with spaces/',
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp with spaces/file with spaces.txt'), true)
  })

  test('syncs multiple files', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/',
      dest: 'tmp/multiple',
      recursive: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), true)
  })

  test('wildcard src', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/*.txt',
      dest: 'tmp/multiple',
      recursive: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), false)
  })

  test('brace expansion wildcard src', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/file{1,2}.txt',
      dest: 'tmp/multiple',
      recursive: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), false)
  })

  test('wildcard src with trailing slash preserves directory contents semantics', async () => {
    const { err } = await runRsync({
      src: 'fixtures/*/',
      dest: 'tmp/copied-contents',
      recursive: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/copied-contents/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/copied-contents/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/copied-contents/file3.js'), true)
  })

  test('unmatched wildcard src fails cleanly via rsync', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/*.nonexistent',
      dest: 'tmp/multiple',
      recursive: true,
    })
    assert.ok(err instanceof Error)
    assert.notEqual(err.code, 0)
  })

  test('src as array', async () => {
    const { err } = await runRsync({
      src: ['fixtures/multiple/file1.txt', 'fixtures/multiple/file3.js'],
      dest: 'tmp/multiple',
      recursive: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), true)
  })

  test('exclude pattern', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/',
      dest: 'tmp/multiple',
      recursive: true,
      exclude: ['file3.js'],
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), false)
  })

  test('exclude all then include subdir pattern', async () => {
    const { err } = await runRsync({
      src: 'fixtures/',
      dest: 'tmp',
      recursive: true,
      include: ['multiple/***'],
      exclude: ['*'],
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/file.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), true)
  })

  test('exclude first', async () => {
    const { err } = await runRsync({
      src: 'fixtures/',
      dest: 'tmp',
      recursive: true,
      include: ['multiple/***'],
      excludeFirst: ['file2.txt'],
      exclude: ['*'],
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/file.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), true)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), true)
  })

  test('wildcard exclude pattern', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/',
      dest: 'tmp/multiple',
      recursive: true,
      exclude: ['*.txt'],
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), true)
  })

  test('dry run', async () => {
    const { err } = await runRsync({
      src: 'fixtures/multiple/',
      dest: 'tmp/multiple',
      recursive: true,
      dryRun: true,
    })
    assert.equal(err, null)
    assert.equal(fs.existsSync('tmp/multiple/file1.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file2.txt'), false)
    assert.equal(fs.existsSync('tmp/multiple/file3.js'), false)
  })

  test('copy file to remote host over ssh', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'user@example.com:/tmp/file.txt',
      ssh: true,
      port: '1234',
      privateKey: '~/.ssh/aws.pem',
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh 'ssh -p 1234 -i ~/.ssh/aws.pem' -- fixtures/file.txt user@example.com:/tmp/file.txt"
    )
  })

  test('copy file from remote host over ssh', async () => {
    const { err, cmd } = await runRsync({
      src: 'user@example.com:/tmp/file.txt',
      dest: 'tmp',
      ssh: true,
      port: '1234',
      privateKey: '~/.ssh/aws.pem',
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh 'ssh -p 1234 -i ~/.ssh/aws.pem' -- user@example.com:/tmp/file.txt tmp"
    )
  })

  test('does not locally expand wildcards in remote src', async () => {
    const { err, cmd } = await runRsync({
      src: 'user@example.com:fixtures/multiple/*.txt',
      dest: 'tmp',
      ssh: true,
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh ssh -- 'user@example.com:fixtures/multiple/*.txt' tmp"
    )
  })

  test('host option', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/file.txt',
      host: 'user@example.com',
      ssh: true,
      port: 1234,
      privateKey: '~/.ssh/aws.pem',
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh 'ssh -p 1234 -i ~/.ssh/aws.pem' -- fixtures/file.txt user@example.com:tmp/file.txt"
    )
  })

  test('host option supports IPv6 brackets', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: '/tmp/file.txt',
      host: 'user@[2001:db8::1]',
      ssh: true,
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh ssh -- fixtures/file.txt 'user@[2001:db8::1]:/tmp/file.txt'"
    )
  })

  test('extra ssh command args', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'user@example.com:/tmp/file.txt',
      ssh: true,
      port: '1234',
      privateKey: '~/.ssh/aws.pem',
      noExec: true,
      sshCmdArgs: ['-o StrictHostKeyChecking=no', '-p 22'],
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      "rsync --rsh 'ssh -p 1234 -i ~/.ssh/aws.pem -o StrictHostKeyChecking=no -p 22' -- fixtures/file.txt user@example.com:/tmp/file.txt"
    )
  })

  test('adds a chmod arg when running on windows', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/file.txt',
      platform: 'win32',
      noExec: true,
    })
    assert.equal(err, null)
    assert.equal(
      cmd,
      'rsync --chmod=ugo=rwX -- fixtures/file.txt tmp/file.txt'
    )
  })

  test('does not add the chmod arg when running on windows if already present', async () => {
    const { err, cmd } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/file.txt',
      platform: 'win32',
      noExec: true,
      args: ['--chmod=u=r'],
    })
    assert.equal(err, null)
    assert.equal(cmd, 'rsync --chmod=u=r -- fixtures/file.txt tmp/file.txt')
  })

  test('streams stdout via onStdout callback', async () => {
    let streamed = ''
    const { err, stdout } = await runRsync({
      src: 'fixtures/file.txt',
      dest: 'tmp/file.txt',
      dryRun: true,
      onStdout: chunk => {
        streamed += chunk
      },
    })
    assert.equal(err, null)
    assert.ok(streamed.length > 0)
    assert.equal(streamed, stdout)
  })

  test('handles missing rsync binary via callback instead of uncaught error', async () => {
    const originalPath = process.env.PATH
    process.env.PATH = ''
    try {
      const { err } = await runRsync({
        src: 'fixtures/file.txt',
        dest: 'tmp/file.txt',
      })
      assert.ok(err instanceof Error)
      assert.equal(err.code, 'ENOENT')
    } finally {
      process.env.PATH = originalPath
    }
  })

  describe('command injection and argument injection protection', () => {
    test('blocks reported PoC payload in src (no shell execution)', async () => {
      const proofFile = path.join('tmp', 'PROOF.txt')
      const { err } = await runRsync({
        src: `backup.tar&whoami>${proofFile}&rem`,
        dest: 'tmp/',
      })
      assert.ok(err instanceof Error)
      assert.equal(fs.existsSync(proofFile), false)
    })

    test('blocks shell metacharacters in src, dest, include, exclude, and excludeFirst', async () => {
      const proofFile = path.join('tmp', 'shell-injected.txt')
      const payloads = [
        `; touch ${proofFile}`,
        `$(touch ${proofFile})`,
        `\`touch ${proofFile}\``,
        `file.txt | touch ${proofFile}`,
        `file.txt\ntouch ${proofFile}`,
        `file.txt && touch ${proofFile}`,
      ]

      for (const payload of payloads) {
        const { err } = await runRsync({
          src: payload,
          dest: 'tmp/',
        })
        assert.ok(err instanceof Error)
        assert.equal(fs.existsSync(proofFile), false)
      }

      // Shell metacharacters in exclude/include/excludeFirst should never run commands
      const { err } = await runRsync({
        src: 'fixtures/multiple/',
        dest: 'tmp/multiple',
        recursive: true,
        excludeFirst: [`$(touch ${proofFile})`],
        include: [`\`touch ${proofFile}\``],
        exclude: [`; touch ${proofFile}`],
      })
      assert.equal(err, null)
      assert.equal(fs.existsSync(proofFile), false)
    })

    test('blocks rsync flag injection via src and dest using -- separator', async () => {
      const proofFile = path.join('tmp', 'rsh-flag-injected.txt')

      const res1 = await runRsync({
        src: [`--rsh=sh -c "touch ${proofFile}"`, 'dummy:src'],
        dest: 'tmp/',
      })
      assert.ok(res1.err instanceof Error)
      assert.equal(fs.existsSync(proofFile), false)

      const res2 = await runRsync({
        src: 'fixtures/file.txt',
        dest: `--rsh=sh -c "touch ${proofFile}"`,
      })
      assert.ok(res2.err instanceof Error)
      assert.equal(fs.existsSync(proofFile), false)
      assert.equal(fs.existsSync('file.txt'), false)
    })

    test('rejects invalid port values that could inject ssh flags', () => {
      const badPorts = [
        '22 -oProxyCommand=id',
        '22; id',
        '0',
        '65536',
        '-22',
        'abc',
        '',
      ]
      for (const port of badPorts) {
        assert.throws(
          () => {
            rsync(
              {
                src: 'fixtures/file.txt',
                dest: 'user@example.com:/tmp/file.txt',
                ssh: true,
                port,
                noExec: true,
              },
              () => {}
            )
          },
          /Invalid 'port' option/
        )
      }
    })

    test('quotes privateKey inside --rsh so spaces or ssh options cannot be injected', async () => {
      const proofFile = path.join('tmp', 'key-injected.txt')
      const maliciousKey = `/dev/null -oProxyCommand="touch ${proofFile}"`

      const { err, cmd } = await runRsync({
        src: 'fixtures/file.txt',
        dest: 'user@example.com:/tmp/file.txt',
        ssh: true,
        privateKey: maliciousKey,
        noExec: true,
      })
      assert.equal(err, null)
      assert.ok(
        cmd.includes(
          `-i '\\''/dev/null -oProxyCommand="touch ${proofFile}"'\\''`
        )
      )

      // Execute against 127.0.0.1 to verify ssh treats the entire string as the identity path
      await runRsync({
        src: 'fixtures/file.txt',
        dest: 'user@127.0.0.1:/tmp/file.txt',
        ssh: true,
        privateKey: maliciousKey,
      })
      assert.equal(fs.existsSync(proofFile), false)
    })

    test('rejects privateKey with control characters or empty string', () => {
      for (const privateKey of ['', 'key\n-oProxyCommand=id', 'key\0']) {
        assert.throws(
          () => {
            rsync(
              {
                src: 'fixtures/file.txt',
                dest: 'user@example.com:/tmp/file.txt',
                ssh: true,
                privateKey,
                noExec: true,
              },
              () => {}
            )
          },
          /Invalid 'privateKey' option/
        )
      }
    })

    test('rejects host values that start with - or contain whitespace/control chars', () => {
      const badHosts = [
        '-oProxyCommand=id',
        'user@-oProxyCommand=id',
        '-user@example.com',
        'example.com -oProxyCommand=id',
        'example.com;id',
        'example.com:22',
        'example.com\nid',
        '',
      ]
      for (const host of badHosts) {
        assert.throws(
          () => {
            rsync(
              {
                src: 'fixtures/file.txt',
                dest: '/tmp/file.txt',
                host,
                noExec: true,
              },
              () => {}
            )
          },
          /Invalid 'host' option/
        )
      }
    })

    test('rejects remote src/dest specs whose host starts with -', () => {
      const badSpecs = [
        '-oProxyCommand=id:foo',
        'user@-oProxyCommand=id:foo',
        '-user@example.com:foo',
        'rsync://-oProxyCommand=id/foo',
      ]
      for (const spec of badSpecs) {
        assert.throws(
          () => {
            rsync({ src: spec, dest: 'tmp/', noExec: true }, () => {})
          },
          /Invalid 'src' option/
        )
        assert.throws(
          () => {
            rsync({ src: 'fixtures/file.txt', dest: spec, noExec: true }, () => {})
          },
          /Invalid 'dest' option/
        )
      }
    })

    test('blocks shell metacharacters in sshCmdArgs', async () => {
      const proofFile = path.join('tmp', 'sshcmdargs-injected.txt')
      await runRsync({
        src: 'fixtures/file.txt',
        dest: 'user@127.0.0.1:/tmp/file.txt',
        ssh: true,
        sshCmdArgs: [`-o ConnectTimeout=1; touch ${proofFile}`],
      })
      assert.equal(fs.existsSync(proofFile), false)
    })
  })

  describe('promise API and ESM support', () => {
    test('returns a promise resolving { stdout, stderr, cmd } when callback is omitted', async () => {
      const result = await rsync({
        src: 'fixtures/file.txt',
        dest: 'tmp/file.txt',
        dryRun: true,
      })
      assert.equal(typeof result.stdout, 'string')
      assert.equal(typeof result.stderr, 'string')
      assert.equal(
        result.cmd,
        'rsync --dry-run --verbose -- fixtures/file.txt tmp/file.txt'
      )
    })

    test('promise resolves with cmd on noExec', async () => {
      const result = await rsync({
        src: 'fixtures/file.txt',
        dest: 'tmp/file.txt',
        noExec: true,
      })
      assert.equal(result.stdout, null)
      assert.equal(result.stderr, null)
      assert.equal(result.cmd, 'rsync -- fixtures/file.txt tmp/file.txt')
    })

    test('promise rejects with code, stdout, stderr, and cmd on rsync error', async () => {
      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/does-not-exist.txt',
            dest: 'tmp/does-not-exist.txt',
          }),
        err => {
          assert.ok(err instanceof Error)
          assert.equal(typeof err.code, 'number')
          assert.notEqual(err.code, 0)
          assert.equal(typeof err.stdout, 'string')
          assert.equal(typeof err.stderr, 'string')
          assert.equal(
            err.cmd,
            'rsync -- fixtures/does-not-exist.txt tmp/does-not-exist.txt'
          )
          return true
        }
      )
    })

    test('promise rejects cleanly on validation errors', async () => {
      await assert.rejects(
        () => rsync({ dest: 'tmp/' }),
        /'src' directory is missing/
      )
    })

    test('supports ESM default and named imports', async () => {
      const mod = await import('./rsyncwrapper.mjs')
      assert.equal(typeof mod.default, 'function')
      assert.equal(mod.default, mod.rsync)
      const result = await mod.default({
        src: 'fixtures/file.txt',
        dest: 'tmp/esm-file.txt',
      })
      assert.equal(fs.existsSync('tmp/esm-file.txt'), true)
      assert.ok(result.cmd.includes('tmp/esm-file.txt'))
    })
  })

  describe('new 4.1.0 options', () => {
    test('glob: false disables local wildcard expansion', async () => {
      const { cmd } = await rsync({
        src: 'fixtures/multiple/*.txt',
        dest: 'tmp/multiple',
        glob: false,
        noExec: true,
      })
      assert.equal(
        cmd,
        "rsync -- 'fixtures/multiple/*.txt' tmp/multiple"
      )

      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/multiple/*.txt',
            dest: 'tmp/multiple',
            glob: false,
          }),
        err => err.code !== 0
      )
    })

    test('supports archive, compress, progress, protectArgs, and bwlimit', async () => {
      const { cmd } = await rsync({
        src: 'fixtures/file.txt',
        dest: 'tmp/file.txt',
        archive: true,
        compress: true,
        progress: true,
        protectArgs: true,
        bwlimit: '1.5m',
        noExec: true,
      })
      assert.equal(
        cmd,
        'rsync --archive --compress --progress --protect-args --bwlimit=1.5m -- fixtures/file.txt tmp/file.txt'
      )
    })

    test('validates bwlimit option', async () => {
      for (const bwlimit of ['100; id', '-10', 'abc', '']) {
        await assert.rejects(
          () =>
            rsync({
              src: 'fixtures/file.txt',
              dest: 'tmp/file.txt',
              bwlimit,
              noExec: true,
            }),
          /Invalid 'bwlimit' option/
        )
      }
    })

    test('supports structured sshOptions and validates keys/values', async () => {
      const { cmd } = await rsync({
        src: 'fixtures/file.txt',
        dest: 'user@example.com:/tmp/file.txt',
        ssh: true,
        sshOptions: {
          StrictHostKeyChecking: false,
          BatchMode: true,
          ConnectTimeout: 10,
          UserKnownHostsFile: '/tmp/my hosts',
        },
        noExec: true,
      })
      assert.equal(
        cmd,
        "rsync --rsh 'ssh -o StrictHostKeyChecking=no -o BatchMode=yes -o ConnectTimeout=10 -o '\\''UserKnownHostsFile=/tmp/my hosts'\\''' -- fixtures/file.txt user@example.com:/tmp/file.txt"
      )

      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/file.txt',
            dest: 'user@example.com:/tmp/file.txt',
            ssh: true,
            sshOptions: { 'Bad Key': 'no' },
            noExec: true,
          }),
        /Invalid 'sshOptions' key/
      )

      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/file.txt',
            dest: 'user@example.com:/tmp/file.txt',
            ssh: true,
            sshOptions: { ConnectTimeout: '10\nProxyCommand=id' },
            noExec: true,
          }),
        /Invalid 'sshOptions' value/
      )
    })

    test('supports cwd option for both globbing and rsync execution', async () => {
      const destAbs = path.resolve('tmp/cwd-out')
      await rsync({
        src: 'multiple/*.txt',
        dest: destAbs,
        cwd: 'fixtures',
      })
      assert.equal(fs.existsSync(path.join(destAbs, 'file1.txt')), true)
      assert.equal(fs.existsSync(path.join(destAbs, 'file2.txt')), true)
      assert.equal(fs.existsSync(path.join(destAbs, 'file3.js')), false)
    })

    test('supports signal (AbortController) to cancel execution', async () => {
      const controller = new AbortController()
      controller.abort()

      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/file.txt',
            dest: 'tmp/aborted.txt',
            signal: controller.signal,
          }),
        err => {
          assert.equal(err.code, 'ABORT_ERR')
          return true
        }
      )
    })

    test('validates timeout and binary options', async () => {
      for (const timeout of [0, -100, NaN, Infinity, '1000']) {
        await assert.rejects(
          () =>
            rsync({
              src: 'fixtures/file.txt',
              dest: 'tmp/file.txt',
              timeout,
              noExec: true,
            }),
          /Invalid 'timeout' option/
        )
      }

      const { cmd } = await rsync({
        src: 'fixtures/file.txt',
        dest: 'tmp/file.txt',
        binary: '/usr/bin/rsync',
        noExec: true,
      })
      assert.equal(cmd, '/usr/bin/rsync -- fixtures/file.txt tmp/file.txt')

      await assert.rejects(
        () =>
          rsync({
            src: 'fixtures/file.txt',
            dest: 'tmp/file.txt',
            binary: '',
            noExec: true,
          }),
        /Invalid 'binary' option/
      )
    })
  })
})
