import { post } from './channel'
import { runtime } from './runtime'

const packageOf = new Map<string, string>() // Import name to package name.

export async function loadImports(code: string) {
  const wanted = new Set<string>()
  for (const name of JSON.parse(runtime.harness.imports(code)) as string[]) {
    const found = packageOf.get(name) ?? packageOf.get(name.split('.')[0])
    if (found && !(found in runtime.py.loadedPackages)) wanted.add(found)
  }
  if (!wanted.size) return
  post({ type: 'progress', text: `Loading ${[...wanted].join(', ')}…` })
  try {
    const errors: string[] = []
    await runtime.py.loadPackage([...wanted], { messageCallback: () => {}, errorCallback: (m: string) => errors.push(m) })
    if (errors.length) throw new Error(errors[0])
    if (wanted.has('requests')) runtime.harness.prepare_requests()
  } finally {
    post({ type: 'progress', text: '' })
  }
}

const tried = new Set<string>()

/** Installs what the learner added with pip in another Python. Each is tried once, so being offline does not slow every run. */
export async function restorePackages(names: string[]) {
  const missing = names.filter((name) => !tried.has(name))
  if (!missing.length) return
  missing.forEach((name) => tried.add(name))
  await install(missing).catch((error) => console.warn('Could not reinstall packages', error))
}

export async function install(names: string[]) {
  post({ type: 'progress', text: `Installing ${names.join(', ')}…` })
  try {
    await runtime.py.loadPackage('micropip', { messageCallback: () => {} })
    await runtime.py.pyimport('micropip').install(names)
    names.forEach((name) => tried.add(name))
  } finally {
    post({ type: 'progress', text: '' })
  }
}

export function indexPackages() {
  for (const entry of Object.values(runtime.py.lockfile.packages)) for (const name of entry.imports) packageOf.set(name, entry.name)
}
