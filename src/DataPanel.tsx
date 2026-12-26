import { useState, useRef } from 'react'
import { Download, Upload } from 'lucide-react'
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
  const field = useRef<HTMLInputElement>(null)
  const download = () => {
    try {
      const data: Snapshot = {
        schema: 'bitlab-1',
        chapter: id,
        progress,
        board: loadBoard(key + '.board'),
        study,
      }
      const a = document.createElement('a')
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
      a.href = url
      a.download = 'BitLab-学习备份-' + new Date().toISOString().slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      say('备份包含 8 章主线、5 个进阶实验、复习记录和当前电路。实测记录请另存为 CSV。')
    } catch {
      say('当前浏览器无法读取本地存储，未能生成备份。')
    }
  }
  const read = async (file: File) => {
    set(null)
    try {
      if (file.size > 200000) throw Error()
      const data = parseBackup(await file.text())
      set(data)
      say('')
    } catch {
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
          {pending.study
            ? '进阶与复习记录也将恢复为备份时的状态。'
            : '这是旧版备份，将保留当前进阶实验记录，重新整理主线错题。'}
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
