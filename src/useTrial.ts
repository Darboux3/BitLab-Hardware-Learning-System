import { useEffect, useRef, useState } from 'react'

// A hidden tab may be throttled. Discard a whole interrupted experiment rather
// than retaining a shorter or background-biased series.
export function useTrial() {
  const [status, set] = useState({ active: false, error: '' })
  const controller = useRef<AbortController | null>(null)
  const stop = (reason: string) => {
    const session = controller.current
    if (!session) return
    controller.current = null
    session.abort()
    set({ active: false, error: reason })
  }
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) stop('页面进入后台，已停止并丢弃这一组。请保持页面在前台重新测量。')
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      controller.current?.abort()
      controller.current = null
    }
  }, [])
  async function start<T>(run: (signal: AbortSignal) => Promise<T>, save: (v: T) => void) {
    if (controller.current) return
    if (document.hidden) {
      set({ active: false, error: '请在前台运行测量。' })
      return
    }
    const session = new AbortController()
    controller.current = session
    set({ active: true, error: '' })
    try {
      const result = await run(session.signal)
      if (session.signal.aborted) return
      save(result)
      set({ active: false, error: '' })
    } catch (e) {
      if (!session.signal.aborted)
        set({ active: false, error: e instanceof Error ? e.message : '本次测试无法完成。' })
    } finally {
      if (controller.current === session) controller.current = null
    }
  }
  return {
    busy: status.active,
    error: status.error,
    clear: () => set({ active: false, error: '' }),
    stop: () => stop('已停止测试，本次数据未保存。'),
    start,
  }
}
