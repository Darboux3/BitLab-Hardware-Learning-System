import { useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, ArrowLeft, CheckCircle2, RotateCcw, Shuffle, BookOpen, ChevronRight } from 'lucide-react'
import { Art, Mascot } from './Art'
import { pad } from './model'
import { QuestionCard } from './QuestionCard'
import { mixedQuiz, recordMiss, recordReview, reviewOrder, type Card, type Study } from './advanced/study'
import type { Progress } from './state'
import { topics } from './advanced/course'

type Props = {
  list: (Card & { count: number; needs: boolean })[]
  save: Dispatch<SetStateAction<Study>>
  progress: Progress[]
  put: Dispatch<SetStateAction<Progress[]>>
  lesson: (q: Card) => void
  close: () => void
  ring: () => void
}
const origin = (q: Card) =>
  (q.track ? '进阶实验 ' : '主线第 ') + pad(q.id + 1) + (q.track ? '' : ' 章') + ' · ' + q.name

export function Review({ list, save, progress, put, lesson, close, ring }: Props) {
  const [deck, load] = useState<{ q: Card; order: number[] }[]>([])
  const [label, title] = useState('')
  const [at, step] = useState(0)
  const [marks, mark] = useState<boolean[]>([])
  const [round, inc] = useState(0)
  const pending = list.filter((q) => q.needs)
  const current = deck[at]
  const solved = marks.filter(Boolean).length
  const begin = (items: Card[], name: string) => {
    load(items.map((q) => ({ q, order: reviewOrder(q) })))
    step(0)
    inc((n) => n + 1)
    mark([])
    title(name)
    window.scrollTo({ top: 0 })
  }
  const home = () => begin([], '')
  const start = () => begin(pending.slice(0, 5), '错题重练')
  const mix = () => begin(mixedQuiz(), '混合自测')
  const wrong = deck.flatMap(({ q }, i) => (marks[i] === false ? [q] : []))
  return (
    <section className="recall fade">
      <div className="subtop">
        <button className="link" onClick={deck.length ? home : close}>
          <ArrowLeft size={16} />
          {deck.length ? '返回复习站' : '返回学习'}
        </button>
        <span className="small-label">BITLAB　/　REVIEW</span>
      </div>
      {!deck.length ? (
        <>
          <div className="block recall-intro">
            <div>
              <h1>复习站</h1>
              <p>
                {pending.length
                  ? '有 ' + pending.length + ' 道错题待重练，先练失误次数较多的题。'
                  : list.length
                    ? '错题都已独立答对。可以再测一次，也可以回到实验台。'
                    : '还没有错题。试试从主线抽三题、进阶抽两题，看看哪些内容值得再学。'}
              </p>
            </div>
            <Mascot size={80} happy={!pending.length} />
            <div className="row">
              {!!pending.length && (
                <button className="primary" onClick={start}>
                  <RotateCcw size={17} />
                  开始重练 · {Math.min(pending.length, 5)} 题
                </button>
              )}
              <button className={pending.length ? 'secondary' : 'primary'} onClick={mix}>
                <Shuffle size={17} />
                混合自测 · 5 题
              </button>
            </div>
          </div>
          <div className="recall-rule">
            每题只提交一次，提交后再看解析。独立答对后移入「已巩固」，再答错会回到待练列表。这里的练习不增加章节完成度。
          </div>
          {[true, false].map((needs) => {
            const items = list.filter((q) => q.needs === needs)
            if (!items.length) return null
            return (
              <section className="block recall-set" key={String(needs)}>
                <h2>
                  {needs ? '待重练' : '已巩固'} <small>{items.length}</small>
                </h2>
                {items.map((q) => (
                  <div className="recall-item" key={q.key}>
                    <button onClick={() => begin([q], '单题练习')}>
                      <Art id={q.track ? topics[q.id].link : q.id} />
                      <span>
                        <small>
                          {origin(q)}　·　曾答错 {q.count} 次
                        </small>
                        {q.content[0]}
                      </span>
                      <ChevronRight size={18} />
                    </button>
                    <button className="link" onClick={() => lesson(q)}>
                      <BookOpen size={14} />
                      回看原理
                    </button>
                  </div>
                ))}
              </section>
            )
          })}
        </>
      ) : current ? (
        <section className="block recall-sheet">
          <div className="subtop">
            <b>{label}</b>
            <span>
              {pad(at + 1)} / {pad(deck.length)}
            </span>
          </div>
          <div className="recall-track" aria-label={'本组答对 ' + solved + ' 题'}>
            {deck.map(({ q }, i) => (
              <i
                key={q.key}
                className={i >= marks.length ? (i === at ? 'now' : '') : marks[i] ? 'pass' : 'fail'}
              />
            ))}
          </div>
          <span className="small-label">{origin(current.q)}</span>
          <QuestionCard
            key={round + '-' + at}
            item={current.q.content}
            order={current.order}
            singleTry
            onGrade={(ok) => {
              mark((prev) => [...prev, ok])
              if (ok) ring()
              else if (!current.q.track) put((prev) => recordMiss(prev, current.q))
              save((prev) => recordReview(prev, progress, current.q, ok))
            }}
            onNext={() => {
              step(at + 1)
              window.scrollTo({ top: 0 })
            }}
            nextLabel={at + 1 === deck.length ? '查看结果' : '下一题'}
          />
          {marks[at] === false && (
            <p className="recall-note">本题已加入待重练列表。看完解析后，下一轮再独立回答。</p>
          )}
        </section>
      ) : (
        <section className="block recall-sheet">
          <div className="row">
            <Mascot size={58} happy={!wrong.length} />
            <h1>
              本轮答对 {solved} / {deck.length} 题
            </h1>
          </div>
          {!wrong.length ? (
            <p className="row">
              <CheckCircle2 size={18} />
              全部独立答对。
              {pending.length
                ? '还有 ' + pending.length + ' 道错题待练。'
                : '可以回到实验里试着解释一次结果。'}
            </p>
          ) : (
            <>
              <p>这几题还需要巩固。点开对应原理，再回来练一次。</p>
              <div className="review">
                {wrong.map((q) => (
                  <button key={q.key} onClick={() => lesson(q)}>
                    <BookOpen size={16} />
                    {origin(q)}
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="row">
            {!!pending.length && (
              <button className="primary" onClick={start}>
                继续重练
                <ArrowRight size={16} />
              </button>
            )}
            <button className={pending.length ? 'secondary' : 'primary'} onClick={mix}>
              再测 5 题<Shuffle size={16} />
            </button>
            <button className="link" onClick={close}>
              返回学习
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}
    </section>
  )
}
