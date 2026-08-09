import { useRef } from 'react'

const FORMAT = 'gugu-printer-localstorage'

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

      localStorage.clear()
      Object.entries(payload.data).forEach(([key, value]) => localStorage.setItem(key, value))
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
