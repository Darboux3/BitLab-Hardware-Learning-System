/**
 * Standalone CPU kernel shared by the Node example, browser preview and worker.
 * The portable file serializes this factory into a worker, so all dependencies
 * must live inside it. Input synthesis and buffer allocation precede timing.
 */
export function toneProgram() {
  function gamma(value: number, power: number) {
    return Math.round(255 * Math.pow(value / 255, power))
  }
  function makeLut(power: number, table = new Uint8Array(256)) {
    for (let i = 0; i < table.length; i++) table[i] = gamma(i, power)
    return table
  }
  function toneDirect(a: Uint8Array, b: Uint8Array, power: number) {
    for (let i = 0; i < a.length; i++) b[i] = gamma(a[i], power)
  }
  function toneTable(a: Uint8Array, b: Uint8Array, lut: Uint8Array) {
    for (let i = 0; i < a.length; i++) b[i] = lut[a[i]]
  }
  function downsample(a: Uint8Array, b: Uint8Array) {
    for (let i = 0; i < b.length; i++) b[i] = (a[2 * i] + a[2 * i + 1] + 1) >> 1
  }
  // A synthetic 128 x 128 monochrome test tile with a sky gradient, disk and layered terrain.
  function makeTile() {
    const w = 128,
      tile = new Uint8Array(w * w)
    for (let x = 0; x < w; x++) {
      const far = 63 + Math.sin(x * 0.16) * 5 + Math.sin(x * 0.37) * 2 + Math.abs(x - 46) * 0.06
      const near = 85 + Math.cos(x * 0.09) * 8 + Math.cos(x * 0.35) * 1.6
      const ridge = 99 + Math.sin(x * 0.057 - 2) * 12 + Math.sin(x * 0.19)
      for (let y = 0; y < w; y++) {
        let v = 28 + y * 2
        if (y < 50 && (x * 1357 + y * 3413 + x * y * 7) % 149 === 0) v = 230
        if ((x - 88) ** 2 + (y - 45) ** 2 < 21 ** 2) v = 251
        if (y > far) v = 129 + Math.floor((y - far) / 4)
        if (y > near) v = 75 + Math.floor((y - near) / 3)
        if (y > ridge) v = 25 + Math.floor((y - ridge) / 2)
        if (y >= 120) v = x * 2 + (x === 127 ? 1 : 0)
        tile[y * w + x] = v
      }
    }
    return tile
  }
  function makeImage(n = 1024 * 1024, power = 0.8, source?: Uint8Array) {
    if (!Number.isSafeInteger(n) || n <= 0 || n % 2 || (source && source.length !== n))
      throw Error('需要偶数个像素，且与输入长度相同。')
    if (!Number.isFinite(power) || power <= 0) throw Error('指数必须是正数。')
    const src = source ?? new Uint8Array(n),
      tmp = new Uint8Array(n),
      output = new Uint8Array(n / 2)
    if (!source) {
      const tile = makeTile()
      for (let i = 0; i < n; i += tile.length) src.set(tile.subarray(0, Math.min(tile.length, n - i)), i)
    }
    const lut = makeLut(power)
    return function thumbnail(table: boolean, rebuild = false) {
      if (table) {
        if (rebuild) makeLut(power, lut)
        toneTable(src, tmp, lut)
      } else toneDirect(src, tmp, power)
      downsample(tmp, output)
      return output
    }
  }
  return { makeImage, makeLut, makeTile, gamma }
}
export const { makeImage, makeLut, makeTile, gamma } = toneProgram()
