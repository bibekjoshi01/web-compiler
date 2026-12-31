/** The longest name a learner can give a file. Programs may still create longer ones, as on a PC. */
export const MAX_NAME = 32

export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1)
/** The folder a path is in. Empty for the top level. */
export const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))
export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)
export const isInside = (path: string, folder: string) => path.startsWith(`${folder}/`)

/** Cuts a long name to fit. `ending` and the extension always stay. */
export function shortName(name: string, ending = '') {
  const extension = name.match(/(?<=.)\.[^.]{1,10}$/)?.[0] ?? ''
  const stem = name.slice(0, name.length - extension.length)
  const end = ending + extension
  return [...stem].slice(0, MAX_NAME - end.length).join('').trimEnd() + end
}

/** Turns what the learner typed into a path. `data/marks.csv` works, and a leading / means the top level. Empty if unusable. */
export function typedPath(typed: string, folder = '') {
  const names = typed.split('/')
    .map((name) => name.replace(/[\\:*?"<>|]/g, '').trim())
    .filter((name) => name && !/^\.+$/.test(name))
    .map((name) => shortName(name))
  if (!names.length || typed.trim().endsWith('/')) return ''
  return joinPath(typed.trim().startsWith('/') ? '' : folder, names.join('/'))
}
