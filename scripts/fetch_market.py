"""시세·컨센서스 수집. 종목별로 실패하면 직전 값을 유지하고 stale 표시를 남긴다."""
import json, math, sys, time
from datetime import datetime, timezone, timedelta
from pathlib import Path
import yfinance as yf

ROOT = Path(__file__).resolve().parent.parent
KST = timezone(timedelta(hours=9))
now = datetime.now(KST)


def num(x, d=4):
    try:
        x = float(x)
        return None if math.isnan(x) or math.isinf(x) else round(x, d)
    except (TypeError, ValueError):
        return None


def load(name, default):
    p = ROOT / "data" / name
    return json.loads(p.read_text()) if p.exists() else default


def retry(fn, n=3):
    for i in range(n):
        try:
            return fn()
        except Exception as e:
            err = e
            time.sleep(4 * (i + 1))
    raise err


def optional(label, fn, default):
    try:
        return fn()
    except Exception as e:
        print(f"  - {label}: {type(e).__name__} {e}")
        return default


def history(tk):
    h = retry(lambda: tk.history(period="1y", interval="1d", auto_adjust=False))
    h = h[h["Close"].notna()]
    if h.empty:
        raise ValueError("no price history")
    return [[d.strftime("%Y-%m-%d"), num(c, 2)] for d, c in h["Close"].items()]


def append_latest(hist, info):
    """일봉이 늦게 반영되는 경우 최신 체결가로 보완한다."""
    ts, last = info.get("regularMarketTime"), num(info.get("regularMarketPrice"), 2)
    if not (ts and last):
        return
    tz = timezone(timedelta(milliseconds=info.get("gmtOffSetMilliseconds") or 0))
    day = datetime.fromtimestamp(ts, tz).strftime("%Y-%m-%d")
    if day > hist[-1][0]:
        hist.append([day, last])
    elif day == hist[-1][0]:
        hist[-1][1] = last


def index(meta):
    tk = yf.Ticker(meta["t"])
    hist = history(tk)
    append_latest(hist, optional("index info", lambda: tk.info, {}))
    return {"price": hist[-1][1], "priceDate": hist[-1][0], "hist": hist}


def stock(meta):
    tk = yf.Ticker(meta["t"])
    hist = history(tk)
    info = retry(lambda: tk.info)
    append_latest(hist, info)
    out = {
        "price": hist[-1][1], "priceDate": hist[-1][0], "hist": hist,
        "currency": info.get("currency"),
        "target": {k: num(info.get(f"target{s}Price"), 2) for k, s in
                   (("mean", "Mean"), ("median", "Median"), ("high", "High"), ("low", "Low"))},
        "analysts": info.get("numberOfAnalystOpinions"),
        "rating": num(info.get("recommendationMean"), 2),
        "fpe": num(info.get("forwardPE"), 1),
        "cap": num(info.get("marketCap"), 0),
    }

    def eps():
        et, ee = tk.eps_trend, tk.earnings_estimate
        r = {}
        for p in ("0y", "+1y"):
            if p in et.index:
                r[p] = {k: num(et.loc[p].get(k)) for k in ("current", "7daysAgo", "30daysAgo", "60daysAgo", "90daysAgo")}
            if p in ee.index:
                r.setdefault(p, {}).update(growth=num(ee.loc[p].get("growth")), n=num(ee.loc[p].get("numberOfAnalysts"), 0),
                                           yearAgo=num(ee.loc[p].get("yearAgoEps")))
        return r

    def recs():
        return [{k: (v if isinstance(v, str) else int(v)) for k, v in row.items() if k != "index"}
                for row in tk.recommendations.to_dict("records")]

    out["eps"] = optional("eps", eps, {})
    out["recs"] = optional("recs", recs, [])
    return out


def main():
    uni = load("universe.json", None)
    prev = load("market.json", {})
    fd = load("funds.json", {"themes": [], "single": [], "leverage": []})
    uni["funds"] = [{"t": f["code"] + ".KS"} for k in ("themes", "single", "leverage") for f in fd[k]] + [{"t": "GC=F"}]
    trend = load("target_history.json", {})
    res = {"updatedAt": now.isoformat(timespec="seconds"), "stocks": {}, "indices": {}, "funds": {}}
    ok = 0
    for group, fn in (("stocks", stock), ("indices", index), ("funds", index)):
        for m in uni[group]:
            t = m["t"]
            try:
                d = fn(m)
                d["fetchedAt"] = res["updatedAt"]
                res[group][t] = d
                ok += 1
                tg = d.get("target", {})
                print(f"{t:10} {d['priceDate']} {d['price']} target={tg.get('mean')} n={d.get('analysts')} "
                      f"eps={d.get('eps', {}).get('+1y')}")
                if tg.get("mean"):
                    trend.setdefault(t, {})[now.strftime("%Y-%m-%d")] = [tg["mean"], d["price"]]
            except Exception as e:
                print(f"{t:10} FAILED {type(e).__name__} {e}")
                if t in prev.get(group, {}):
                    res[group][t] = {**prev[group][t], "stale": True}
            time.sleep(1)
    total = sum(len(uni[g]) for g in ("stocks", "indices", "funds"))
    res["ok"], res["total"] = ok, total
    if ok < total / 2:
        sys.exit(f"수집 성공 {ok}/{total}: 절반 미만이라 기존 데이터를 유지합니다")
    (ROOT / "data/market.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")))
    (ROOT / "data/target_history.json").write_text(json.dumps(trend, separators=(",", ":")))


main()
