/** Runs in the page: one script or cell, optionally pressing Stop after `stopAfter` ms. */
export const runInPage = async ({ kind = 'script', code, stopAfter, answers = [], mode }) => {
  const engine = await import('/src/engine/index.ts')
  const { mergeStream } = await import('/src/lib/transcript.ts')
  const runner = kind === 'script' ? engine.scriptRunner : engine.notebookRunner
  runner.warm()
  while (runner.getState() === 'loading') await new Promise((r) => setTimeout(r, 20))
  const out = { stdout: '', stderr: '', data: [], outputs: 0 }
  const controller = new AbortController()
  let stoppedAt = 0
  if (stopAfter !== undefined) setTimeout(() => { stoppedAt = performance.now(); controller.abort() }, stopAfter)
  // The longest time the page was frozen.
  let last = performance.now(), frozen = 0
  const beat = setInterval(() => { const now = performance.now(); frozen = Math.max(frozen, now - last); last = now }, 20)
  const began = performance.now()
  const result = await runner.run({
    code, mode: mode ?? (kind === 'script' ? 'script' : 'cell'), name: 'main.py', count: 1, signal: controller.signal,
    onClear: () => { out.stdout = '' }, onProgress() {},
    onOutput: (o) => {
      out.outputs++
      if (o.output_type === 'stream') out[o.name] = mergeStream(out[o.name], o.text)
      else if (o.output_type === 'error') out.stderr += o.traceback.join('\n')
      else out.data.push(o.data)
    },
    requestInput: () => (answers.length ? Promise.resolve(answers.shift()) : new Promise((_, no) => controller.signal.addEventListener('abort', () => no(new Error('stopped'))))),
  })
  clearInterval(beat)
  return { ...result, ...out, ms: performance.now() - began, stopMs: stoppedAt ? performance.now() - stoppedAt : 0, frozen }
}
