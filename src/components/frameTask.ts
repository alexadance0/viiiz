/** Keep only the latest pointer sample; release must flush before committing. */
export function frameTask<T>(update: (value: T) => void) {
  let frame: number | undefined
  let pending: { value: T } | undefined
  const cancel = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    pending = undefined
  }
  const flush = () => {
    const latest = pending
    cancel()
    if (latest) update(latest.value)
  }
  return {
    schedule(value: T) {
      pending = { value }
      frame ??= requestAnimationFrame(flush)
    },
    flush,
    cancel,
  }
}
