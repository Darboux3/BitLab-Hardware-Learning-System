import type { RecordSet, Sample } from './measure'

// Kept self-contained so the offline build can run it in a dedicated worker.
function runGPU() {
  self.onmessage = async (event: MessageEvent<{ n: number; windowSize: number }>) => {
    const { n, windowSize } = event.data
    const reply = (value: unknown) => self.postMessage(value)
    let device: GPUDevice | undefined
    const unavailable =
      '未找到支持 WebGPU 的硬件适配器。请用启用硬件加速的 Chrome 或 Edge 打开，或改用 CPU 实验。'
    try {
      const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
      if (
        !adapter ||
        adapter.info?.isFallbackAdapter ||
        /swiftshader|llvmpipe/i.test(adapter.info?.architecture || '')
      )
        throw Error(unavailable)
      const label =
        [adapter.info?.vendor, adapter.info?.architecture].filter(Boolean).join(' ') || 'WebGPU 适配器'
      device = await adapter.requestDevice()
      const d = device
      d.pushErrorScope('validation')
      const bytes = n * 4
      const input = new Uint32Array(n)
      for (let i = 0; i < n; i++) input[i] = ((i % 137) * 7 + Math.floor(i / 139)) % 256
      const expected = new Uint32Array(n),
        actual = new Uint32Array(n)
      const src = d.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })
      const dst = d.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
      const read = d.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
      const module = d.createShaderModule({
        code: `
      @group(0) @binding(0) var<storage,read> samples:array<u32>;
      @group(0) @binding(1) var<storage,read_write> filtered:array<u32>;
      @compute @workgroup_size(256)
      fn main(@builtin(global_invocation_id) id:vec3<u32>){
        var sum=0u;
        for(var j=0u;j<${windowSize}u;j++){
          sum += samples[(id.x + j) & ${n - 1}u];
        }
        filtered[id.x]=sum/${windowSize}u;
      }
    `,
      })
      const pipeline = await d.createComputePipelineAsync({
        layout: 'auto',
        compute: { entryPoint: 'main', module },
      })
      const group = d.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: src } },
          { binding: 1, resource: { buffer: dst } },
        ],
      })
      const initError = await d.popErrorScope()
      if (initError) throw Error(initError.message)
      function cpu() {
        const t = performance.now()
        for (let i = 0; i < n; i++) {
          let sum = 0
          for (let j = 0; j < windowSize; j++) sum += input[(i + j) & (n - 1)]
          expected[i] = Math.floor(sum / windowSize)
        }
        return performance.now() - t
      }
      async function gpu(resident = false) {
        const t = performance.now()
        if (!resident) d.queue.writeBuffer(src, 0, input)
        const encoder = d.createCommandEncoder()
        const pass = encoder.beginComputePass()
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, group)
        pass.dispatchWorkgroups(n / 256)
        pass.end()
        if (!resident) encoder.copyBufferToBuffer(dst, 0, read, 0, bytes)
        d.queue.submit([encoder.finish()])
        if (!resident) {
          await read.mapAsync(GPUMapMode.READ)
          actual.set(new Uint32Array(read.getMappedRange()))
          read.unmap()
        } else await d.queue.onSubmittedWorkDone()
        return performance.now() - t
      }
      // A resident dispatch omits readback from its timed region. Verify the actual
      // device result afterwards instead of reusing the preceding round-trip copy.
      async function readResident() {
        const encoder = d.createCommandEncoder()
        encoder.copyBufferToBuffer(dst, 0, read, 0, bytes)
        d.queue.submit([encoder.finish()])
        await read.mapAsync(GPUMapMode.READ)
        actual.set(new Uint32Array(read.getMappedRange()))
        read.unmap()
        verify()
      }
      function verify() {
        let s = 0
        for (let i = 0; i < n; i++) {
          if (expected[i] !== actual[i]) throw Error('CPU 与 GPU 的结果不同，已停止并丢弃本次成绩。')
          s += actual[i]
        }
        return s
      }
      cpu()
      await gpu()
      const answer = verify()
      await gpu(true)
      await readResident()
      reply({ step: 0 })
      const samples: Sample[] = []
      for (let i = 0; i < 5; i++) {
        const first = i % 2 ? await gpu() : cpu()
        reply({ step: i * 3 + 1 })
        const second = i % 2 ? cpu() : await gpu()
        if (verify() !== answer) throw Error('结果校验未通过，请重新测试。')
        reply({ step: i * 3 + 2 })
        const resident = await gpu(true)
        await readResident()
        samples.push({ a: i % 2 ? second : first, b: i % 2 ? first : second, resident })
        reply({ step: i * 3 + 3 })
      }
      reply({
        result: {
          mode: 2,
          n,
          workers: 1,
          windowSize,
          adapter: label,
          logical: navigator.hardwareConcurrency || 0,
          samples,
          answer,
          at: Date.now(),
        },
      })
    } catch (e) {
      const message = (e as Error).message
      reply({ error: message === unavailable ? unavailable : '本次 WebGPU 实验无法完成。' + message })
    } finally {
      device?.destroy()
    }
  }
}

export function measureGPU(
  n: number,
  windowSize: number,
  signal: AbortSignal,
  progress: (i: number) => void,
) {
  return new Promise<RecordSet>((resolve, reject) => {
    const url = URL.createObjectURL(new Blob(['(' + runGPU.toString() + ')()'], { type: 'text/javascript' }))
    const w = new Worker(url)
    const clean = () => {
      clearTimeout(timer)
      w.terminate()
      URL.revokeObjectURL(url)
      signal.removeEventListener('abort', stop)
    }
    const fail = (message: string) => {
      clean()
      reject(Error(message))
    }
    const stop = () => fail('测试已停止。')
    const timer = setTimeout(() => fail('测试超时。请缩小计算规模后重试。'), 60000)
    w.onerror = () => fail('无法启动 GPU 实验。请用支持 WebGPU 的 Chrome 或 Edge 打开。')
    w.onmessage = ({ data }) => {
      if (data.error) fail(data.error)
      else if (data.result) {
        clean()
        resolve(data.result)
      } else progress(data.step)
    }
    signal.addEventListener('abort', stop, { once: true })
    w.postMessage({ n, windowSize })
  })
}
