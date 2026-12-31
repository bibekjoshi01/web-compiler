/** The longest name a learner can give a file. Programs may still create longer ones, as on a PC. */
export const MAX_NAME = 32

/** Cuts a long name to fit. `ending` and the extension always stay. */
export function shortName(name: string, ending = '') {
  const extension = name.match(/(?<=.)\.[^.]{1,10}$/)?.[0] ?? ''
  const stem = name.slice(0, name.length - extension.length)
  const end = ending + extension
  return [...stem].slice(0, MAX_NAME - end.length).join('').trimEnd() + end
}
