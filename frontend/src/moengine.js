import { createMoEngineClient } from '@moengine/sdk'

export const PASTE_SPACE_ID = import.meta.env.VITE_GUGU_PASTE_SPACE || ''
export const ENGINE_BASE_URL =
  import.meta.env.VITE_MOENGINE_BASE_URL || 'http://app.localhost:4532'

const NAMESPACE = 'kv'
const COLLECTION = 'papers'

export async function openPaperKv() {
  const client = createMoEngineClient({
    baseUrl: ENGINE_BASE_URL,
    appId: 'gugu',
  })
  return client.openKv({
    spaceId: PASTE_SPACE_ID,
    namespace: NAMESPACE,
    collection: COLLECTION,
  })
}

/** 与旧后端 token_urlsafe(9) 等价的随机纸条 id */
export function newPaperId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}
