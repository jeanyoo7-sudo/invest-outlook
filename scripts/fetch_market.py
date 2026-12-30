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


def stock(meta):
    tk = yf.Ticker(meta["t"])
    hist = history(tk)
    info = retry(lambda: tk.info)
    # 일봉이 늦게 반영되는 경우 최신 체결가로 보완
    ts, last = info.get("regularMarketTime"), num(info.get("regularMarketPrice"), 2)
    if ts and last:
        tz = timezone(timedelta(milliseconds=info.get("gmtOffSetMilliseconds") or 0))
        day = datetime.fromtimestamp(ts, tz).strftime("%Y-%m-%d")
        if day > hist[-1][0]:
            hist.append([day, last])
        elif day == hist[-1][0]:
            hist[-1][1] = last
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

    def actions():
        cut = (now - timedelta(days=45)).replace(tzinfo=None)
        r = []
        print(f"  actions raw: {len(tk.upgrades_downgrades)} rows, {tk.upgrades_downgrades.index.max()}, {list(tk.upgrades_downgrades.columns)}")
        for d, row in tk.upgrades_downgrades.iterrows():
            if d.replace(tzinfo=None) < cut:
                continue
            r.append({"d": d.strftime("%Y-%m-%d"), "firm": row.get("Firm"), "grade": row.get("ToGrade"),
                      "from": row.get("FromGrade"), "act": row.get("Action"),
                      "pt": num(row.get("currentPriceTarget"), 2) or None, "prev": num(row.get("priorPriceTarget"), 2) or None})
        return sorted(r, key=lambda a: a["d"], reverse=True)[:12]

    out["eps"] = optional("eps", eps, {})
    out["recs"] = optional("recs", recs, [])
    out["actions"] = optional("actions", actions, [])
    return out


def main():
    uni = load("universe.json", None)
    prev = load("market.json", {"stocks": {}, "indices": {}})
    trend = load("target_history.json", {})
    res = {"updatedAt": now.isoformat(timespec="seconds"), "stocks": {}, "indices": {}}
    ok = 0
    for group, fn in (("stocks", stock), ("indices", None)):
        for m in uni[group]:
            t = m["t"]
            try:
                d = fn(m) if fn else (lambda h: {"price": h[-1][1], "priceDate": h[-1][0], "hist": h})(history(yf.Ticker(t)))
                d["fetchedAt"] = res["updatedAt"]
                res[group][t] = d
                ok += 1
                tg = d.get("target", {})
                print(f"{t:10} {d['priceDate']} {d['price']} target={tg.get('mean')} n={d.get('analysts')} "
                      f"eps={d.get('eps', {}).get('+1y')} act={len(d.get('actions', []))}")
                if tg.get("mean"):
                    trend.setdefault(t, {})[now.strftime("%Y-%m-%d")] = [tg["mean"], d["price"]]
            except Exception as e:
                print(f"{t:10} FAILED {type(e).__name__} {e}")
                if t in prev[group]:
                    res[group][t] = {**prev[group][t], "stale": True}
            time.sleep(1)
    total = len(uni["stocks"]) + len(uni["indices"])
    res["ok"], res["total"] = ok, total
    if ok < total / 2:
        sys.exit(f"수집 성공 {ok}/{total}: 절반 미만이라 기존 데이터를 유지합니다")
    (ROOT / "data/market.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")))
    (ROOT / "data/target_history.json").write_text(json.dumps(trend, separators=(",", ":")))


main()
