import { useState, useRef } from 'react'
import { Download, Upload } from 'lucide-react'
import { downloadText } from './download'
import { key, type Progress } from './state'
import { loadBoard, parseBackup, type Snapshot } from './backup'
import type { Study } from './advanced/study'
export function DataPanel({
  id,
  progress,
  study,
  restore,
}: {
  id: number
  progress: Progress[]
  study: Study
  restore: (s: Snapshot) => void
}) {
  const [pending, set] = useState<Snapshot | null>(null)
  const [message, say] = useState('')
  const latest = useRef(0)
  const field = useRef<HTMLInputElement>(null)
  const download = () => {
    try {
      const data: Snapshot = {
        schema: 'bitlab-1',
        revision: 2,
        chapter: id,
        progress,
        board: loadBoard(key + '.board'),
        study,
      }
      downloadText(
        'BitLab-学习备份-' + new Date().toISOString().slice(0, 10) + '.json',
        JSON.stringify(data),
        'application/json',
      )
      say('已导出主线、进阶与对照、流水线、推理调度、诊断实战、复习和当前电路。实测与扩展曲线请另存为 CSV。')
    } catch {
      say('当前浏览器无法读取本地存储，未能生成备份。')
    }
  }
  const read = async (file: File) => {
    const turn = ++latest.current
    set(null)
    say('')
    try {
      if (file.size > 200000) throw Error()
      const data = parseBackup(await file.text())
      if (turn !== latest.current) return
      set(data)
      say('')
    } catch {
      if (turn !== latest.current) return
      say('无法识别这份备份，请选择由 BitLab 导出的 JSON 文件。当前记录未更改。')
    }
  }
  return (
    <div className="col data-panel">
      <div className="row">
        <button className="secondary" onClick={download}>
          <Download size={16} />
          导出备份
        </button>
        <button className="secondary" onClick={() => field.current?.click()}>
          <Upload size={16} />
          恢复备份
        </button>
        <input
          hidden
          ref={field}
          type="file"
          accept=".json,application/json"
          aria-label="备份文件"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void read(file)
            e.currentTarget.value = ''
          }}
        />
      </div>
      {message && <p role="status">{message}</p>}
      {pending && (
        <div className="response caution">
          备份中有 {pending.progress.reduce((n, p) => n + p.quiz + p.tasks, 0)} 项主线记录、
          {pending.board.nodes.length} 个电路元件。恢复将覆盖主线进度和电路，实测记录保留。
          {!pending.study
            ? '这是旧版备份，将保留进阶、流水线、推理调度和诊断实战，重新整理主线错题。'
            : pending.revision !== 2
              ? '这是旧版备份，将恢复进阶与复习记录。备份中缺少的固定对照、流水线、推理调度和诊断实战将保留当前记录。'
              : '进阶与对照、流水线、推理调度、诊断实战和复习也将替换为备份时的状态。'}
          <div className="row">
            <button className="secondary" onClick={() => set(null)}>
              取消
            </button>
            <button
              className="secondary"
              onClick={() => {
                try {
                  restore(pending)
                } catch {
                  say('本地存储不可用，恢复失败。')
                }
              }}
            >
              确认恢复
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function RepairNotice({ progress, study }: { progress: string | null; study: string | null }) {
  const [dismissed, hide] = useState(false)
  if (dismissed || (progress === null && study === null)) return null
  const original = { ...(progress !== null ? { progress } : {}), ...(study !== null ? { study } : {}) }
  return (
    <div className="warning repair-notice" role="status">
      <span>部分本地记录无法读取，已保留通过校验的章节和实验。刷新前可另存原始记录用于排查。</span>
      <button
        className="link"
        onClick={() => downloadText('BitLab-待修复记录.txt', JSON.stringify(original, null, 2), 'text/plain')}
      >
        <Download size={15} />
        另存原始记录
      </button>
      <button className="link" onClick={() => hide(true)}>
        知道了
      </button>
    </div>
  )
}
