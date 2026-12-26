export function downloadText(filename: string, text: string, mime: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
