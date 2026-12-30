import yfinance as yf
for c in "448330 448540 447770 0177N0 0193T0 360750 379800 241180 101280 453870 453810 411060 195980 195930 487230 488500 453640 329750 091160 069500".split():
    try:
        t=yf.Ticker(c+".KS"); h=t.history(period="1y"); i=t.info
        print("PROBE",c,i.get("longName") or i.get("shortName"),len(h),h.index[-1].date() if len(h) else None,round(h.Close.iloc[-1],1) if len(h) else None,i.get("totalAssets"),i.get("netExpenseRatio"),i.get("navPrice"),i.get("regularMarketPrice"))
    except Exception as e: print("PROBE",c,"ERR",e)
