const dw = () => Math.max(270, Math.min(560, ($("#v-fund").hidden ? $("#detail") : $("#fdetail")).clientWidth - 36));
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clamp = x => Math.max(0, Math.min(1, x));
const pct = (x, d = 0) => x == null ? "-" : `${x > 0 ? "+" : ""}${(x * 100).toFixed(d)}%`;
const n0 = x => Math.round(x).toLocaleString("ko-KR");
const money = (x, m) => x == null ? "-" : m === "KR" ? n0(x) + "원" : "$" + x.toLocaleString("en-US", { maximumFractionDigits: x < 1000 ? 2 : 0 });
const short = (x, m) => m !== "KR" ? "$" + n0(x) : x >= 1e4 ? (x / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "만" : n0(x);
const kst = iso => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

const FACTORS = [
  ["picks", "기관 추천 수", 25, "2027년 선호 종목으로 고른 기관 수입니다. 6곳 이상이면 만점입니다."],
  ["rev", "이익 추정치 변화", 25, "다음 회계연도 주당순이익 컨센서스의 90일 변화입니다. +10% 이상이면 만점, -10% 이하면 0점입니다."],
  ["up", "목표가 상승 여력", 20, "12개월 목표가 중앙값과 현재가의 차이입니다. +50%에서 만점으로 제한해, 뒤늦게 조정될 목표가가 점수를 부풀리지 않게 했습니다."],
  ["agree", "전망 일치도", 15, "최고 목표가와 최저 목표가의 차이를 중앙값으로 나눈 값입니다. 0에 가까울수록 높고 100% 이상이면 0점입니다."],
  ["mom", "주가 추세", 15, "200일 평균 대비 현재가입니다. +10% 이상이면 만점, -20% 이하면 0점입니다."],
];

const STAMP = {};
let MK, view = "stock";
function stamp() {
  if (!MK) return;
  const old = Date.now() - new Date(MK.updatedAt) > 20 * 36e5, rv = STAMP[view];
  $("#stamp").innerHTML = `<span>마지막 업데이트 <b>${kst(MK.updatedAt)}</b>${old ? " (갱신 지연)" : ""}</span><span>매일 <b>08:20</b>, <b>21:20</b> 무렵 업데이트 (한국시간)</span>${rv ? `<span>기관 전망 확인 ${kst(rv)}</span>` : ""}`;
}

let rows = [], market = "ALL", sel = null, O, H;

function build(uni, M) {
  return uni.stocks.filter(s => M.stocks[s.t] && O.stocks[s.t]).map(s => {
    const d = M.stocks[s.t], o = O.stocks[s.t], t = d.target || {}, e = d.eps?.["+1y"] || {};
    const closes = d.hist.map(h => h[1]), last200 = closes.slice(-200);
    const ma = last200.reduce((a, b) => a + b, 0) / last200.length;
    const r = {
      ...s, d, o, upside: t.median ? t.median / d.price - 1 : null,
      rev: e.current > 0 && e["90daysAgo"] > 0 ? e.current / e["90daysAgo"] - 1 : null,
      spread: t.median && t.high && t.low ? (t.high - t.low) / t.median : null,
      mom: d.price / ma - 1, year: d.price / closes[0] - 1, firms: [...new Set(o.picks.map(p => p.firm))],
    };
    r.part = {
      picks: clamp(r.firms.length / 6), rev: r.rev == null ? 0 : clamp((r.rev + .1) / .2),
      up: r.upside == null ? 0 : clamp(r.upside / .5), agree: r.spread == null ? 0 : clamp(1 - r.spread), mom: clamp((r.mom + .2) / .3),
    };
    r.score = FACTORS.reduce((a, [k, , w]) => a + r.part[k] * w, 0);
    return r;
  }).sort((a, b) => (b.firms.length > 1) - (a.firms.length > 1) || b.score - a.score);
}

const path = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
function spark(hist, w = 96, h = 28) {
  const c = hist.filter((_, i) => i % 5 === 0 || i === hist.length - 1).map(x => x[1]), lo = Math.min(...c), hi = Math.max(...c);
  const pts = c.map((v, i) => [4 + i / (c.length - 1) * (w - 8), h - 4 - (v - lo) / (hi - lo || 1) * (h - 8)]), e = pts.at(-1);
  return `<svg viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px" aria-hidden="true"><path d="${path(pts)}" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="3" fill="var(--s1)"/></svg>`;
}
function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p, out = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) out.push(v);
  return out;
}

function tiles(uni, M) {
  $("#tiles").innerHTML = uni.indices.filter(i => M.indices[i.t]).map(i => {
    const d = M.indices[i.t], p = d.hist.at(-2)?.[1], isRate = i.t === "^TNX";
    const chg = isRate ? `${d.price - p > 0 ? "+" : ""}${(d.price - p).toFixed(2)}%p` : pct(d.price / p - 1, 2);
    const val = isRate ? d.price.toFixed(2) + "%" : d.price.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    return `<div class="tile"><div class="l">${esc(i.name)}</div><div class="v">${val}</div><div class="d">직전 거래일 대비 ${chg}</div>${spark(d.hist, 200, 32).replace(/style="[^"]*"/, 'preserveAspectRatio="none"')}</div>`;
  }).join("");
}

function table() {
  const list = rows.filter(r => market === "ALL" || r.market === market);
  if (!list.some(r => r.t === sel)) sel = list[0]?.t;
  $("#rank").innerHTML = `<thead><tr><th class="a">종목</th><th>점수</th><th class="opt">현재가</th><th>목표가 중앙값</th><th class="opt">이익 추정치<br>90일 변화</th><th class="opt">추천 기관</th><th class="opt">최근 1년</th></tr></thead><tbody>` +
    list.map((r, i) => `${r.firms.length < 2 && (i === 0 || list[i - 1].firms.length > 1) ? '<tr class="grp"><td class="a" colspan="7">추천 기관이 한 곳뿐이라 순위에서 뺀 종목</td></tr>' : ""}<tr data-t="${r.t}" class="${r.t === sel ? "on" : ""}"><td class="a"><button aria-expanded="${r.t === sel}">${r.firms.length > 1 ? i + 1 + ". " : ""}${esc(r.name)}</button><small>${esc(r.sector)}</small></td>
    <td><div class="score"><span class="meter"><i style="width:${r.score}%"></i></span>${Math.round(r.score)}</div></td><td class="opt">${money(r.d.price, r.market)}${r.d.stale ? "<small>이전 값</small>" : ""}</td>
    <td>${money(r.d.target?.median, r.market)}<small>${pct(r.upside)}</small></td><td class="opt">${pct(r.rev, 1)}</td><td class="opt">${r.firms.length}곳</td><td class="opt">${spark(r.d.hist, 72)}</td></tr>`).join("") + "</tbody>";
  detail();
}

function priceChart(r) {
  const W = dw(), HH = 230, L = 46, R = 78, T = 12, B = 24, h = r.d.hist, t = r.d.target || {}, m = r.market;
  const t0 = +new Date(h[0][0]), t1 = +new Date(h.at(-1)[0]), t2 = t1 + 365 * 864e5;
  const vals = [...h.map(x => x[1]), t.low, t.high].filter(Boolean), pad = (Math.max(...vals) - Math.min(...vals)) * .06, lo = Math.max(0, Math.min(...vals) - pad), hi = Math.max(...vals) + pad;
  const x = d => L + (d - t0) / (t2 - t0) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (HH - T - B);
  const p = h.map(a => [x(+new Date(a[0])), y(a[1])]), e = p.at(-1), xe = x(t2);
  let s = ticks(lo, hi).map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v, m)}</text>`).join("");
  if (t.median) {
    s += `<path d="M${e}L${xe} ${y(t.high)}L${xe} ${y(t.low)}Z" fill="var(--s1)" opacity=".12"/><path d="M${e}L${xe} ${y(t.median)}" stroke="var(--s1)" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>`;
    const lab = [["최고", t.high], ["중앙", t.median], ["최저", t.low]].map(([k, v]) => ({ k, v, y: y(v) }));
    for (let i = 1; i < 3; i++) lab[i].y = Math.max(lab[i].y, lab[i - 1].y + 15);
    const over = lab[2].y - (HH - B); if (over > 0) lab.forEach(l => l.y -= over);
    s += lab.map(l => `<circle cx="${xe}" cy="${y(l.v)}" r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/><text class="k" x="${xe + 9}" y="${l.y + 4}">${l.k} ${short(l.v, m)}</text>`).join("");
  }
  s += `<path d="${path(p)}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/>`;
  s += `<text x="${L}" y="${HH - 5}">1년 전</text><text x="${e[0]}" y="${HH - 5}" text-anchor="middle">현재</text><text x="${xe}" y="${HH - 5}" text-anchor="middle">12개월 뒤</text>`;
  s += `<g class="hov" visibility="hidden"><line y1="${T}" y2="${HH - B}" stroke="var(--dim)"/><circle r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/></g><rect x="${L}" y="${T}" width="${e[0] - L}" height="${HH - T - B}" fill="transparent" class="hit"/>`;
  return { svg: `<svg viewBox="0 0 ${W} ${HH}" id="pc" role="img" aria-label="${esc(r.name)} 최근 1년 주가와 12개월 목표가 범위">${s}</svg>`, p, h, W };
}

function epsChart(r) {
  const e = r.d.eps?.["+1y"]; if (!e) return "";
  const ks = [["90daysAgo", "90일 전"], ["60daysAgo", "60일 전"], ["30daysAgo", "30일 전"], ["7daysAgo", "7일 전"], ["current", "현재"]].filter(([k]) => e[k] != null);
  if (ks.length < 2) return "";
  const v = ks.map(([k]) => e[k]), W = dw(), Hh = 120, mx = Math.max(...v), mn = Math.min(...v), mid = (mx + mn) / 2, span = Math.max(mx - mn, Math.abs(mid) * .1);
  const pts = v.map((a, i) => [40 + i / (v.length - 1) * (W - 80), 52 - (a - mid) / span * 44]);
  return `<h3>다음 회계연도 주당순이익 추정치</h3><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="주당순이익 추정치 추이"><path d="${path(pts)}" fill="none" stroke="var(--s1)" stroke-width="2"/>` +
    pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/><circle cx="${p[0]}" cy="${p[1]}" r="16" fill="transparent" data-tip="${ks[i][1]}: ${money(v[i], r.market)}"/><text x="${p[0]}" y="${Hh - 3}" text-anchor="middle">${ks[i][1]}</text>`).join("") +
    [0, pts.length - 1].map(i => `<text class="k" x="${pts[i][0]}" y="${pts[i][1] + (i === 0 && v.at(-1) > v[0] ? 20 : -9)}" text-anchor="middle">${money(v[i], r.market)}</text>`).join("") + `</svg>`;
}

function trendChart(r) {
  const e = Object.entries(H[r.t] || {}).sort(); if (e.length < 5) return "";
  const v = e.map(x => x[1][0]), W = dw(), Hh = 96, mx = Math.max(...v), mn = Math.min(...v), mid = (mx + mn) / 2, span = Math.max(mx - mn, mid * .06);
  const pts = v.map((a, i) => [30 + i / (v.length - 1) * (W - 110), 44 - (a - mid) / span * 50]), l = pts.at(-1);
  return `<h3>평균 목표가 추이</h3><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="평균 목표가 추이"><path d="${path(pts)}" fill="none" stroke="var(--s1)" stroke-width="2"/><circle cx="${l[0]}" cy="${l[1]}" r="4" fill="var(--s1)"/><text class="k" x="${l[0] + 9}" y="${l[1] + 4}">${short(v.at(-1), r.market)}</text>${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="8" fill="transparent" data-tip="${e[i][0]}: ${money(v[i], r.market)}"/>`).join("")}<text x="30" y="${Hh - 3}">${e[0][0].slice(5)}</text><text x="${l[0]}" y="${Hh - 3}" text-anchor="end">${e.at(-1)[0].slice(5)}</text></svg>`;
}

const link = (k, S = O.sources) => S[k] ? `<a href="${esc(S[k].url)}" target="_blank" rel="noopener">출처</a>` : "";
function detail() {
  const r = rows.find(x => x.t === sel), el = $("#detail"); if (!r) { el.innerHTML = ""; return; }
  const c = priceChart(r), q = r.d.recs?.[0], buy = q ? q.strongBuy + q.buy : null, tot = q ? buy + q.hold + q.sell + q.strongSell : null;
  const tg = [...r.o.targets].sort((a, b) => b.pt - a.pt);
  el.innerHTML = `<p class="nm">${esc(r.name)}</p><div class="sub">${esc(r.t.replace(/\.K[SQ]$/, ""))} · ${esc(r.sector)} · ${r.d.priceDate.slice(5).replace("-", "월 ")}일 가격 ${money(r.d.price, r.market)}</div>
  <p>${esc(r.o.why)}</p><p><b>위험</b> ${esc(r.o.risk)}</p>
  <h3>주가와 12개월 목표가 범위</h3>${c.svg}
  <dl class="kv"><div><dt>매수 의견</dt><dd>${tot ? `${tot}건 중 ${buy}건` : "-"}</dd></div><div><dt>예상 주가수익비율</dt><dd>${r.d.fpe ? r.d.fpe + "배" : "-"}</dd></div><div><dt>200일 평균 대비</dt><dd>${pct(r.mom)}</dd></div></dl>
  ${epsChart(r)}${trendChart(r)}
  <h3>점수 구성</h3><table class="targets"><tbody>${FACTORS.map(([k, n, w]) => `<tr><td class="a">${n}</td><td><div class="score"><span class="meter"><i style="width:${r.part[k] * 100}%"></i></span>${Math.round(r.part[k] * w)} / ${w}</div></td></tr>`).join("")}</tbody></table>
  <h3>추천 기관</h3><p class="sub">${r.firms.map(esc).join(", ")} ${[...new Set(r.o.picks.map(p => p.src))].map(k => link(k)).join(" ")}</p>
  ${tg.length ? `<details ${tg.length < 5 ? "open" : ""}><summary>기관별 목표가 ${tg.length}건</summary><table class="targets"><thead><tr><th class="a">기관</th><th>목표가</th><th>이전</th><th>날짜</th><th></th></tr></thead><tbody>${tg.map(x => `<tr><td class="a">${esc(x.firm)}</td><td>${money(x.pt, r.market)}</td><td>${x.prev ? money(x.prev, r.market) : "-"}</td><td>${esc(x.d.replace(" 보도", ""))}</td><td>${link(x.src)}</td></tr>`).join("")}</tbody></table></details>` : ""}`;
  bindHover(el, c, r.market);
}

function bindHover(root, c, m) {
  const svg = root.querySelector("#pc"), hov = svg.querySelector(".hov"), hit = svg.querySelector(".hit");
  hit.onpointermove = ev => {
    const b = svg.getBoundingClientRect(), X = (ev.clientX - b.left) / b.width * c.W;
    let k = 0; c.p.forEach((p, i) => { if (Math.abs(p[0] - X) < Math.abs(c.p[k][0] - X)) k = i; });
    hov.setAttribute("visibility", "visible"); const [px, py] = c.p[k];
    hov.children[0].setAttribute("x1", px); hov.children[0].setAttribute("x2", px); hov.children[1].setAttribute("cx", px); hov.children[1].setAttribute("cy", py);
    tip(`${c.h[k][0]} ${money(c.h[k][1], m)}`, ev);
  };
  hit.onpointerleave = () => { hov.setAttribute("visibility", "hidden"); $("#tip").hidden = true; };
}

function tip(text, ev) {
  const t = $("#tip"); t.textContent = text; t.hidden = false;
  t.style.left = Math.min(ev.clientX + 12, innerWidth - t.offsetWidth - 8) + "px"; t.style.top = Math.max(8, ev.clientY - t.offsetHeight - 12) + "px";
}
document.addEventListener("pointermove", e => { const d = e.target.closest?.("[data-tip]"); if (d) tip(d.dataset.tip, e); else if (!e.target.closest?.(".hit")) $("#tip").hidden = true; });

function indexChart(el, title, sub, items, now, dom, S) {
  const W = Math.max(270, el.clientWidth - 38), L = 100, R = 52, rh = 25, T = 24, Hh = T + items.length * rh + 24, x = v => L + (v - dom[0]) / (dom[1] - dom[0]) * (W - L - R);
  let s = ticks(...dom, W < 400 ? 3 : 5).map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${Hh - 22}" stroke="var(--line)"/><text x="${x(v)}" y="${Hh - 5}" text-anchor="middle">${n0(v)}</text>`).join("");
  s += `<line x1="${x(now)}" x2="${x(now)}" y1="${T - 4}" y2="${Hh - 22}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text class="k" x="${x(now)}" y="${T - 10}" text-anchor="middle">현재 ${n0(now)}</text>`;
  items.forEach((it, i) => {
    const y = T + i * rh + rh / 2, a = it.low ?? it.prev, b = it.high ?? it.v, main = it.v ?? it.high;
    s += `<text class="k" x="${L - 10}" y="${y + 4}" text-anchor="end">${esc(it.firm)}</text>`;
    if (a != null && b != null) s += `<line x1="${x(a)}" x2="${x(b)}" y1="${y}" y2="${y}" stroke="var(--s1)" stroke-width="${it.low ? 6 : 2}" stroke-linecap="round" opacity="${it.low ? .3 : .6}"/>`;
    if (it.prev != null) s += `<circle cx="${x(it.prev)}" cy="${y}" r="4" fill="var(--surf)" stroke="var(--dim)" stroke-width="2"/>`;
    if (it.v != null) s += `<circle cx="${x(it.v)}" cy="${y}" r="5" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/>`;
    s += `<text class="k" x="${W - R + 8}" y="${y + 4}">${n0(main)}</text><rect x="${L}" y="${y - rh / 2}" width="${W - L}" height="${rh}" fill="transparent" data-tip="${esc(it.tip)}"/>`;
  });
  el.innerHTML = `<figcaption>${title}</figcaption><p class="sub">${sub}</p><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${title}">${s}</svg><details><summary>표로 보기</summary><table class="targets"><tbody>${items.map(i => `<tr><td class="a">${esc(i.firm)}</td><td>${esc(i.tip.split(": ")[1])}</td><td>${link(i.src, S)}</td></tr>`).join("")}</tbody></table></details>`;
}

async function main() {
  const get = async f => { const r = await fetch(`data/${f}.json?v=${Math.floor(Date.now() / 6e4)}`); if (!r.ok) throw Error(f); return r.json(); };
  const [uni, M, out, hist] = await Promise.all(["universe", "market", "outlook", "target_history"].map(get));
  O = out; H = hist; rows = build(uni, M);
  STAMP.stock = O.reviewedAt; MK = M;
  stamp();
  const top = m => rows.filter(r => r.market === m && r.firms.length > 1).slice(0, 3).map(r => r.name).join(", ");
  $("#lead").textContent = `지금 점수가 가장 높은 종목은 미국 ${top("US")}, 한국 ${top("KR")}입니다. 국내외 기관의 추천, 목표가, 이익 추정치를 같은 기준으로 비교했고, 두 곳 이상이 추천한 종목만 순위를 매겼습니다.`;
  tiles(uni, M); table();
  $("#rank").onclick = e => { const tr = e.target.closest("tr[data-t]"); if (!tr) return; sel = tr.dataset.t; table(); if (innerWidth <= 960) $("#detail").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); else $(`tr[data-t="${sel}"] button`).focus({ preventScroll: true }); };
  document.querySelectorAll(".seg button").forEach(b => b.onclick = () => { market = b.dataset.m; document.querySelectorAll(".seg button").forEach(c => c.setAttribute("aria-pressed", c === b)); table(); });

  const sp = [...O.sp500].sort((a, b) => b.target - a.target), sNow = M.indices["^GSPC"].price, kNow = M.indices["^KS11"].price;
  const med = [...sp].map(s => s.target).sort((a, b) => a - b)[Math.floor(sp.length / 2)];
  const charts = () => {
  const sv = [sNow, ...sp.flatMap(s => [s.target, s.prev ?? s.target])];
  indexChart($("#sp"), "S&P 500, 2027년 말 목표치", `${sp.length}개 기관 중앙값은 ${n0(med)}로 현재보다 ${pct(med / sNow - 1, 1)}입니다. 빈 원은 변경 전 목표치입니다.`,
    sp.map(s => ({ firm: s.firm, v: s.target, prev: s.prev, src: s.src, tip: `${s.firm}: ${n0(s.target)}${s.prev ? ` (이전 ${n0(s.prev)})` : ""}` })), sNow, [Math.floor((Math.min(...sv) - 100) / 250) * 250, Math.ceil((Math.max(...sv) + 50) / 250) * 250]);
  const ks = [...O.kospi].sort((a, b) => (b.high ?? b.base) - (a.high ?? a.base)), kv = [kNow, ...ks.flatMap(k => [k.low, k.base, k.high].filter(Boolean))];
  indexChart($("#ks"), "코스피, 2027년 예상 범위", "막대는 예상 하단과 상단, 점은 기본 시나리오입니다. 오른쪽 숫자는 기본값이며, 기본값이 없으면 상단입니다.",
    ks.map(k => ({ firm: k.firm, low: k.low, high: k.high, v: k.base, src: k.src, tip: `${k.firm}: ${[k.low && `${n0(k.low)}~${n0(k.high)}`, k.base && `기본 ${n0(k.base)}`].filter(Boolean).join(", ")}` })), kNow, [Math.floor((Math.min(...kv) - 200) / 1000) * 1000, Math.ceil(Math.max(...kv) / 1000) * 1000]);

  };
  addEventListener("redraw", () => { charts(); detail(); });
  charts(); let lastW = innerWidth; addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; if (view === "stock") { charts(); detail(); } } });

  const g = v => v == null ? "-" : v.toFixed(1) + "%";
  $("#gdp").innerHTML = `<thead><tr><th class="a">기관</th><th>세계</th><th>미국</th><th>한국</th><th>발표</th><th></th></tr></thead><tbody>${O.gdp.map(r => `<tr><td class="a">${esc(r.firm)}</td><td>${g(r.world)}</td><td>${g(r.us)}</td><td>${g(r.kr)}</td><td>${esc(r.d)}</td><td>${link(r.src)}</td></tr>`).join("")}</tbody>`;
  $("#news").innerHTML = O.news.map(n => `<li><time>${esc(n.d)}</time>${esc(n.text)} ${link(n.src)}</li>`).join("");
  $("#risks").innerHTML = O.risks.map((t, i) => `<li>${esc(t)} ${link(O.riskSrc[i])}</li>`).join("");
  $("#how").innerHTML = `<p class="note">추천 여러 곳이 겹치고, 이익 추정치가 오르고, 전망이 서로 비슷한 종목에 높은 점수를 줍니다. 배점은 직접 정한 기준이며 과거 수익률로 검증한 값이 아닙니다. 국내와 미국은 추천 자료의 출처가 달라 시장별로 비교하는 편이 정확합니다.</p><div class="scroll"><table><thead><tr><th class="a">항목</th><th>배점</th><th class="a">기준</th></tr></thead><tbody>${FACTORS.map(f => `<tr><td class="a">${f[1]}</td><td>${f[2]}점</td><td class="a">${f[3]}</td></tr>`).join("")}</tbody></table></div>`;
  $("#src").innerHTML = Object.values(O.sources).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join("");
}
const ready = main();
ready.catch(e => { $("#stamp").textContent = "데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."; console.error(e); });
