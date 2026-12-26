import { useState, type ReactNode, type KeyboardEvent } from 'react'
import { ChevronRight, Undo2 } from 'lucide-react'
import type { Experiments } from './engine'

export type PanelProps<K extends keyof Experiments> = {
  v: Experiments[K]
  update: (patch: Partial<Experiments[K]>) => void
}

export function Choices({
  name,
  items,
  value,
  change,
}: {
  name: string
  items: (string | number)[]
  value: number
  change: (n: number) => void
}) {
  return (
    <div className="ax-choices" role="group" aria-label={name}>
      <span>{name}</span>
      <div>
        {items.map((item, n) => (
          <button type="button" key={n} aria-pressed={value === n} onClick={() => change(n)}>
            {item}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Values({
  name,
  values,
  value,
  change,
  suffix = '',
}: {
  name: string
  values: number[]
  value: number
  change: (v: number) => void
  suffix?: string
}) {
  return (
    <Choices
      name={name}
      items={values.map((n) => n + suffix)}
      value={values.indexOf(value)}
      change={(n) => change(values[n])}
    />
  )
}
export function KPIs({ values }: { values: [string, ReactNode][] }) {
  return (
    <div className="ax-kpis">
      {values.map(([label, v]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
export function Previous({
  back,
  disabled,
  aria = '撤回一步',
}: {
  back: () => void
  disabled: boolean
  aria?: string
}) {
  return (
    <button aria-label={aria} title={aria} className="ax-prev" disabled={disabled} onClick={back}>
      <Undo2 size={17} />
    </button>
  )
}
export function Action({
  children,
  doIt,
  disabled = false,
}: {
  children: ReactNode
  doIt: () => void
  disabled?: boolean
}) {
  return (
    <button className="ax-action" onClick={doIt} disabled={disabled}>
      {children}
      <ChevronRight size={16} />
    </button>
  )
}
export function Message({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <div className={'ax-message' + (warn ? ' ax-alert' : '')} role="status">
      <i />
      {children}
    </div>
  )
}
// A dense bank of pins has one Tab stop. Arrow up / down follow the current responsive grid.
export function gridKey(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  const at = buttons.indexOf(event.target as HTMLButtonElement)
  if (at < 0) return
  const cols = buttons.filter((b) => b.offsetTop === buttons[0].offsetTop).length
  const next: Record<string, number> = {
    ArrowLeft: at - 1,
    ArrowRight: at + 1,
    ArrowUp: at - cols,
    ArrowDown: at + cols,
    Home: 0,
    End: buttons.length - 1,
  }
  if (!Object.hasOwn(next, event.key)) return
  event.preventDefault()
  const target = buttons[next[event.key]]
  if (!target) return
  target.focus()
}
export function useGrid(active: number) {
  const [focus, set] = useState<number | null>(null)
  return (n: number) => ({
    tabIndex: n === (focus ?? active) ? 0 : -1,
    onFocus: () => set(n),
    onBlur: () => set(null),
  })
}
