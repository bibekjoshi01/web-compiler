import type { Library } from '../types'

declare const __PYODIDE_PATH__: string

/** Installed with the rest, but they need network sockets or a game window, which browsers do not give Python. */
const unusable = new Set(['asyncpg', 'mysqlclient', 'psycopg', 'psycopg-binary', 'psycopg-c', 'pymongo', 'pygame-ce'])

interface LockEntry { name: string; version: string; package_type: string; imports: string[] }

/** The external libraries a program can import. They are downloaded on first use. */
export async function listLibraries(): Promise<Library[]> {
  const reply = await fetch(`${import.meta.env.BASE_URL}${__PYODIDE_PATH__}pyodide-lock.json`)
  if (!reply.ok) throw new Error(`The library list could not be loaded (${reply.status})`)
  const { packages } = await reply.json() as { packages: Record<string, LockEntry> }
  return Object.values(packages)
    .filter((p) => p.package_type === 'package' && p.imports.length && !unusable.has(p.name))
    .map(({ name, version }) => ({ name, version }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
