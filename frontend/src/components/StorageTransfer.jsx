import { useRef } from 'react'
import { assignNoteColumns } from '../lib/layout'
import { renderThermal } from '../lib/thermal'

const FORMAT = 'gugu-printer-localstorage'
const PAPERS_KEY = 'GuGuPrinter:papers:v1'

function readPapers(value) {
  if (value === null || value === undefined) return null
  const papers = JSON.parse(value)
  if (!papers || typeof papers !== 'object' || !Array.isArray(papers.notes)) {
    throw new Error('invalid papers')
  }
  return papers
}

function mergePapers(currentValue, importedValue) {
  const current = readPapers(currentValue) || { notes: [] }
  const imported = readPapers(importedValue)
  if (!imported) return currentValue

  const currentNotes = current.notes.filter((note) => typeof note?.text === 'string' && note.text.trim())
  const usedIds = new Set(currentNotes.map((note) => String(note.id)))
  const importStamp = Date.now()
  const importedNotes = imported.notes
    .filter((note) => typeof note?.text === 'string' && note.text.trim())
    .map((note, index) => {
      let id = note.id ?? `import-${importStamp}-${index}`
      if (usedIds.has(String(id))) id = `import-${importStamp}-${index}-${id}`
      usedIds.add(String(id))
      return { ...note, id }
    })

  const columns = Number.isInteger(current.layoutColumns) && current.layoutColumns > 0
    ? current.layoutColumns
    : (Number.isInteger(imported.layoutColumns) && imported.layoutColumns > 0
        ? imported.layoutColumns
        : 1)
  const notesWithLengths = [...currentNotes, ...importedNotes].map((note) => ({
    ...note,
    len: renderThermal(note.text).contentLen,
  }))
  const notes = assignNoteColumns(notesWithLengths, columns)
    .map(({ id, text, column }) => ({ id, text, column }))

  return JSON.stringify({ layoutColumns: columns, notes })
}

export default function StorageTransfer() {
  const fileInput = useRef(null)

  const exportStorage = () => {
    const data = {}
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key !== null) data[key] = localStorage.getItem(key)
    }

    const blob = new Blob([
      JSON.stringify({ format: FORMAT, version: 1, data }, null, 2),
    ], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `gugu-printer-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const importStorage = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const payload = JSON.parse(await file.text())
      if (
        payload?.format !== FORMAT
        || payload?.version !== 1
        || !payload.data
        || Array.isArray(payload.data)
        || typeof payload.data !== 'object'
        || Object.values(payload.data).some((value) => typeof value !== 'string')
      ) {
        throw new Error('invalid export')
      }

      const importedPapers = payload.data[PAPERS_KEY]
      const mergedPapers = mergePapers(localStorage.getItem(PAPERS_KEY), importedPapers)
      Object.entries(payload.data).forEach(([key, value]) => {
        if (key !== PAPERS_KEY) localStorage.setItem(key, value)
      })
      if (mergedPapers !== null) localStorage.setItem(PAPERS_KEY, mergedPapers)
      window.location.reload()
    } catch {
      window.alert('无法导入：请选择由咕咕机导出的 JSON 文件。')
    }
  }

  return (
    <div className="storage-transfer" aria-label="数据导入导出">
      <button type="button" onClick={() => fileInput.current?.click()}>Import</button>
      <button type="button" onClick={exportStorage}>Export</button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        onChange={importStorage}
        tabIndex={-1}
      />
    </div>
  )
}
