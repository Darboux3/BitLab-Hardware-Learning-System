import { useState } from 'react'
import { ArrowRight, Check, CircleX } from 'lucide-react'
import type { Question } from './course'

export function QuestionCard({
  item,
  onGrade,
  onNext,
  nextLabel,
  order = [0, 1, 2],
  singleTry = false,
}: {
  item: Question
  onGrade: (ok: boolean) => void
  onNext: () => void
  nextLabel: string
  order?: number[]
  singleTry?: boolean
}) {
  const [picked, choose] = useState(-1)
  const [checked, grade] = useState(false)
  const [title, options, correct, reason] = item
  const ok = picked === correct
  return (
    <div className="col ax-question grow">
      <h2>{title}</h2>
      <div className="options">
        {order.map((i, k) => (
          <button
            key={i}
            disabled={checked}
            aria-pressed={picked === i}
            className={picked !== i ? '' : !checked ? 'selected' : ok ? 'right' : 'wrong'}
            onClick={() => choose(i)}
          >
            <b>{'ABC'[k]}</b>
            <span>{options[i]}</span>
            {checked && picked === i && (ok ? <Check size={17} /> : <CircleX size={17} />)}
          </button>
        ))}
      </div>
      {checked && (
        <div className={'response' + (ok ? '' : ' caution')} role="status">
          <strong>
            {ok ? '答对了！' : singleTry ? '正确答案是 ' + options[correct] + '。' : '再想一想'}
          </strong>
          {reason}
        </div>
      )}
      <button
        className="primary push"
        disabled={picked === -1}
        onClick={() => {
          if (!checked) {
            grade(true)
            onGrade(ok)
          } else if (!ok && !singleTry) {
            grade(false)
            choose(-1)
          } else onNext()
        }}
      >
        {!checked ? '提交答案' : ok || singleTry ? nextLabel : '再试一次'}
        <ArrowRight size={17} />
      </button>
    </div>
  )
}
