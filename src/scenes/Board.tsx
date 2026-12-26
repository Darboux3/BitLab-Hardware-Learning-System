import { useEffect, useState } from 'react'
import { gates, gateOut, seq, type SceneProps } from '../model'

const ink = '#16283a'
const pt = (x: number, y: number, z = 0) => [
  +(283 + x * 0.99 - y * 0.67).toFixed(2),
  +(71 + x * 0.295 + y * 0.58 - z).toFixed(2),
]
const plane = (z = 0, x = 0, y = 0) => 'matrix(.99 .295 -.67 .58 ' + pt(x, y, z).join(' ') + ')'
const pos = (x: number, y: number, z = 0) => 'translate(' + pt(x, y, z).join(' ') + ')'
const traces = [
  'M16 74H37L54 57H119L151 25H274L289 40H379L406 13H475',
  'M9 90H37L58 69H120L155 34H266L284 52H387L411 28H438',
  'M26 34H91L106 19H142',
  'M25 139H84L110 113H147L173 87H216',
  'M12 152H124L154 122H220',
  'M14 163H134L146 175H213',
  'M29 243H125L147 221H261',
  'M34 256H143L177 222H269',
  'M53 275H159L198 236H300L324 260H352',
  'M134 285H170L196 259H270',
  'M214 279H288L307 260',
  'M213 172H334L393 231H493L513 251V268',
  'M310 129H398L421 106H508L517 97',
  'M362 80H417L439 58H471L512 18',
  'M363 93H419L443 69H475L495 49H520',
  'M349 114H401L430 85H516',
  'M515 145V127H484L466 145',
  'M516 211H464L444 191H382L342 151',
  'M351 187L385 221H488L516 193',
  'M286 160L379 253H482L492 263V286',
  'M348 238L374 264H455L478 287',
  'M341 245L371 275H409L420 286',
  'M13 195L34 174H74',
  'M176 14H244L265 35V90',
  'M219 169H318L384 103H465',
]
function GradientDefs() {
  const colors = [
    ['pcb', '#388e86', '#216b70', '#1d5364'],
    ['edge', '#164653', '#143647', '#10283b'],
    ['case', '#445667', '#2a3b4c', '#192638'],
    ['chip', '#38495a', '#27384a', '#162339'],
    ['cream', '#fffdf1', '#fff5db', '#dcc098'],
    ['slot', '#121c29', '#2c3d50', '#405469'],
    ['metal', '#e1ece9', '#a0b9c0', '#567182'],
    ['brass', '#fff0a6', '#ffc258', '#a66827'],
    ['button', '#ffc85b', '#ffb231', '#dd7226'],
    ['bulb', '#ffb16f', '#fc5937', '#b92927'],
    ['bulboff', '#edb597', '#c97c67', '#793d43'],
  ]
  return (
    <defs>
      {colors.map(([id, a, b, c]) => (
        <linearGradient id={'bl' + id} key={id} x1="0%" y1="0%" x2="65%" y2="100%">
          <stop stopColor={a} />
          <stop offset=".56" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
      ))}
      <radialGradient id="halo">
        <stop stopColor="#ffae2b" stopOpacity=".94" />
        <stop offset=".54" stopColor="#ffad28" stopOpacity=".42" />
        <stop offset="1" stopColor="#ff9a32" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="filament" cx=".45" cy=".33">
        <stop stopColor="white" />
        <stop offset=".36" stopColor="#fff6b0" />
        <stop offset="1" stopColor="#ffae39" />
      </radialGradient>
      <pattern id="matrix" patternUnits="userSpaceOnUse" width="6" height="6">
        <circle cx="1.5" cy="1.5" r=".65" fill="#b8ebe2" opacity=".27" />
      </pattern>
      <filter id="blshadow" width="160%" height="190%" x="-30%" y="-40%">
        <feGaussianBlur stdDeviation="10" />
      </filter>
    </defs>
  )
}
function Base() {
  return (
    <>
      <g transform={plane(-38)} filter="url(#blshadow)">
        <rect x="1" y="3" width="538" height="298" rx="22" fill="#63421f" opacity=".24" />
      </g>
      <g transform={plane(-23)}>
        <rect x="1" y="6" width="532" height="298" rx="22" fill="#815525" opacity=".15" />
      </g>
      <g stroke={ink} strokeWidth="3" strokeLinejoin="round">
        {[19, 14, 9, 5, 1, 0].map((z, i) => (
          <rect
            key={z}
            transform={plane(-z)}
            width="532"
            height="298"
            rx="22"
            strokeWidth={i === 0 || !z ? 3.5 : 1}
            fill={z ? (i === 2 ? '#bb934f' : 'url(#bledge)') : 'url(#blpcb)'}
          />
        ))}
      </g>
      <g transform={plane()} fill="none">
        <rect x="3" y="3" width="526" height="292" stroke="#8dd4ba" rx="20" strokeWidth="1.7" />
        <rect x="9" y="9" width="514" height="280" stroke="#a4ecce" opacity=".54" rx="16" />
        <rect width="532" height="298" rx="24" fill="url(#matrix)" />
        {traces.map((d, i) => (
          <path
            d={d}
            key={i}
            stroke={i % 4 === 0 ? '#9bc49c' : '#61b0a1'}
            opacity={i % 4 === 0 ? 0.76 : 0.58}
            strokeWidth={i % 5 === 0 ? 3 : 1.6}
            strokeLinejoin="round"
          />
        ))}
        {[
          [24, 24],
          [24, 274],
          [508, 24],
          [508, 274],
        ].map(([x, y]) => (
          <g key={x + ' ' + y} transform={`translate(${x} ${y})`}>
            <circle r="15" fill="#184252" stroke="#c6d2b1" />
            <circle r="12" stroke={ink} strokeWidth="1.7" fill="url(#blbrass)" />
            <circle r="7.5" fill="#0e2030" />
            <path d="M-6 4Q0-3 6 4Q0 10-6 4" fill="#d5c59d" />
          </g>
        ))}
        {[
          [142, 20],
          [438, 28],
          [514, 96],
          [494, 217],
          [142, 258],
          [198, 235],
          [379, 40],
          [413, 170],
          [84, 139],
          [270, 259],
          [413, 275],
          [502, 124],
          [172, 282],
          [332, 253],
          [121, 166],
          [170, 88],
          [175, 121],
          [68, 174],
          [468, 68],
        ].map(([x, y]) => (
          <circle key={x + ' ' + y} cx={x} cy={y} r="3.1" stroke="#ecc776" strokeWidth="1.6" fill="#183449" />
        ))}
        {[0, 1].map((j) => (
          <g key={j} transform={`translate(${160 + j * 197} 15)`}>
            {seq(9).map((i) => (
              <rect
                key={i}
                x={i * 10}
                y="0"
                width="6.4"
                height="10"
                rx="2"
                stroke="#213648"
                fill="url(#blbrass)"
              />
            ))}
          </g>
        ))}
        <g className="silk" fill="#dcf6dc" fontWeight="bold">
          <text x="46" y="284" fontSize="14" letterSpacing="1.2">
            BITLAB
          </text>
          <text x="46" y="267" fontSize="11" letterSpacing="1.1">
            REV · 01
          </text>
          <text x="367" y="246" fontSize="12">
            R1
          </text>
          <text x="218" y="57" fontSize="12">
            U1
          </text>
          <text x="135" y="65" fontSize="11">
            IN 01
          </text>
          <text x="132" y="233" fontSize="11">
            IN 02
          </text>
          <text x="432" y="219" fontSize="13">
            LED 01
          </text>
          <text x="178" y="274" fontSize="12">
            +
          </text>
          <path d="M192 268h12v-10h13v10h12v-10h13v10h12" fill="none" stroke="#deffdb" strokeWidth="2.5" />
        </g>
      </g>
    </>
  )
}
function Pad({ x, y }: { x: number; y: number }) {
  return (
    <g transform={pos(x, y)} stroke={ink} strokeWidth="1.6">
      <path d="M-9 -7V0A9 5 0 0 0 9 0V-7Z" fill="#af6735" />
      <ellipse cy="-7" rx="9" ry="5" fill="url(#blbrass)" />
      <ellipse cy="-7" rx="5" ry="2.8" fill="#56432e" />
    </g>
  )
}
function Wire({ d, on, color, accent }: { d: string; on: boolean; color: string; accent: string }) {
  return (
    <g strokeLinecap="round" fill="none">
      <path d={d} stroke="#051628" strokeOpacity=".27" strokeWidth="13" transform="translate(0 9)" />
      <path d={d} stroke={ink} strokeWidth="12" />
      <path d={d} stroke={color} strokeWidth="8" />
      <path d={d} stroke={accent} strokeWidth="2.2" transform="translate(0 -2)" />
      {on && <path className="current" d={d} stroke="#ffffcf" strokeWidth="4.3" strokeDasharray="4 41" />}
    </g>
  )
}
function PCBswitch({
  y,
  on,
  label,
  disabled,
  click,
}: {
  y: number
  on: boolean
  label: string
  disabled?: boolean
  click: () => void
}) {
  const x = 80
  const cap = (z: number) => plane(z, x, y)
  return (
    <g
      {...press('开关 ' + label, click, disabled)}
      className={'tap switch' + (disabled ? ' disconnected' : '')}
      aria-pressed={on}
    >
      <g transform={cap(0)}>
        <rect x="-50" y="-51" width="99" height="112" fill="none" stroke="#c6f0d9" strokeWidth="1.6" rx="7" />
        <rect x="-42" y="-40" width="97" height="105" fill="#0d2639" opacity=".54" rx="11" />
      </g>
      {[0, 6, 12, 17].map((z) => (
        <rect
          key={z}
          transform={cap(z)}
          x="-43"
          y="-46"
          rx="9"
          width="86"
          height="96"
          fill={z === 17 ? 'url(#blmetal)' : '#24384a'}
          stroke={ink}
          strokeWidth={z === 0 || z === 17 ? 3.5 : 1}
        />
      ))}
      <g transform={cap(18)}>
        <rect
          x="-37"
          y="-40"
          rx="6"
          width="74"
          height="84"
          fill="url(#blslot)"
          stroke={ink}
          strokeWidth="3"
        />
        <rect x="-29" y="-32" rx="6" width="58" height="68" fill="#0a1929" />
        <path d="M-37-22V-34Q-37-40-32-40H26" stroke="#f5fffb" strokeWidth="1.6" fill="none" />
      </g>
      <g className="lever" style={{ transform: 'translate(' + (on ? '12px,-10px' : '-10px,9px') + ')' }}>
        {[19, 25, 31, 37].map((z) => (
          <rect
            key={z}
            transform={cap(z)}
            x="-29"
            y="-17"
            rx="6"
            width="58"
            height="39"
            fill={z === 37 ? (on ? 'url(#blbutton)' : 'url(#blcream)') : on ? '#ba6421' : '#ab9b84'}
            stroke={ink}
            strokeWidth={z === 37 || z === 19 ? 3.2 : 0.7}
          />
        ))}
        <g transform={cap(37)}>
          <path d="M-26 14V-10Q-26-14-21-14H22" stroke="#fffacd" strokeWidth="2.3" fill="none" />
          {[-9, 0, 9].map((x) => (
            <path
              key={x}
              d={`M${x} -8v21`}
              stroke={on ? '#a65920' : '#938471'}
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
        </g>
      </g>
      <g transform={plane(1, x - 59, y + 8)} className="silk">
        <text x="0" y="0" textAnchor="middle" fontSize="22" fontWeight="900" fill="white">
          {label}
        </text>
      </g>
      <rect className="focus-halo" transform={cap(16)} x="-51" y="-56" width="102" height="114" rx="10" />
    </g>
  )
}
export function press(label: string, fn: () => void, disabled = false) {
  return {
    role: 'button',
    tabIndex: disabled ? -1 : 0,
    'aria-label': label,
    'aria-disabled': disabled,
    onClick: disabled ? undefined : fn,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        fn()
      }
    },
  }
}
export function GateSymbol({ gate, stroke = 'currentColor' }: { gate: number; stroke?: string }) {
  return (
    <g stroke={stroke} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {gate !== 3 ? (
        <>
          <path d="M-48 -14H-29 M-48 14H-29 M27 0H48" />
          {gate === 0 ? (
            <path d="M-28 -27H2A27 27 0 0 1 2 27H-28Z" />
          ) : (
            <>
              <path d="M-34 -27Q11-30 30 0Q11 30-34 27Q-15 0-34-27Z" />
              {gate === 2 && <path d="M-44 -27Q-25 0-44 27" />}
            </>
          )}
        </>
      ) : (
        <>
          <path d="M-48 0H-26 M-26 -28L19 0L-26 28Z M32 0H48" />
          <circle cx="25" r="6" />
        </>
      )}
    </g>
  )
}
function Chip({ gate, click }: { gate: number; click: () => void }) {
  const cap = (z: number) => plane(z, 273, 148)
  return (
    <g className="tap" {...press('切换逻辑门', click)}>
      <g transform={cap(0)}>
        <rect x="-83" y="-81" width="166" height="162" fill="none" stroke="#c9dfcf" strokeWidth="2" rx="4" />
        <rect x="-70" y="-60" width="163" height="163" fill="#0a2030" opacity=".48" rx="14" />
      </g>
      {[-1, 1].map((s) =>
        seq(8).map((i) => {
          const y = 87 + 17.5 * i
          const leads = [
            pt(273 + 65 * s, y, 26),
            pt(273 + 81 * s, y, 26),
            pt(273 + 87 * s, y, 5),
            pt(273 + 99 * s, y, 5),
          ]
          return (
            <g key={s + ' ' + i}>
              <rect
                transform={plane(0, 273 + 95 * s, y)}
                x="-12"
                y="-6"
                width="24"
                height="12"
                fill="#f2c271"
                stroke="#0f2838"
                rx="3"
              />
              {[ink, '#9b6a36', '#ffcf73', '#fff5bd'].map((c, j) => (
                <polyline
                  key={c}
                  strokeWidth={[11, 8, 6, 2][j]}
                  strokeLinejoin="round"
                  fill="none"
                  points={leads.map(([x, y]) => [x, y - [0, 0, 1, 2][j]].join()).join(' ')}
                  stroke={c}
                />
              ))}
            </g>
          )
        }),
      )}
      {[9, 14, 21, 27, 33, 39, 45].map((z) => (
        <rect
          key={z}
          transform={cap(z)}
          x="-73"
          y="-79"
          width="146"
          height="158"
          rx="11"
          stroke={ink}
          strokeWidth={z === 9 || z === 45 ? 3.6 : 1}
          fill={z === 45 ? 'url(#blchip)' : z === 33 ? '#455064' : '#152033'}
        />
      ))}
      <g transform={cap(45)} className="silk">
        <rect
          x="-70"
          y="-76"
          width="140"
          height="152"
          rx="9"
          fill="none"
          stroke="#627082"
          strokeWidth="1.6"
        />
        <path d="M-69 56V-64Q-69-75-58-75H51" fill="none" stroke="#9aa8ac" strokeWidth="1.7" />
        <circle cx="-56" cy="-60" r="5" fill="#0c1c2c" stroke="#667684" strokeWidth="1.2" />
        <g key={gate} className="light-pop">
          <g transform="translate(0 -20) scale(.91)">
            <GateSymbol gate={gate} stroke="#f6f4e2" />
          </g>
          <text textAnchor="middle" fill="#fff4db" fontSize="34" fontWeight="bold" letterSpacing="2" y="38">
            {gates[gate].en}
          </text>
        </g>
        <text textAnchor="middle" fill="#a6c6c7" fontSize="11" y="60" letterSpacing="1.6">
          BL · 0{gate + 1}
        </text>
        <rect className="focus-halo" x="-75" y="-81" width="150" height="162" rx="12" />
      </g>
    </g>
  )
}
function Lamp({ on }: { on: boolean }) {
  return (
    <g transform={pos(447, 148)}>
      <ellipse cx="5" cy="5" rx="42" ry="16" fill="#082236" opacity=".44" />
      <g stroke={ink} strokeWidth="2.5">
        {[-13, 13].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy={x * 0.25} rx="9" ry="5" fill="url(#blbrass)" />
            <rect x={x - 3.7} y="-37" width="7.4" height={37 + x * 0.25} rx="2" fill="#d6d8c1" />
          </g>
        ))}
        <path d="M-33-44V-30C-31-8 31-8 33-30V-44Z" fill="#862e2c" />
        <ellipse cy="-42" rx="33" ry="16" fill="#f57043" />
      </g>
      {on && <circle className="halo" cy="-66" r="101" fill="url(#halo)" />}
      <path
        d="M-28-41V-71A28 28 0 0 1 28-71V-41C26-21-26-21-28-41Z"
        stroke={on ? '#a23820' : ink}
        strokeWidth="2.4"
        fill={on ? 'url(#blbulb)' : 'url(#blbulboff)'}
      />
      <path
        d="M-13-35V-59H-6L2-53H13V-32"
        stroke={on ? '#ffdb69' : '#782f2d'}
        strokeWidth="4"
        opacity=".7"
        fill="none"
      />
      {on && (
        <g className="light-pop">
          <path d="M-22-62V-72A22 22 0 0 1 22-72V-62C19-46-19-46-22-62Z" fill="url(#filament)" />
          {[-72, -36, 0, 36, 72].map((a, i) => (
            <path
              className="ray"
              key={a}
              d={'M0 -112v-' + (i % 2 ? 10 : 15)}
              transform={`rotate(${a} 0 -69)`}
              stroke="#f89021"
              strokeLinecap="round"
              strokeWidth="4.2"
              style={{ animationDelay: i * 0.16 + 's' }}
            />
          ))}
        </g>
      )}
      <path
        d="M-19-68Q-20-82-10-87"
        stroke="#fffcdd"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
        opacity=".92"
      />
      <path d="M-27-36Q-3-20 27-37" stroke="#ffba73" strokeWidth="3" fill="none" />
    </g>
  )
}
function Extras() {
  return (
    <>
      {[
        [311, 48],
        [337, 48],
        [421, 261],
        [448, 261],
        [475, 261],
        [173, 63],
        [176, 240],
        [123, 37],
        [96, 143],
      ].map(([x, y]) => (
        <g key={x} transform={pos(x, y)}>
          <rect
            transform="matrix(.99 .295 -.67 .58 0 0)"
            x="-10"
            y="-7"
            width="22"
            height="15"
            rx="1"
            fill="#192638"
          />
          <g transform="matrix(.99 .295 -.67 .58 0 -4)" stroke="#183243" strokeWidth="1.4">
            <rect x="-11" y="-8" width="22" height="16" fill="url(#blmetal)" rx="2" />
            <rect x="-6" y="-8" width="12" height="16" fill="#344559" />
          </g>
        </g>
      ))}
      <g transform={plane(3, 410, 177)} stroke={ink} strokeWidth="2">
        <path d="M0-43V43" strokeWidth="6" />
        <path d="M0-43V43" stroke="#d6deca" strokeWidth="3.3" />
        <rect x="-10" y="-25" width="20" height="50" rx="8" fill="#f1d4a0" />
        {['#943425', '#c64328', '#6b3733', '#d49537'].map((c, i) => (
          <path key={i} d={`M-9 ${-16 + i * 10}h18`} stroke={c} strokeWidth="4" />
        ))}
      </g>
      {[
        [374, 279],
        [396, 279],
        [473, 48],
      ].map(([x, y]) => (
        <g key={x} transform={pos(x, y)}>
          <path d="M-9 -16V0Q0 8 9 0V-16Z" stroke={ink} strokeWidth="2" fill="#2b3852" />
          <ellipse cy="-16" rx="9" ry="5" stroke={ink} strokeWidth="2" fill="#e5e0ca" />
          <path d="M-6 -15L6 -17M-1 -20L1 -12" stroke="#70808b" strokeWidth="1.6" />
        </g>
      ))}
    </>
  )
}
function Tag({
  x,
  y,
  point,
  via,
  w = 123,
  text,
  val,
  click,
  off = false,
  down = false,
}: {
  x: number
  y: number
  point: number[]
  via: string
  w?: number
  text: string
  val?: number
  click: () => void
  off?: boolean
  down?: boolean
}) {
  return (
    <g
      className={'board-tag' + (off ? ' disconnected' : '')}
      {...press(down ? '选择逻辑门' : text, click, off)}
    >
      <polyline
        points={point.join() + ' ' + via}
        stroke="#284356"
        strokeDasharray="4 4"
        fill="none"
        strokeWidth="1.6"
      />
      <circle cx={point[0]} cy={point[1]} r="8" fill="#44d9b7" opacity=".32" />
      <circle cx={point[0]} cy={point[1]} r="5.1" fill="#fffce7" stroke="#118068" strokeWidth="2.6" />
      <g transform={`translate(${x} ${y})`}>
        <g className="tag-face">
          <rect className="tag-shadow" width={w} height="44" rx="10" y="3" fill="#907347" opacity=".17" />
          <rect
            className="tag-box"
            width={w}
            height="44"
            rx="10"
            fill="#fffdf5"
            stroke="#afaa99"
            strokeWidth="1.3"
          />
          <text x="15" y="28.4" fontSize="18" fontWeight="bold" fill="#20344a">
            {text}
          </text>
          {val !== undefined ? (
            <g>
              <rect x={w - 41} y="8" width="30" height="28" rx="7" fill={val ? '#d4f3e4' : '#ebe6dc'} />
              <text
                className="light-pop"
                key={val}
                x={w - 26}
                y="28.8"
                fontSize="20"
                fontWeight="bold"
                textAnchor="middle"
                fill={val ? '#087b67' : '#687078'}
              >
                {off ? '–' : val}
              </text>
            </g>
          ) : (
            down && (
              <path
                d={`M${w - 28} 19l6 6 6-6`}
                stroke="#3c5563"
                strokeWidth="2.6"
                fill="none"
                strokeLinecap="round"
              />
            )
          )}
        </g>
      </g>
    </g>
  )
}
export function Board({ v, set }: SceneProps) {
  const [detail, show] = useState(false)
  const [menu, open] = useState(false)
  useEffect(() => {
    if (!menu && !detail) return
    const close = () => {
      show(false)
      open(false)
    }
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.gate-popup,.board-tag,.led-tip,.lamp-touch')) close()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [menu, detail])
  const { gate, a, b } = v,
    out = gateOut(v)
  const toggleA = () => set({ a: 1 - a }),
    toggleB = () => set({ b: 1 - b }),
    next = () => set({ gate: (gate + 1) % 4 })
  return (
    <div className="board-area">
      <svg
        viewBox="0 0 900 445"
        className="board"
        aria-label="逻辑门电路板，点击开关改变输入，点击芯片切换逻辑门"
      >
        <GradientDefs />
        <Base />
        <Extras />
        <Pad x={132} y={86} />
        <Pad x={178} y={103} />
        <Pad x={132} y={213} />
        <Pad x={178} y={193} />
        <Wire
          d={`M${pt(132, 86, 8)} C353 67 427 78 ${pt(178, 103, 8)}`}
          color="#ec8f26"
          accent="#ffce60"
          on={!!a}
        />
        {gate !== 3 && (
          <Wire
            d={`M${pt(132, 213, 8)} C258 147 338 153 ${pt(178, 193, 8)}`}
            color="#3dbb99"
            accent="#87f5cb"
            on={!!b}
          />
        )}
        <Pad x={374} y={148} />
        <Pad x={409} y={143} />
        <Wire
          d={`M${pt(374, 148, 8)} C544 129 610 160 ${pt(409, 143, 8)}`}
          color="#f26945"
          accent="#ffb977"
          on={!!out}
        />
        <PCBswitch y={84} label="A" on={!!a} click={toggleA} />
        <PCBswitch y={213} label="B" on={!!b} click={toggleB} disabled={gate === 3} />
        <Chip gate={gate} click={next} />
        <Lamp on={!!out} />
        <Tag x={88} y={30} point={pt(66, 85, 32)} via="235,52 188,52" text="输入 A" val={a} click={toggleA} />
        <Tag
          x={34}
          y={281}
          point={pt(63, 219, 27)}
          via="126,253 126,287"
          text="输入 B"
          val={b}
          click={toggleB}
          off={gate === 3}
        />
        <Tag
          x={495}
          y={10}
          w={gate === 2 ? 166 : 147}
          point={pt(277, 82, 44)}
          via="537,97 537,50"
          text={gates[gate].name + ' ' + gates[gate].en}
          click={() => {
            show(false)
            open(!menu)
          }}
          down
        />
        <Tag
          x={732}
          y={112}
          point={pt(470, 153, 79)}
          via="722,134 747,134"
          text="输出 Y"
          val={out}
          click={() => show(!detail)}
        />
        <g className="tap lamp-touch" {...press('查看指示灯说明', () => show(!detail))}>
          <rect x="592" y="177" width="72" height="103" fill="transparent" rx="30" />
        </g>
      </svg>
      {menu && (
        <div className="gate-popup fade" role="group" aria-label="选择逻辑门">
          {gates.map((g, i) => (
            <button
              key={i}
              aria-pressed={gate === i}
              onClick={() => {
                set({ gate: i })
                open(false)
              }}
            >
              {g.name} <b>{g.en}</b>
            </button>
          ))}
        </div>
      )}
      {detail && (
        <button className="led-tip" onClick={() => show(false)}>
          输出为 {out}，LED {out ? '亮' : '灭'}。串联电阻用于限制电流。<span>×</span>
        </button>
      )}
    </div>
  )
}
