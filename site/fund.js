(async () => {
  await ready;
  const F = await (await fetch(`data/funds.json?v=${Math.floor(Date.now() / 6e4)}`)).json(), P = MK.funds || {}, L = k => link(k, F.sources);
  STAMP.fund = F.reviewedAt;
  const px = c => P[c + ".KS"];
  const ret = (h, n) => h.length > n ? h.at(-1)[1] / h.at(-1 - n)[1] - 1 : null;
  const info = c => { const d = px(c); if (!d) return { hist: [] }; const h = d.hist, long = h.length > 200; return { d, hist: h, m1: ret(h, 21), all: h.at(-1)[1] / h[0][1] - 1, long, from: h[0][0] }; };
  const yr = x => x.d ? `${pct(x.all)}${x.long ? "" : `<small>${x.from.slice(5).replace("-", "/")} 이후</small>`}` : "-";
  const fee = v => v == null ? "-" : v + "%";
  const T = F.themes.map(t => ({ ...t, x: info(t.code), n: new Set(t.views.map(v => v.firm)).size })).sort((a, b) => b.n - a.n || (b.x.all ?? -9) - (a.x.all ?? -9)), max = Math.max(...T.map(t => t.n));
  let cur = T[0].id;

  $("#flead").textContent = `국제 금융기관의 긍정적인 의견이 가장 많이 모인 투자 대상은 ${T.slice(0, 3).map(t => t.asset).join(", ")}입니다. 우리투자증권 계좌로 살 수 있는 국내 상장 ETF와 전용 S클래스 펀드를 함께 정리했습니다.`;

  function table() {
    $("#frank").innerHTML = `<thead><tr><th class="a">투자 대상과 ETF</th><th>긍정 의견</th><th class="opt">현재가</th><th>1년 수익률</th><th class="opt">1개월</th><th class="opt">총보수(연)</th><th class="opt">최근 1년</th></tr></thead><tbody>${T.map(t => `<tr data-id="${t.id}" class="${t.id === cur ? "on" : ""}"><td class="a wrap"><button aria-expanded="${t.id === cur}">${esc(t.asset)}</button><small>${esc(t.etf)}</small></td><td><div class="score"><span class="meter"><i style="width:${t.n / max * 100}%"></i></span>${t.n}곳</div></td><td class="opt">${t.x.d ? money(t.x.d.price, "KR") : "-"}${t.x.d?.stale ? "<small>이전 값</small>" : ""}</td><td>${yr(t.x)}</td><td class="opt">${pct(t.x.m1, 1)}</td><td class="opt">${fee(t.fee)}</td><td class="opt">${t.x.d ? spark(t.x.hist, 72) : ""}</td></tr>`).join("")}</tbody>`;
    const t = T.find(t => t.id === cur), el = $("#fdetail"), rel = F.funds.filter(f => f.theme.split("·").some(k => t.asset.includes(k)));
    const c = t.x.d ? histChart(t) : null;
    el.innerHTML = `<p class="nm">${esc(t.asset)}</p><div class="sub">${esc(t.etf)} · ${t.code} · 총보수 연 ${fee(t.fee)}</div><p>${esc(t.why)}</p><p><b>위험</b> ${esc(t.risk)}</p>${c ? `<h3>ETF 가격, 최근 1년</h3>${c.svg}` : ""}
    <h3>기관 의견</h3><table class="targets"><tbody>${t.views.map(v => `<tr><td class="a">${esc(v.firm)}</td><td class="a wrap">${esc(v.text)}</td><td>${L(v.src)}</td></tr>`).join("")}</tbody></table>
    ${rel.length ? `<h3>같은 분야의 S클래스 펀드</h3><p class="sub">${rel.map(f => esc(f.name)).join(", ")}</p>` : ""}`;
    if (c) bindHover(el, c, "KR");
  }
  function histChart(t) {
    const W = dw(), HH = 190, l = 56, R = 14, T0 = 12, B = 24, h = t.x.hist, v = h.map(a => a[1]), pad = (Math.max(...v) - Math.min(...v)) * .08, lo = Math.min(...v) - pad, hi = Math.max(...v) + pad;
    const y = a => T0 + (hi - a) / (hi - lo) * (HH - T0 - B), p = h.map((a, i) => [l + i / (h.length - 1) * (W - l - R), y(a[1])]), e = p.at(-1);
    return { p, h, W, svg: `<svg viewBox="0 0 ${W} ${HH}" id="pc" role="img" aria-label="${esc(t.etf)} 최근 1년 가격">${ticks(lo, hi).map(a => `<line x1="${l}" x2="${W - R}" y1="${y(a)}" y2="${y(a)}" stroke="var(--line)"/><text x="${l - 6}" y="${y(a) + 4}" text-anchor="end">${n0(a)}</text>`).join("")}<path d="${path(p)}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/><text x="${l}" y="${HH - 5}">${h[0][0].slice(0, 7)}</text><text x="${W - R}" y="${HH - 5}" text-anchor="end">${h.at(-1)[0].slice(0, 7)}</text><g class="hov" visibility="hidden"><line y1="${T0}" y2="${HH - B}" stroke="var(--dim)"/><circle r="4" fill="var(--s1)" stroke="var(--surf)" stroke-width="2"/></g><rect x="${l}" y="${T0}" width="${W - l - R}" height="${HH - T0 - B}" fill="transparent" class="hit"/></svg>` };
  }
  function figs() {
    const el = $("#gs"), W = Math.max(270, el.clientWidth - 38), mx = Math.max(...F.gs.map(g => g[1])), x = v => v / mx * (W - 150);
    el.innerHTML = `<figcaption>골드만삭스의 12개월 기대 총수익률</figcaption><p class="sub">달러 기준 예상치이며 원화 수익률과 다릅니다. ${L("np8")}</p><svg viewBox="0 0 ${W} ${F.gs.length * 44}" role="img" aria-label="골드만삭스 12개월 기대 총수익률">${F.gs.map(([n, v], i) => `<text class="k" x="92" y="${i * 44 + 26}" text-anchor="end">${esc(n)}</text><path d="M102 ${i * 44 + 12}h${x(v) - 4}q4 0 4 4v12q0 4-4 4h${4 - x(v)}z" fill="var(--s1)" data-tip="${esc(n)}: +${v}%"/><text class="k" x="${110 + x(v)}" y="${i * 44 + 26}">+${v}%</text>`).join("")}</svg>`;
    const g = P["GC=F"]?.price; if (!g) { $("#gold").hidden = true; return; }
    const it = [...F.gold].sort((a, b) => b.target - a.target), all = [g, ...it.map(i => i.target)];
    indexChart($("#gold"), "2027년 말 금값 전망", "단위는 온스당 달러이고 현재 값은 금 선물 가격입니다.", it.map(i => ({ firm: i.firm, v: i.target, src: i.src, tip: `${i.firm}: ${n0(i.target)}달러` })), g, [Math.floor((Math.min(...all) - 100) / 250) * 250, Math.ceil((Math.max(...all) + 50) / 250) * 250], F.sources);
  }
  const row = s => { const x = info(s.code); return `<td>${x.d ? money(x.d.price, "KR") : "-"}</td><td>${pct(x.m1, 1)}</td><td>${yr(x)}</td><td>${fee(s.fee)}</td><td>${x.d ? spark(x.hist, 72) : ""}</td><td>${L(s.src)}</td></tr>`; };
  const head = (a, b) => `<thead><tr><th class="a">상품</th><th class="a">${a}</th><th>현재가</th><th>1개월</th><th>1년 수익률</th><th>총보수(연)</th><th>추이</th><th></th></tr></thead><tbody>${b}</tbody>`;
  $("#fsingle").innerHTML = head("구성", F.single.map(s => `<tr><td class="a"><b>${esc(s.etf)}</b><small>${s.code}</small></td><td class="a wrap">${esc(s.mix)}</td>${row(s)}`).join(""));
  $("#flev").innerHTML = head("기초 종목", F.leverage.map(s => `<tr><td class="a"><b>${esc(s.etf)}</b><small>${s.code}</small></td><td class="a">${esc(s.stock)}</td>${row(s)}`).join(""));
  $("#levnote").innerHTML = `하루 수익률의 2배를 따라가는 1등급(매우 높은 위험) 상품이라 추천 대상에서 뺐습니다. 등락이 반복되면 기초 종목보다 손실이 커집니다. 현금 3천만 원 이상의 기본예탁금도 필요합니다. ${L("hk")} ${L("fsc")}`;
  $("#snote").innerHTML = `S클래스는 우리투자증권에서만 가입할 수 있고 온라인 판매보수가 낮은 클래스입니다. ${L("asia")} ${L("isa")} 우리투자증권 사이트가 자동 조회를 막고 있어 이 표는 공개 자료의 기준일 값이며 매일 바뀌지 않습니다. 기준일 이후 시장이 크게 움직였을 수 있습니다.`;
  $("#ffund").innerHTML = `<thead><tr><th class="a">펀드</th><th class="a">분야</th><th>1년</th><th>3년</th><th>총보수(합성)</th><th>기준일</th><th></th></tr></thead><tbody>${F.funds.map(f => `<tr><td class="a wrap"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></td><td class="a">${esc(f.theme)}</td><td>${f.y1 == null ? "확인 필요" : pct(f.y1 / 100, 1)}</td><td>${f.y3 == null ? "확인 필요" : pct(f.y3 / 100, 1)}</td><td>${f.fee == null ? "확인 필요" : `${f.fee}% (${f.feeAll}%)`}</td><td>${f.asof ? `${f.asof}<small>${esc(f.basis)} 수익률</small>` : "-"}</td><td>${L(f.src ?? f.ssrc)}</td></tr>`).join("")}</tbody>`;
  $("#fsrc").innerHTML = Object.values(F.sources).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join("");
  $("#frank").onclick = e => { const tr = e.target.closest("tr[data-id]"); if (!tr) return; cur = tr.dataset.id; table(); if (innerWidth <= 960) $("#fdetail").scrollIntoView(); else $(`tr[data-id="${cur}"] button`).focus({ preventScroll: true }); };

  const tabs = [...document.querySelectorAll(".tabs button")];
  function show(v, push) {
    view = v; tabs.forEach(b => { const on = b.dataset.v === v; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; $("#v-" + b.dataset.v).hidden = !on; });
    if (push) { history.replaceState(null, "", v === "fund" ? "#fund" : location.pathname); scrollTo(0, 0); }
    document.title = v === "fund" ? "우리투자증권 유망 펀드" : "기관 전망 기반 유망 종목"; stamp();
    if (v === "fund") { table(); figs(); } else dispatchEvent(new Event("redraw"));
  }
  tabs.forEach((b, i) => { b.onclick = () => show(b.dataset.v, true); b.onkeydown = e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const n = tabs[1 - i]; n.focus(); show(n.dataset.v, true); } }; });
  let w = innerWidth; addEventListener("resize", () => { if (innerWidth !== w) { w = innerWidth; if (view === "fund") { table(); figs(); } } });
  addEventListener("hashchange", () => show(location.hash === "#fund" ? "fund" : "stock"));
  if (location.hash === "#fund") show("fund");
})().catch(e => { console.error(e); $("#flead").textContent = "펀드 자료를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."; });
