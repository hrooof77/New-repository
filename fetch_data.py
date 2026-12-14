"""يجلب الأسعار من Yahoo عبر yfinance ويكتب ملفات JSON التي تقرأها الصفحة."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

OUT = os.path.join(os.environ.get("OUT_DIR", "out"), "data")
ALT = [".AE", ".AD", ".AB", ".DU"]   # لواحق Yahoo البديلة لأسهم الإمارات


def clean(df):
    if df is None or df.empty:
        return None
    df = df.dropna(subset=["Open", "High", "Low", "Close"])
    if len(df) < 6:
        return None
    idx = df.index
    ts = [int(t.timestamp()) for t in idx]
    off = idx[-1].utcoffset()
    off = int(off.total_seconds()) if off is not None else 0
    r = lambda col: [round(float(x), 4) for x in df[col]]
    o = {"ts": ts, "o": r("Open"), "h": r("High"), "l": r("Low"), "c": r("Close"),
         "v": [int(x) if x == x else 0 for x in df["Volume"]]}
    day = (ts[-1] + off) // 86400
    prev = o["c"][0]
    for i in range(len(ts) - 1, -1, -1):
        if (ts[i] + off) // 86400 < day:
            prev = o["c"][i]
            break
    o["prevClose"] = prev
    return o


def hist(sym, period, interval):
    import yfinance as yf
    try:
        return clean(yf.Ticker(sym).history(period=period, interval=interval, auto_adjust=False))
    except Exception as e:
        print("ERR", sym, e)
        return None


def work(s):
    cands = [s["y"]] + ([s["t"] + x for x in ALT if s["t"] + x != s["y"]] if s["m"] == "uae" else [])
    for sym in cands:
        d = hist(sym, "6mo", "1d")
        if d:
            i = hist(sym, "5d", "5m")
            return s, sym, d, i
    return s, None, None, None


def main():
    stocks = json.load(open("stocks.json", encoding="utf-8"))
    os.makedirs(os.path.join(OUT, "intraday"), exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(work, stocks))
    items, failed = [], []
    for s, sym, d, i in res:
        if not d:
            failed.append(s["t"]); continue
        if s["m"] == "uae":
            print("RESOLVED", s["t"], "->", sym)
        items.append({"n": s["n"], "t": s["t"], "m": s["m"], "c": s["c"], "x": s["x"],
                      "d": s["d"] + " · Yahoo", "p": d["c"], "v": d["v"], "o": d["o"],
                      "h": d["h"], "l": d["l"], "ts": d["ts"],
                      "lt": i["ts"][-1] if i else None})
        if i:
            json.dump({"ticker": s["t"], "source": "Yahoo", "prevClose": i["prevClose"],
                       "bars": {k: i[k] for k in ("ts", "o", "h", "l", "c", "v")}},
                      open(os.path.join(OUT, "intraday", s["t"] + ".json"), "w"), separators=(",", ":"))
    print("OK", len(items), "FAILED", failed)
    if len(items) < 5:          # لا تستبدل الموقع ببيانات فارغة
        sys.exit("too few stocks fetched")
    json.dump({"stocks": items, "failed": failed, "updated": datetime.now(timezone.utc).isoformat()},
              open(os.path.join(OUT, "daily.json"), "w"), separators=(",", ":"))

    try:
        import extras
        extras.run(OUT)
    except Exception as e:
        print("EXTRAS ERR", e)


if __name__ == "__main__":
    main()
