import net from 'node:net'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
export async function connectRedis(port) {
  const socket = net.createConnection({ host: '127.0.0.1', port }),
    waiting = []
  let buffer = Buffer.alloc(0)
  function parse(at = 0) {
    const end = buffer.indexOf('\r\n', at)
    if (end < 0) return null
    const kind = String.fromCharCode(buffer[at]),
      value = buffer.toString('utf8', at + 1, end)
    let next = end + 2
    if (kind === '+' || kind === '-' || kind === ':')
      return { value: kind === '-' ? new Error(value) : kind === ':' ? Number(value) : value, next }
    const count = Number(value)
    if (count === -1) return { value: null, next }
    if (kind === '$') {
      if (buffer.length < next + count + 2) return null
      return { value: buffer.toString('utf8', next, next + count), next: next + count + 2 }
    }
    if (kind === '*') {
      const values = []
      for (let i = 0; i < count; i++) {
        const result = parse(next)
        if (!result) return null
        values.push(result.value)
        next = result.next
      }
      return { value: values, next }
    }
    throw Error('Unsupported Redis protocol')
  }
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    while (waiting.length) {
      const parsed = parse()
      if (!parsed) break
      buffer = buffer.subarray(parsed.next)
      const request = waiting.shift()
      if (parsed.value instanceof Error) request.reject(parsed.value)
      else request.resolve(parsed.value)
    }
  })
  socket.on('error', (error) => {
    while (waiting.length) waiting.shift().reject(error)
  })
  socket.on('close', () => {
    while (waiting.length) waiting.shift().reject(Error('Redis connection closed'))
  })
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('error', reject)
  })
  return {
    command: (args) =>
      new Promise((resolve, reject) => {
        waiting.push({ resolve, reject })
        socket.write(
          Buffer.concat([
            Buffer.from(`*${args.length}\r\n`),
            ...args.flatMap((arg) => {
              const value = Buffer.from(String(arg))
              return [Buffer.from(`$${value.length}\r\n`), value, Buffer.from('\r\n')]
            }),
          ]),
        )
      }),
    close: () => socket.destroy(),
  }
}
export async function startTestRedis() {
  if (process.env.REDIS_TEST_PORT)
    return { port: Number(process.env.REDIS_TEST_PORT), stop: async () => {} }
  const executable =
    process.env.REDIS_TEST_SERVER || (process.platform === 'win32' ? null : 'redis-server')
  if (!executable) {
    if (process.env.REDIS_TEST_REQUIRED) throw Error('REDIS_TEST_SERVER is required')
    return null
  }
  await mkdir(resolve('.data'), { recursive: true })
  const folder = await mkdtemp(resolve('.data/redis-test-'))
  const probe = net.createServer()
  await new Promise((r) => probe.listen(0, '127.0.0.1', r))
  const port = probe.address().port
  await new Promise((r) => probe.close(r))
  const child = spawn(
    executable,
    [
      '--bind',
      '127.0.0.1',
      '--port',
      String(port),
      '--save',
      '',
      '--appendonly',
      'no',
      '--dir',
      folder,
    ],
    { windowsHide: true, stdio: 'pipe' },
  )
  let failure
  child.on('error', (error) => {
    failure = error
  })
  child.stdout.resume()
  child.stderr.resume()
  for (let i = 0; i < 100; i++) {
    if (failure) throw failure
    try {
      const redis = await connectRedis(port)
      await redis.command(['PING'])
      redis.close()
      return {
        port,
        stop: async () => {
          const c = await connectRedis(port)
          try {
            await c.command(['SHUTDOWN', 'NOSAVE'])
          } catch {
          } finally {
            c.close()
            child.kill()
          }
        },
      }
    } catch {}
    if (child.exitCode !== null) throw Error(`Redis exited (${child.exitCode})`)
    await new Promise((r) => setTimeout(r, 50))
  }
  child.kill()
  throw Error('Test Redis did not start')
}
