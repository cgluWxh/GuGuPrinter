// 纸条存在 MoEngine 的 app 作用域 KV 里：任何人可以上传（moe.yaml 的 kv.app_write: anyone），
// 知道随机 id 的人可以读取，所以 id 就是分享链接。客户端由平台在 /_moe/client.mjs 提供。
const CLIENT_URL = '/_moe/client.mjs' // 运行时加载，不打包
let clientPromise

function moeClient() {
  clientPromise ??= import(/* @vite-ignore */ CLIENT_URL).then((Moe) => Moe.createClient())
  return clientPromise
}

export async function openPaperKv() {
  const client = await moeClient()
  return client.kv('app')
}

/** 与旧后端 token_urlsafe(9) 等价的随机纸条 id */
export function newPaperId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}
