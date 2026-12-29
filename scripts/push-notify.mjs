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

async function sendAll(targets, payload) {
  let ok = 0, fail = 0
  for (const t of (targets || [])) {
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
  return { ok, fail }
}

// ----- news notifications -----
const pending = await rpc('push_pending_news', { p_secret: PUSH_SECRET })
if (Array.isArray(pending) && pending.length) {
  const done = []
  for (const post of pending) {
    const payload = JSON.stringify({
      title: post.office_name ? `أثر — ${post.office_name}` : 'مؤسسة أثر',
      body: post.title,
      url: 'https://atharsdn.com/news.html',
      icon: post.cover_url || 'https://atharsdn.com/assets/img/icon-192.png',
      tag: `post-${post.post_id}`,
    })
    const r = await sendAll(post.targets, payload)
    console.log(`news ${post.post_id}: ${r.ok} sent, ${r.fail} failed, ${(post.targets || []).length} targets`)
    done.push(post.post_id)
  }
  if (done.length) await rpc('push_mark_notified', { p_secret: PUSH_SECRET, p_ids: done })
  console.log(`Marked ${done.length} news post(s) as notified.`)
} else {
  console.log('No pending news.')
}

// ----- team activity notifications (messages / join requests / contact messages) -----
const team = await rpc('push_pending_team', { p_secret: PUSH_SECRET })
if (Array.isArray(team) && team.length) {
  for (const item of team) {
    const payload = JSON.stringify({
      title: item.title || 'منصّة أثر',
      body: item.body || '',
      url: 'https://atharsdn.com/app/',
      icon: 'https://atharsdn.com/assets/img/icon-192.png',
      tag: 'team',
    })
    const r = await sendAll(item.targets, payload)
    console.log(`team "${item.body}": ${r.ok} sent, ${r.fail} failed, ${(item.targets || []).length} targets`)
  }
} else {
  console.log('No pending team notifications.')
}
