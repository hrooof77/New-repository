// Cloudflare Worker: وسيط يجلب شموع 5 دقائق من Yahoo ويرجعها للصفحة (مع CORS)
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=3",
};
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...CORS } });

function parse(j, ticker) {
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.timestamp) return null;
  const q = r.indicators.quote[0];
  const b = { ts: [], o: [], h: [], l: [], c: [], v: [] };
  r.timestamp.forEach((t, i) => {
    if ([q.open[i], q.high[i], q.low[i], q.close[i]].some((x) => x == null)) return;
    b.ts.push(t); b.o.push(q.open[i]); b.h.push(q.high[i]); b.l.push(q.low[i]);
    b.c.push(q.close[i]); b.v.push(q.volume[i] || 0);
  });
  const n = b.ts.length;
  if (n < 6) return null;
  const off = r.meta.gmtoffset || 0, day = Math.floor((b.ts[n - 1] + off) / 86400);
  let prev = b.c[0];
  for (let i = n - 1; i >= 0; i--) {
    if (Math.floor((b.ts[i] + off) / 86400) < day) { prev = b.c[i]; break; }
  }
  return { ticker, source: "Yahoo (مباشر)", prevClose: prev, bars: b };
}

export default {
  async fetch(req) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const u = new URL(req.url);
    // /status?t=A,B,C : آخر وقت شمعة لكل رمز (لتحديد: السوق يتحرك الآن أم لا). بدون تحليل JSON لتوفير المعالج
    if (u.pathname === "/status") {
      const syms = (u.searchParams.get("t") || "").toUpperCase().split(",")
        .filter((s) => /^[A-Z0-9.\-^=]{1,16}$/.test(s)).slice(0, 40);
      const out = {};
      await Promise.all(syms.map(async (s) => {
        try {
          const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(s) +
            "?interval=5m&range=1d&includePrePost=true",
            { headers: { "User-Agent": "Mozilla/5.0" }, cf: { cacheTtl: 25, cacheEverything: true } });
          if (!r.ok) return;
          const m = (await r.text()).match(/"timestamp":\[([^\]]*)\]/);
          if (m) { const n = Number(m[1].slice(m[1].lastIndexOf(",") + 1)); if (n) out[s] = n; }
        } catch (e) {}
      }));
      return json(out);
    }
    const sym = (u.searchParams.get("t") || "").toUpperCase();
    if (u.pathname !== "/intraday" || !/^[A-Z0-9.\-^=]{1,16}$/.test(sym))
      return json({ error: "bad request" }, 400);
    const url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) +
      "?interval=5m&range=5d&includePrePost=true";
    try {
      // كاش 4 ثوانٍ على حافة Cloudflare: كل الزوار يشاركون نفس الطلب
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, cf: { cacheTtl: 4, cacheEverything: true } });
      if (!r.ok) return json({ error: "upstream " + r.status }, 502);
      const out = parse(await r.json(), sym);
      return out ? json(out) : json({ error: "no data" }, 404);
    } catch (e) {
      return json({ error: "fetch failed" }, 502);
    }
  },
};
