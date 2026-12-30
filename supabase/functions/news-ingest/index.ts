// أخبار السودان — تجميع آلي من خلاصات RSS للمصادر السودانية، يُشغَّل عبر pg_cron كل 6 ساعات.
// لا يحتوي أي أسرار: يقرأ السرّ المشترك من القاعدة وقت التشغيل، ويكتب بصلاحية service_role.
import { createClient } from "jsr:@supabase/supabase-js@2";

const FEEDS = [
  { name: "سودان تربيون", url: "https://sudantribune.net/feed/", sudanOnly: true },
  { name: "راديو دبنقا", url: "https://www.dabangasudan.org/ar/feed", sudanOnly: true },
  { name: "دارفور24", url: "https://www.darfur24.com/feed/", sudanOnly: true },
];

// تجاهل البرامج الإذاعية والنشرات الدورية (ليست أخباراً)
const BAD_TITLE = /جولة السودان|قضايا الشباب|حديث اليوم|برنامج|بودكاست|حلقة|بانوراما|منوعات|بث مباشر|برومو|الراصد|نشرة ال|أغنية|مقابلة خاصة/;

const CATS: [string, RegExp][] = [
  ["حرب", /حرب|قتال|اشتباك|معارك|قصف|هجوم|مسيّر|مسير|طائرات|الجيش|الدعم السريع|جبهة|مدفع/],
  ["إنساني", /نزوح|لاجئ|مجاعة|إغاثة|مساعدات|مدنيين|ضحايا|إنساني|مستشفى|كارثة|فيضان|جوع/],
  ["اقتصاد", /اقتصاد|الجنيه|تضخم|أسعار|وقود|بنك|سوق|دولار|مالية|ميزانية/],
  ["سياسة", /مجلس الأمن|مفاوضات|اتفاق|حكومة|وزير|سياسي|البرهان|حميدتي|تحالف|جامعة الدول|الأمم المتحدة|سفير|مبعوث/],
  ["أمن", /أمن|شرطة|اعتقال|انفجار|اغتيال|استخبارات|مخابرات/],
  ["صحة", /صحة|وباء|كوليرا|مرض|لقاح|تطعيم|حمى/],
];

function cdata(s?: string): string {
  if (!s) return "";
  const m = s.match(/<!\[CDATA\[([\s\S]*?)\]\]>/);
  return (m ? m[1] : s).trim();
}
function stripHtml(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<figure[\s\S]*?<\/figure>/gi, "")
    .replace(/<img[\s\S]*?>/gi, "")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#039;|&#39;|&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;|&laquo;|&raquo;/g, '"')
    .replace(/&#8230;|&hellip;/g, "…").replace(/&#\d+;/g, "")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function cleanBody(b: string): string {
  return b
    .replace(/Share article[\s\S]*$/i, "")
    .replace(/The post[\s\S]*$/i, "")
    .replace(/تابعونا على[\s\S]*$/i, "")
    .replace(/اشترك في قناة[\s\S]*$/i, "")
    .trim();
}
function pickImage(content: string): string {
  const ss = content.match(/srcset="([^"]+)"/i);
  if (ss) {
    const parts = ss[1].split(",").map((p) => p.trim().split(/\s+/));
    let best = ""; let bw = 0;
    for (const pr of parts) { const u = pr[0]; const n = parseInt(pr[1] || "0"); if (u && n >= bw) { bw = n; best = u; } }
    if (best) return best;
  }
  const img = content.match(/<img[^>]+src="([^"]+)"/i);
  return img ? img[1] : "";
}
function catOf(text: string): string {
  for (const c of CATS) if (c[1].test(text)) return c[0];
  return "عام";
}

Deno.serve(async (req: Request) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await admin.rpc("push_config_json");
  const secret = cfg?.shared_secret;
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("forbidden", { status: 403 });
  }
  let inserted = 0, scanned = 0, skipped = 0; const errors: string[] = [];
  for (const feed of FEEDS) {
    try {
      const res = await fetch(feed.url, { headers: { "User-Agent": "Mozilla/5.0 AtharNewsBot" } });
      const xml = await res.text();
      const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
      for (const it of items.slice(0, 15)) {
        scanned++;
        const title = stripHtml(cdata((it.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]));
        let link = cdata((it.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]);
        const lm = link.match(/https?:\/\/[^<\s"]+/); link = lm ? lm[0] : link;
        const pub = (it.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1];
        const contentRaw = cdata((it.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i) || [])[1]) ||
                           cdata((it.match(/<description>([\s\S]*?)<\/description>/i) || [])[1]);
        if (!title || !link) { skipped++; continue; }
        if (BAD_TITLE.test(title)) { skipped++; continue; }
        const body = cleanBody(stripHtml(contentRaw));
        if (body.length < 260) { skipped++; continue; }
        const image = pickImage(contentRaw);
        const hay = title + " " + body;
        if (!feed.sudanOnly && !/سودان|Sudan/i.test(hay)) { skipped++; continue; }
        let published_at: string;
        try { published_at = pub ? new Date(pub).toISOString() : new Date().toISOString(); } catch { published_at = new Date().toISOString(); }
        const { error } = await admin.from("sudan_news").insert({
          headline: title.slice(0, 500),
          summary: body.slice(0, 220) + (body.length > 220 ? "…" : ""),
          body: body.slice(0, 6000),
          source_name: feed.name,
          source_url: link,
          image_url: image || null,
          category: catOf(hay),
          location: "السودان",
          published_at,
          is_ai: true,
        });
        if (!error) inserted++;
        else if (!/duplicate|unique/i.test(error.message)) errors.push(feed.name + ": " + error.message);
      }
    } catch (e) { errors.push(feed.name + ": " + String(e)); }
  }
  return new Response(JSON.stringify({ inserted, scanned, skipped, errors }), { headers: { "Content-Type": "application/json" } });
});
