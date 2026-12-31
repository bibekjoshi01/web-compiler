export function download(name: string, content: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function pickFiles(accept: string, onFiles: (files: File[]) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.multiple = !accept
  input.onchange = () => onFiles([...(input.files ?? [])])
  input.click()
}

export const pickFile = (accept: string, onFile: (name: string, text: string) => void) =>
  pickFiles(accept, async ([file]) => { if (file) onFile(file.name, await file.text()) })
