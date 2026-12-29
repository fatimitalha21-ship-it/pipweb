// Only handle byte ranges for PIP's three original films. Leave every other request alone.
const films = { '1742':21314863, '1897':31781380, 'feature':39485664 }
const partSize = 10900000
const root = new URL('films/', self.registration.scope)
const ram = new Map()
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()))
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

function loadPart(id, number) {
  const key = id + '.' + String(number).padStart(2,'0')
  if (!ram.has(key)) {
    if (ram.size >= 3) ram.delete(ram.keys().next().value)
    ram.set(key, fetch(new URL('parts/' + key, root)).then(async response => {
      if (!response.ok) throw new Error('Unable to read video')
      const data = await response.arrayBuffer()
      if (data.byteLength !== Math.min(partSize, films[id]-number*partSize)) throw new Error('Truncated video')
      return data
    }).catch(error => { ram.delete(key); throw error }))
  }
  return ram.get(key)
}
function rangedMovie(request, id) {
  const length = films[id]
  const range = request.headers.get('range')
  let first = 0, last = length - 1
  const badRange = () => new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}})
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim())
    if (!match || (!match[1] && !match[2])) return badRange()
    if (!match[1]) first = Math.max(length - Number(match[2]),0)
    else {
      first = Number(match[1])
      if (match[2]) last = Math.min(Number(match[2]),last)
    }
    if (first > last) return badRange()
  }
  const headers = {'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(last-first+1)}
  if (range) headers['Content-Range'] = 'bytes '+first+'-'+last+'/'+length
  let cursor=first
  const body = request.method === 'HEAD' ? null : new ReadableStream({
    async pull(controller) {
      const number = Math.floor(cursor/partSize)
      const part = await loadPart(id,number)
      const offset = cursor % partSize
      const take = Math.min(last-cursor+1,part.byteLength-offset)
      controller.enqueue(new Uint8Array(part.slice(offset,offset+take)))
      cursor += take
      if (cursor > last) controller.close()
    }
  })
  return new Response(body,{headers,status:range?206:200})
}
self.addEventListener('fetch', e => {
  const req = e.request
  if (!['GET','HEAD'].includes(req.method)) return
  const url = new URL(req.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  const name = url.pathname.slice(root.pathname.length)
  const m = /^(1742|1897|feature)\.mp4$/.exec(name)
  if (m) e.respondWith(rangedMovie(req,m[1]))
})
