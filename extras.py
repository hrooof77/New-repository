"""اختبار دقة الاحتمالات + أخبار كل سهم. يُستدعى من fetch_data.py"""
import json, math, os, shutil, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

H = (1, 5, 21)
clamp = lambda x: max(-1, min(1, x))
mean = lambda a: sum(a) / len(a)

def ema(a, n):
    k, o = 2 / (n + 1), [a[0]]
    for x in a[1:]:
        o.append(x * k + o[-1] * (1 - k))
    return o

def prob(p, v, hz):
    """نسخة مطابقة لدالة analyze في index.html"""
    n, last = len(p), p[-1]
    d = [p[i] - p[i - 1] for i in range(n - 14, n)]
    g, l = sum(x for x in d if x > 0), -sum(x for x in d if x <= 0)
    R = 100 if l == 0 else 100 - 100 / (1 + g / l)
    m = [a - b for a, b in zip(ema(p, 12), ema(p, 26))]
    hist = m[-1] - ema(m, 9)[-1]
    s20, s50 = mean(p[-20:]), mean(p[-50:])
    base = mean(v[-20:])
    vr = mean(v[-5:]) / base if base else 1
    diff = last - p[-6]
    rs = -(R - 70) / 20 if R > 70 else (30 - R) / 20 if R < 30 else (R - 50) / 60
    I = [rs, clamp(hist / last * 220), clamp((s20 / s50 - 1) * 30), clamp((last / s50 - 1) * 8),
         clamp((last / p[-11] - 1) * 10), clamp((vr - 1) * ((diff > 0) - (diff < 0)) * 2)]
    z = sum(a * w for a, w in zip(I, (.9, 1, 1, .6, .8, .5))) * {1: .55, 5: .85, 21: 1.1}[hz]
    return math.floor(max(15, min(85, 100 / (1 + math.exp(-z * 1.1)))) + .5)

def backtest(p, v):
    """لكل أفق: [عدد الإشارات، الصحيحة، مرات الصعود] بدون تداخل بين الفترات"""
    out = {}
    for hz in H:
        n = hit = rose = 0
        for e in range(125, len(p) - hz + 1, hz):
            u = prob(p[e - 125:e], v[e - 125:e], hz)
            if u == 50:
                continue
            up = p[e + hz - 1] > p[e - 1]
            n += 1; rose += up; hit += (u > 50) == up
        out[hz] = [n, hit, rose]
    return out

def history(s):
    import yfinance as yf
    try:
        df = yf.Ticker(s["y"]).history(period="3y", auto_adjust=False).dropna(subset=["Close"])
        return s["t"], backtest([float(x) for x in df["Close"]], [float(x) for x in df["Volume"].fillna(0)])
    except Exception as e:
        print("BT ERR", s["t"], e)
        return s["t"], None

def news(s):
    q = urllib.parse.quote(f'"{s["n"]}" سهم when:14d')
    url = f"https://news.google.com/rss/search?q={q}&hl=ar&gl=AE&ceid=AE:ar"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        root = ET.fromstring(urllib.request.urlopen(req, timeout=15).read())
        rows = [{"t": i.findtext("title"), "u": i.findtext("link"), "d": i.findtext("pubDate")}
                for i in root.iter("item")]
        return s["t"], rows[:5]
    except Exception as e:
        print("NEWS ERR", s["t"], e)
        return s["t"], []

def run(data_dir):
    stocks = json.load(open("stocks.json", encoding="utf-8"))
    shutil.copy("extra.js", os.path.dirname(data_dir))
    with ThreadPoolExecutor(6) as ex:
        for name, fn in (("backtest", history), ("news", news)):
            res = {k: v for k, v in ex.map(fn, stocks) if v}
            with open(os.path.join(data_dir, name + ".json"), "w", encoding="utf-8") as f:
                json.dump(res, f, ensure_ascii=False)
            print(name, len(res))
