import type { Runner } from './runner'

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => reject(new DOMException('Stopped', 'AbortError'))
    if (signal.aborted) return stop()
    signal.addEventListener('abort', stop, { once: true })
    setTimeout(resolve, ms)
  })

/** Scripted output only. It never executes or reads the user's code. */
export const demoRunner: Runner = {
  available: true,
  restart: async () => {},
  async run({ mode, onOutput, requestInput, signal }) {
    const print = (text: string) => onOutput({ output_type: 'stream', name: 'stdout', text })
    try {
      await wait(500, signal)
      if (mode === 'cell') {
        print('Demo output\n')
        return { status: 'ok' }
      }
      const name = await requestInput('What is your name? ')
      print(`Hello, ${name}!\n`)
      for (let i = 3; i > 0; i--) {
        await wait(600, signal)
        print(`Counting down: ${i}\n`)
      }
      onOutput({
        output_type: 'error',
        ename: 'ZeroDivisionError',
        evalue: 'division by zero',
        traceback: [
          'Traceback (most recent call last):',
          '  File "main.py", line 8, in <module>',
          '    print(10 / 0)',
          '          ~~~^~~',
          'ZeroDivisionError: division by zero',
        ],
      })
      return { status: 'error' }
    } catch (error) {
      if (signal.aborted) return { status: 'stopped' }
      throw error
    }
  },
}
