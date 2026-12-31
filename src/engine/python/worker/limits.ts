import { walk } from './files'
import { HOME, runtime } from './runtime'

const MB = 1024 * 1024
const MEMORY_LIMIT = 1024 * MB
const DISK_LIMIT = 100 * MB

/** Python then raises MemoryError, instead of taking all of the computer's memory. */
export function limitMemory() {
  const grow = WebAssembly.Memory.prototype.grow
  WebAssembly.Memory.prototype.grow = function (pages) {
    if (this.buffer.byteLength + pages * 65536 > MEMORY_LIMIT) throw new RangeError('Memory limit reached')
    return grow.call(this, pages)
  }
}

/** Makes a full disk raise OSError in Python instead of crashing the tab. */
export function limitDisk() {
  const probe = '/tmp/.probe'
  runtime.py.FS.writeFile(probe, 'x')
  const ops = runtime.py.FS.lookupPath(probe, {}).node.stream_ops
  runtime.py.FS.unlink(probe)
  const write = ops.write
  let used = 0
  ops.write = (stream: any, buffer: any, offset: number, length: number, position: number, canOwn: boolean) => {
    const before = stream.node.usedBytes ?? 0
    const growth = Math.max(0, (position ?? 0) + length - before)
    if (growth && used + growth > DISK_LIMIT) {
      used = 0
      for (const folder of [HOME, '/tmp']) walk(folder, (_, stat, isFolder) => { if (!isFolder) used += stat.size })
      if (used + growth > DISK_LIMIT) throw new runtime.py.FS.ErrnoError(runtime.py.ERRNO_CODES.ENOSPC)
    }
    used += growth
    return write(stream, buffer, offset, length, position, canOwn)
  }
}
