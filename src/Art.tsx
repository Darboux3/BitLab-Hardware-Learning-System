import { seq } from './model'
export function Mascot({ size = 44, happy = false }: { size?: number; happy?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" fill="none" className="mascot" aria-hidden>
      <g stroke="#1b3542" strokeWidth="2.5" strokeLinejoin="round">
        {seq(4).map((i) => (
          <path
            key={i}
            d="M4 16h5M4 26h5M4 36h5"
            transform={'rotate(' + 90 * i + ' 26 26)'}
            strokeLinecap="round"
            strokeWidth="3.5"
          />
        ))}
        <rect x="8" y="9" width="36" height="36" rx="9" fill="#157f75" />
        <rect x="8" y="6.8" width="36" height="35" rx="8.5" fill="#5bd8b7" />
        <rect x="13" y="12" width="26" height="24.5" rx="5.5" fill="#fff5d6" strokeWidth="2.3" />
        <g strokeLinecap="round" className="eyes" strokeWidth="3.2">
          {happy ? <path d="M17.5 23l2-2 2 2m9 0 2-2 2 2" /> : <path d="M20 21v3m12-3v3" />}
        </g>
        <path d="M23 28Q26 31 29 28" strokeWidth="2" strokeLinecap="round" />
        <path d="M38 9l5-5" strokeLinecap="round" />
        <circle cx="44" cy="4.5" r="3" fill="#ffb441" strokeWidth="1.8" />
      </g>
    </svg>
  )
}
export function Art({ id }: { id: number }) {
  return (
    <svg
      viewBox="0 0 80 70"
      className="art"
      fill="none"
      stroke="#213344"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <ellipse cx="41" cy="57" rx="29" ry="7.5" stroke="none" fill="#835623" opacity=".12" />
      {id === 0 && (
        <>
          <path d="M9 42v6l38 13 25-15v-6" fill="#257069" />
          <path d="M9 42l25-15 38 13-25 15Z" fill="#51b5a2" />
          <path d="M22 41v-6l13-8 19 6v8l-13 8z" fill="#182838" />
          <path d="M22 35l13-8 19 6-13 9Z" fill="#3f4c5c" />
          <path d="M26 33v-7l12-5 11 4v8l-9 5Z" fill="#ffb133" />
          <path d="M26 26l11-6 12 5-11 6Z" fill="#ffe09b" />
          <path d="M30 27l8-4m-4 6 8-5M56 38v-9m6 7v-9" />
          <ellipse cx="59" cy="27" rx="8" ry="3.9" fill="#ff672d" />
          <path d="M53 26v-7a6 6 0 0 1 12 0v7q-6 4-12 0" fill="#ff7846" />
          <path d="M56 21v-3" stroke="white" />
          <path d="M59 8V4m-10 9-3-3m23 3 3-3" stroke="#ed9026" strokeWidth="2.5" />
        </>
      )}
      {id === 1 && (
        <>
          <path d="M14 48l31 11L69 45V19L36 9 13 23Z" fill="#dc8a39" />
          <path d="M14 49l31 11V33L13 23Z" fill="#fcb446" />
          <path d="M45 33l24-14-33-10-23 14Z" fill="#ffe097" />
          <path d="M55 38l7-4m-7 9 7-4m-5-12v15M27 23l9-5m3 8 9-5" strokeWidth="3" />
          <g strokeWidth="3" transform="matrix(1 .32 0 1 20 33)">
            <rect x="1" width="8" height="13" rx="3" />
            <path d="M14 3l4-3v13" />
          </g>
        </>
      )}
      {id === 2 && (
        <>
          {seq(7).map((i) => (
            <path
              key={i}
              d={`M${11 + i * 5} ${40 + i * 2}v7m${35 + i * 5 - i * 10} ${7 - i * 4}v-7`}
              strokeWidth="3"
            />
          ))}
          <path d="M7 32v8l37 15 29-17v-8" fill="#536686" />
          <path d="M7 32l37 15 29-17-36-13Z" fill="#99b5d4" />
          <path d="M16 30v-6L37 12 64 23v6L44 42Z" fill="#30475c" />
          <path d="M16 24l21-12 27 11-20 12Z" fill="#edf1ef" />
          <text
            transform="matrix(.94 .37 -.72 .45 24 23)"
            fill="#20324a"
            fontWeight="900"
            fontSize="15"
            strokeWidth=".6"
          >
            CPU
          </text>
        </>
      )}
      {id === 3 && (
        <g transform="matrix(1 -.36 0 1 0 9)">
          <path d="M9 27l3-3h57l3 3v24l-3 3H12l-3-3Z" fill="#3e8976" />
          <rect x="9" y="27" width="59" height="27" rx="2" fill="#63c593" />
          {seq(4).map((i) => (
            <rect key={i} x={14 + 13 * i} y="31" width="9" height="14" rx="1.5" fill="#25394b" />
          ))}
          <path d="M13 49h51v5H13z" fill="#ffc257" />
          {seq(9).map((i) => (
            <path key={i} d={'M' + (18 + 5 * i) + ' 50v3'} strokeWidth="1.2" />
          ))}
        </g>
      )}
      {id === 4 && (
        <>
          <path d="M10 35v9l34 15 28-17v-9" fill="#504879" />
          <path d="M10 35l33 15 29-17-34-13Z" fill="#9388d3" />
          {[
            [23, 22],
            [40, 29],
            [11, 31],
            [27, 38],
          ].map(([x, y], i) => (
            <g key={x} transform={`translate(${x + 3} ${y - 3})`}>
              <path d="M0 0v7l14 6 11-7v-7" fill="#655799" />
              <path d="M0 0l14 6 11-7-14-6Z" fill={i === 1 ? '#ffd776' : '#cbc2ff'} />
            </g>
          ))}
        </>
      )}
      {id === 5 && (
        <g transform="matrix(1 -.29 0 1 1 8)">
          <path d="M9 25h61v29H9zM5 20h5v39" fill="#389e85" />
          <rect x="14" y="19" width="59" height="31" fill="#345165" rx="3" />
          <path d="M24 54h30v4H24z" fill="#f8b83c" />
          {[29, 57].map((x) => (
            <g key={x} transform={'translate(' + x + ' 34)'}>
              <circle r="12" fill="#1b3341" />
              {seq(6).map((i) => (
                <path
                  key={i}
                  transform={`rotate(${60 * i})`}
                  d="M0 0Q-5-6-1-9Q4-7 0 0"
                  strokeWidth=".6"
                  fill="#b1edcf"
                />
              ))}
              <circle r="3" fill="#ffcd57" />
            </g>
          ))}
        </g>
      )}
      {id === 6 && (
        <>
          <path d="M11 48l28 12 32-15-27-11Z" fill="#9cacc0" />
          {(
            [
              [19, 22, '#69caa9'],
              [34, 32, '#ff9956'],
              [49, 34, '#ffcb50'],
            ] as const
          ).map(([x, h, c]) => (
            <g key={x} transform={`translate(${x} ${48 - (x - 19) / 4})`}>
              <rect x="0" y={-h} width="11" height={h} fill={c} />
              <path d={`M0 ${-h}l6-4h11l-6 4Z`} fill="#fff0c5" />
              <path d={`M11 0l6-4v${-h}l-6 4Z`} fill="#b67448" />
            </g>
          ))}
        </>
      )}
      {id === 7 && (
        <>
          <path d="M14 13h49v35H14z" fill="#8dccd2" />
          <rect x="10" y="16" width="50" height="35" rx="4" fill="#385063" />
          <path d="M15 21h40v24H15z" fill="#f8f2d8" />
          <path d="M19 37h8l5-10 5 13 4-8h10" stroke="#198271" strokeWidth="2.8" />
          <path d="M31 51l-3 7H20h30-8l-3-7" fill="#a4b8c2" />
          <path d="M59 48l10 10" strokeWidth="7" />
          <path d="M59 48l10 10" stroke="#fc9949" strokeWidth="3.4" />
          <circle cx="53" cy="42" r="11" fill="#ffbc41" />
          <circle cx="53" cy="42" r="7" fill="#f8f8e8" />
        </>
      )}
    </svg>
  )
}
