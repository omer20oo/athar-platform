// push-broadcast — يرسل Web Push لإشعارات الفريق الداخلية.
// يُستدعى من محفّز قاعدة البيانات (pg_net) عند إنشاء صف في جدول notifications.
// المصادقة عبر ترويسة x-push-secret (سر مشترك محفوظ في private.push_config، ليس في المستودع).
// مفاتيح VAPID تُقرأ من القاعدة عبر دالة push_config_json() بصلاحية service_role.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: cfg, error: cfgErr } = await admin.rpc("push_config_json");
    if (cfgErr || !cfg) return json({ error: "config unavailable" }, 500);

    if (req.headers.get("x-push-secret") !== cfg.shared_secret) {
      return json({ error: "forbidden" }, 403);
    }

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const userId = body.user_id as string | undefined;
    if (!userId) return json({ error: "missing user_id" }, 400);

    webpush.setVapidDetails(cfg.vapid_subject, cfg.vapid_public, cfg.vapid_private);

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", userId)
      .eq("messages", true);

    const payload = JSON.stringify({
      title: body.title ?? "مؤسسة أثر",
      body: body.bodyText ?? "",
      url: body.url ?? "/app/",
      tag: body.tag,
      lang: body.lang ?? "ar",
    });

    let sent = 0, removed = 0, failed = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
        );
        sent++;
      } catch (e) {
        const code = (e && ((e as { statusCode?: number }).statusCode)) || 0;
        if (code === 404 || code === 410) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        } else {
          failed++;
        }
      }
    }
    return json({ total: subs?.length ?? 0, sent, removed, failed });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
