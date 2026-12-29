// Sends Web Push notifications for newly published Athar posts.
// Runs in GitHub Actions on a schedule. All secrets come from the workflow env;
// nothing sensitive is stored in this file.
import webpush from 'web-push'

const { SUPABASE_URL, SUPABASE_ANON_KEY, PUSH_SECRET, VAPID_PUBLIC, VAPID_PRIVATE } = process.env
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_ANON_KEY, PUSH_SECRET, VAPID_PUBLIC, VAPID_PRIVATE })) {
  if (!v) { console.error(`Missing env: ${k}`); process.exit(1) }
}

webpush.setVapidDetails('mailto:atharfoundationn@gmail.com', VAPID_PUBLIC, VAPID_PRIVATE)

async function rpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${fn} -> ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

const pending = await rpc('push_pending_news', { p_secret: PUSH_SECRET })
if (!Array.isArray(pending) || pending.length === 0) {
  console.log('No pending news to send.')
  process.exit(0)
}

const done = []
for (const post of pending) {
  const payload = JSON.stringify({
    title: post.office_name ? `أثر — ${post.office_name}` : 'مؤسسة أثر',
    body: post.title,
    url: 'https://atharsdn.com/news.html',
    icon: post.cover_url || 'https://atharsdn.com/assets/img/icon-192.png',
    tag: `post-${post.post_id}`,
  })
  const targets = post.targets || []
  let ok = 0, fail = 0
  for (const t of targets) {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload)
      ok++
    } catch (e) {
      fail++
      if (e.statusCode === 404 || e.statusCode === 410) {
        try { await rpc('push_prune', { p_secret: PUSH_SECRET, p_endpoint: t.endpoint }) } catch {}
      }
    }
  }
  console.log(`post ${post.post_id}: ${ok} sent, ${fail} failed, ${targets.length} targets`)
  done.push(post.post_id)
}

if (done.length) await rpc('push_mark_notified', { p_secret: PUSH_SECRET, p_ids: done })
console.log(`Marked ${done.length} post(s) as notified.`)
