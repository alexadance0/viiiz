import { afterEach, expect, it, vi } from 'vitest'
import { frameTask } from './frameTask'

afterEach(() => vi.unstubAllGlobals())

it('coalesces samples, flushes the release and drops cancelled work', () => {
  const callbacks = new Map<number, FrameRequestCallback>()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => callbacks.delete(key))
  const update = vi.fn()
  const task = frameTask(update)
  task.schedule(1); task.schedule(2); task.schedule(3)
  expect(callbacks.size).toBe(1)
  callbacks.values().next().value!(0)
  expect(update.mock.calls).toEqual([[3]])
  task.schedule(4)
  task.flush()
  expect(update.mock.calls).toEqual([[3], [4]])
  expect(callbacks.size).toBe(0)
  task.schedule(5)
  task.cancel()
  expect(callbacks.size).toBe(0)
  task.flush()
  expect(update).toHaveBeenCalledTimes(2)
})
