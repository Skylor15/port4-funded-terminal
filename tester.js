/**
 * Strategy Tester — TradingView-faithful backtester with custom Date Range,
 * interactive Lightweight Charts Overview (Equity + Drawdown + Buy & Hold),
 * Performance Summary (All / Long / Short), List of Trades, and Properties.
 */
(function () {
  'use strict';

  const Api = window.JournalApi || window.JournalAPI;
  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[m]);
  }

  const nfUsd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nfInt = new Intl.NumberFormat('cs-CZ');
  const dtfShort = new Intl.DateTimeFormat('cs-CZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  const dtfDay = new Intl.DateTimeFormat('cs-CZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
  });

  function fmtUsd(v, sign = false) {
    if (!Number.isFinite(v)) return '—';
    const abs = Math.abs(v);
    const s = v < 0 ? '−' : (sign && v > 0 ? '+' : '');
    return `${s}$${nfUsd.format(abs)}`;
  }

  function fmtPct(v, dec = 2, sign = false) {
    if (!Number.isFinite(v)) return '—';
    const s = v < 0 ? '−' : (sign && v > 0 ? '+' : '');
    return `${s}${Math.abs(v).toFixed(dec)} %`;
  }

  function fmtNum(v, dec = 2) {
    if (!Number.isFinite(v)) return '—';
    return v.toFixed(dec);
  }

  function fmtPrice(v) {
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1000) return v.toFixed(2);
    if (a >= 10) return v.toFixed(3);
    return v.toFixed(4);
  }

  function fmtDateTime(sec) {
    if (!Number.isFinite(sec)) return '—';
    return dtfShort.format(new Date(sec * 1000));
  }

  function fmtDateDay(sec) {
    if (!Number.isFinite(sec)) return '—';
    return dtfDay.format(new Date(sec * 1000));
  }

  function toIsoDate(d) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addMonthsUtc(baseDate, deltaMonths) {
    const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + deltaMonths, baseDate.getUTCDate()));
    return d;
  }

  function clsSign(v) {
    if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return '';
    return v > 0 ? 'pos' : 'neg';
  }

  function init(opts = {}) {
    const onInspectAccount = opts.onInspectAccount || (() => {});
    const st = {
      meta: null,
      lastResult: null,
      lastReq: null,
      running: false,
      activeTab: 'overview',
      unit: 'usd',
      showBH: true,
      showDD: true,
      tradesLimit: 150,
      chart: null,
      chartSeries: { eq: null, bh: null, dd: null },
      chartResizeObs: null,
      hasRunOnce: false,
    };

    const elTarget = $('tester-target');
    const elRange = $('tester-range');
    const elDateStart = $('tester-date-start');
    const elDateEnd = $('tester-date-end');
    const elInitial = $('tester-initial');
    const elScale = $('tester-scale');
    const elCost = $('tester-cost-mult');
    const elDdGov = $('tester-dd-gov');
    const elParamsBox = $('tester-params-box');
    const elDesc = $('tester-desc');
    const elRunBtn = $('tester-run-btn');
    const elResetBtn = $('tester-reset-btn');
    const elInspectBtn = $('tester-inspect-btn');
    const elSettingsToggle = $('tester-settings-toggle');
    const elSettingsDrawer = $('tester-settings-drawer');
    const elStatus = $('tester-status');
    const elRangeSummary = $('tester-range-summary');
    const elKpis = $('tester-kpis');
    const elYearly = $('tester-yearly-table');
    const elLegs = $('tester-legs-table');
    const elLegsHeading = $('tester-legs-heading');
    const elBadge = $('tester-ftmo-badge');
    const elChartWrap = $('tvt-equity-chart');
    const elChartLegend = $('tvt-chart-legend');
    const elOverviewControls = $('tvt-overview-controls');
    const elSummaryTable = $('tvt-summary-table');
    const elTradesTable = $('tvt-trades-table');
    const elTradesCount = $('tvt-trades-count');
    const elPropertiesTable = $('tvt-properties-table');
    const elChkBH = $('tvt-chk-bh');
    const elChkDD = $('tvt-chk-dd');
    const elTrSide = $('tvt-tr-side');
    const elTrRes = $('tvt-tr-res');
    const elTrSym = $('tvt-tr-sym');
    const elTrSort = $('tvt-tr-sort');
    const elTrShowing = $('tvt-tr-showing');
    const elExportCsv = $('tvt-export-csv');

    if (!elTarget || !elRunBtn) return null;

    function getTargetBounds() {
      const bounds = st.meta?.date_bounds || {};
      const tgt = elTarget.value;
      if (tgt === 'PORT4') {
        const vals = Object.values(bounds);
        if (!vals.length) return { min: '2010-11-14', maxHist: '2026-11-13', maxLive: toIsoDate(new Date()) };
        const min = vals.reduce((a, b) => (a < b.min_date ? a : b.min_date), '2099-01-01');
        const maxHist = vals.reduce((a, b) => (a > b.max_hist_date ? a : b.max_hist_date), '2000-01-01');
        const maxLive = vals.reduce((a, b) => (a > b.max_date ? a : b.max_date), '2000-01-01');
        return { min, maxHist, maxLive };
      }
      const sym = st.meta?.strategies?.[tgt]?.market;
      const b = sym ? bounds[sym] : null;
      return {
        min: b?.min_date || '2010-11-14',
        maxHist: b?.max_hist_date || '2026-11-13',
        maxLive: b?.max_date || toIsoDate(new Date()),
      };
    }

    function syncDateInputsLimits() {
      const b = getTargetBounds();
      if (elDateStart) {
        elDateStart.min = b.min;
        elDateStart.max = b.maxLive;
      }
      if (elDateEnd) {
        elDateEnd.min = b.min;
        elDateEnd.max = b.maxLive;
      }
    }

    function setActiveChip(presetKey) {
      document.querySelectorAll('.tvt-chip').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.preset === presetKey);
      });
    }

    function applyRangePresetToDates(rangeId) {
      const b = getTargetBounds();
      const today = new Date();
      const todayIso = b.maxLive || toIsoDate(today);
      const histEnd = b.maxHist || '2026-11-13';
      let s = '';
      let e = histEnd;
      let chip = '';

      if (rangeId === 'oos') {
        s = '2023-01-01';
        e = histEnd;
        chip = 'oos';
      } else if (rangeId === 'holdout') {
        s = '2025-01-01';
        e = histEnd;
      } else if (rangeId === 'val') {
        s = '2023-01-01';
        e = '2024-12-31';
      } else if (rangeId === 'dev') {
        s = '2016-01-01';
        e = '2022-12-31';
      } else if (rangeId === 'pre2016') {
        s = b.min < '2016-01-01' ? b.min : '2010-11-14';
        e = '2015-12-31';
      } else if (rangeId === 'full') {
        s = '2016-01-01';
        e = histEnd;
        chip = 'full';
      } else if (rangeId === 'all') {
        s = b.min;
        e = histEnd;
        chip = 'all';
      } else if (rangeId === 'live_yahoo') {
        s = toIsoDate(addMonthsUtc(today, -24));
        e = todayIso;
      } else if (rangeId === '6m') {
        s = toIsoDate(addMonthsUtc(today, -6));
        e = todayIso;
        if (elRange) elRange.value = 'custom';
        chip = '6m';
      } else if (rangeId === '1y') {
        s = toIsoDate(addMonthsUtc(today, -12));
        e = todayIso;
        if (elRange) elRange.value = 'custom';
        chip = '1y';
      } else if (rangeId === 'ytd') {
        s = `${today.getUTCFullYear()}-01-01`;
        e = todayIso;
        if (elRange) elRange.value = 'custom';
        chip = 'ytd';
      } else {
        setActiveChip('');
        return;
      }

      if (elDateStart && s) elDateStart.value = s;
      if (elDateEnd && e) elDateEnd.value = e;
      setActiveChip(chip);
    }

    async function loadMeta() {
      if (Api && Api.isStaticMode && Api.isStaticMode()) {
        if (elStatus) {
          elStatus.textContent = 'Statický režim (GitHub Pages): předpočítané backtesty PORT4/B04/B06/B07/D02/E01/F01 vyber v horním přepínači účtů. Vlastní přepočet běží lokálně přes serve_local.py.';
        }
        if (elRunBtn) elRunBtn.disabled = true;
        return;
      }
      try {
        st.meta = await Api.getTesterStrategies();
        syncDateInputsLimits();
        renderParamsUI();
        applyRangePresetToDates(elRange?.value || 'oos');
      } catch (e) {
        if (elStatus) elStatus.textContent = `Chyba načtení: ${e.message}`;
      }
    }

    function renderParamsUI() {
      if (!st.meta || !elParamsBox) return;
      const target = elTarget.value;
      const isPort = Boolean(st.meta.portfolios && st.meta.portfolios[target]);
      syncDateInputsLimits();

      if (isPort) {
        const p = st.meta.portfolios[target];
        if (elDesc) elDesc.textContent = p.description || '';
        if (elScale) elScale.value = String(p.default_scale ?? 0.85);
        if (elDdGov) elDdGov.checked = true;
        const legsHtml = (p.legs || [])
          .map((sid) => {
            const s = st.meta.strategies[sid];
            if (!s) return '';
            const paramsTxt = Object.entries(s.default_params || {})
              .map(([k, v]) => `${k}=${v}`)
              .join(', ');
            return `<div class="tester-port-leg"><strong>${esc(s.short_name)}</strong><span>${esc(paramsTxt)}</span></div>`;
          })
          .join('');
        elParamsBox.innerHTML = `<div class="tester-port-legs">${legsHtml}</div>`;
      } else {
        const s = st.meta.strategies[target];
        if (!s) return;
        if (elDesc) elDesc.textContent = s.description || '';
        if (elScale) elScale.value = (target === 'D02_ETHUSD_WaveTrend' || target === 'E01_ETHUSD_MtfPb' || target === 'F01_BTCUSD_4hWtMtf') ? '0.85' : '1.00';
        if (elDdGov) elDdGov.checked = false;
        const rows = (s.param_schema || [])
          .map((ps) => {
            const val = s.default_params?.[ps.key];
            return `<label class="tester-field" for="tp-${esc(ps.key)}">
              <span>${esc(ps.label)}</span>
              <input id="tp-${esc(ps.key)}" type="number" data-param-key="${esc(ps.key)}"
                     min="${esc(ps.min)}" max="${esc(ps.max)}" step="${esc(ps.step)}" value="${esc(val)}">
            </label>`;
          })
          .join('');
        elParamsBox.innerHTML = `<div class="tester-params-grid">${rows}</div>`;
      }
    }

    function collectParamsOverride() {
      const target = elTarget.value;
      if (st.meta?.portfolios?.[target]) return {};
      const params = {};
      elParamsBox.querySelectorAll('input[data-param-key]').forEach((inp) => {
        const k = inp.dataset.paramKey;
        const v = Number(inp.value);
        if (Number.isFinite(v)) params[k] = v;
      });
      return { [target]: params };
    }

    function setTab(tabName) {
      st.activeTab = tabName;
      document.querySelectorAll('.tvt-tab').forEach((btn) => {
        const active = btn.dataset.tvtab === tabName;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.tvt-pane').forEach((p) => {
        p.classList.toggle('is-active', p.id === `tvt-pane-${tabName}`);
      });
      if (elOverviewControls) {
        elOverviewControls.classList.toggle('hidden', tabName !== 'overview');
      }
      if (tabName === 'overview' && st.chart && elChartWrap) {
        requestAnimationFrame(() => {
          const w = elChartWrap.clientWidth;
          const h = elChartWrap.clientHeight || 300;
          if (w > 20 && h > 20) st.chart.applyOptions({ width: w, height: h });
          st.chart.timeScale().fitContent();
        });
      }
    }

    async function runBacktest() {
      if (st.running) return;
      st.running = true;
      elRunBtn.disabled = true;
      elRunBtn.textContent = 'Počítám…';
      if (elStatus) elStatus.textContent = 'Simuluji historická data…';
      if (elBadge) {
        elBadge.textContent = 'VÝPOČET';
        elBadge.className = 'tester-badge';
      }

      const t0 = performance.now();
      const rangeMode = elRange ? elRange.value : 'oos';
      const payload = {
        target: elTarget.value,
        range_mode: rangeMode,
        start_date: rangeMode === 'custom' ? (elDateStart?.value || null) : null,
        end_date: rangeMode === 'custom' ? (elDateEnd?.value || null) : null,
        initial: Number(elInitial?.value) || 100000,
        scale: Number(elScale?.value) || 0.85,
        cost_mult: Number(elCost?.value) || 1.0,
        dd_governor: Boolean(elDdGov?.checked),
        dll_brake: elDdGov?.checked ? 0.015 : null,
        params_override: collectParamsOverride(),
      };
      // If user explicitly edited dates while on a preset, still honour them if custom;
      // for non-custom presets keep preset semantics clean unless dates differ from preset.
      st.lastReq = payload;

      try {
        const res = await Api.runCustomBacktest(payload);
        const dtMs = Math.round(performance.now() - t0);
        st.lastResult = res;
        st.hasRunOnce = true;
        st.tradesLimit = 150;

        if (res.descriptor && res.account) {
          Api.registerRuntimeBacktest(res.descriptor, res.account);
        }

        renderAll(res, dtMs);
        if (elInspectBtn) elInspectBtn.classList.remove('hidden');
      } catch (e) {
        if (elStatus) elStatus.textContent = `Chyba: ${e.message}`;
        if (elBadge) {
          elBadge.textContent = 'CHYBA';
          elBadge.className = 'tester-badge is-fail';
        }
      } finally {
        st.running = false;
        elRunBtn.disabled = false;
        elRunBtn.textContent = 'Spustit';
      }
    }

    function renderAll(res, dtMs) {
      const m = res.prop_metrics || {};
      const tv = m.tv_report || {};
      const perfAll = tv.performance?.all || {};
      const dr = tv.date_range || {};

      // Sync date inputs to actual simulated bounds when running preset
      if (dr.actual_start && elDateStart && st.lastReq?.range_mode !== 'custom') {
        elDateStart.value = dr.actual_start;
      }
      if (dr.actual_end && elDateEnd && st.lastReq?.range_mode !== 'custom') {
        elDateEnd.value = dr.actual_end;
      }

      if (elRangeSummary) {
        const legsObj = m.leg_contrib || {};
        const legCnt = Object.keys(legsObj).length;
        const mktCnt = new Set(Object.values(legsObj).map((x) => x && x.market).filter(Boolean)).size || legCnt;
        const bm = dr.benchmark_symbol ? ` · Benchmark ${dr.benchmark_symbol}` : '';
        const scopeTxt = legCnt === mktCnt
          ? `${mktCnt} ${mktCnt === 1 ? 'trh' : 'trhy'}`
          : `${legCnt} strategií · ${mktCnt} ${mktCnt === 1 ? 'trh' : 'trhy'}`;
        elRangeSummary.textContent = `${dr.actual_start || '—'} → ${dr.actual_end || '—'} · ${nfInt.format(dr.n_days || m.n_days || 0)} dnů · ${scopeTxt}${bm}`;
      }

      if (elStatus) {
        elStatus.textContent = `${dtMs} ms`;
      }

      if (elBadge) {
        const stTxt = m.ftmo_status === 'BREACH'
          ? 'FTMO BREACH'
          : (m.ftmo_status === 'PASS_READY' ? 'FTMO PASS' : 'FTMO SAFE');
        elBadge.textContent = stTxt;
        elBadge.className = `tester-badge ${m.breach ? 'is-fail' : (m.tot_ret_pct >= 10 ? 'is-pass' : 'is-ok')}`;
      }

      if (elTradesCount) {
        elTradesCount.textContent = nfInt.format(perfAll.total_closed_trades ?? (tv.trades_list?.length || 0));
      }

      renderTvKpis(perfAll, m);
      renderTvChart(tv.chart_series || [], m, dr.benchmark_symbol || 'SP500');
      renderYearlyTable(m.yearly || []);
      renderLegsTable(m.leg_contrib || {}, tv.performance || {});
      renderPerformanceSummary(tv.performance || {}, m);
      populateSymbolFilter(tv.trades_list || []);
      renderTradesTable();
      renderProperties(m, dr, st.lastReq);
    }

    function renderTvKpis(p, m) {
      if (!elKpis) return;
      const cards = [
        {
          label: 'Čistý zisk',
          main: fmtUsd(p.net_profit_usd, true),
          sub: fmtPct(p.net_profit_pct, 2, true),
          cls: clsSign(p.net_profit_usd),
        },
        {
          label: 'Uzavřené obchody',
          main: nfInt.format(p.total_closed_trades || 0),
          sub: `${nfInt.format(p.winning_trades || 0)} W / ${nfInt.format(p.losing_trades || 0)} L`,
          cls: '',
        },
        {
          label: 'Úspěšnost',
          main: fmtPct(p.percent_profitable, 2, false),
          sub: `Poměr W/L ${fmtNum(p.ratio_avg_win_loss, 2)}`,
          cls: (p.percent_profitable || 0) >= 50 ? 'pos' : '',
        },
        {
          label: 'Profit Factor',
          main: fmtNum(p.profit_factor, 3),
          sub: `Sharpe ${fmtNum(m.sharpe, 2)}`,
          cls: (p.profit_factor || 0) >= 1.25 ? 'pos' : ((p.profit_factor || 0) < 1 ? 'neg' : ''),
        },
        {
          label: 'Max. Drawdown',
          main: fmtUsd(-(p.max_drawdown_usd || 0), false),
          sub: `${fmtPct(p.max_drawdown_pct, 2, false)} · Den ${fmtPct(m.worst_day_pct, 2, false)}`,
          cls: (p.max_drawdown_pct || 0) >= 10 ? 'neg' : '',
        },
        {
          label: 'Průměrný obchod',
          main: fmtUsd(p.avg_trade_usd, true),
          sub: `${fmtPct(p.avg_trade_pct, 2, true)} · ${fmtNum(p.avg_bars_all, 1)} h`,
          cls: clsSign(p.avg_trade_usd),
        },
      ];

      elKpis.innerHTML = cards
        .map((c) => `
          <div class="tvt-kpi">
            <div class="tvt-kpi-lbl">${esc(c.label)}</div>
            <div class="tvt-kpi-val ${c.cls}">${esc(c.main)}</div>
            <div class="tvt-kpi-sub ${c.cls}">${esc(c.sub)}</div>
          </div>
        `)
        .join('');
    }

    function destroyChart() {
      if (st.chartResizeObs) {
        st.chartResizeObs.disconnect();
        st.chartResizeObs = null;
      }
      if (st.chart) {
        st.chart.remove();
        st.chart = null;
      }
      st.chartSeries = { eq: null, bh: null, dd: null };
    }

    function renderTvChart(series, m, benchSym) {
      if (!elChartWrap) return;
      destroyChart();

      if (!series.length) {
        elChartWrap.innerHTML = '<div class="tvt-empty">Žádná data pro zvolené období.</div>';
        if (elChartLegend) elChartLegend.innerHTML = '';
        return;
      }
      elChartWrap.innerHTML = '';

      const LWC = window.LightweightCharts;
      if (!LWC || typeof LWC.createChart !== 'function') {
        elChartWrap.innerHTML = '<div class="tvt-empty">Knihovna grafu není načtena.</div>';
        return;
      }

      const isPct = st.unit === 'pct';
      const w = Math.max(elChartWrap.clientWidth || 720, 320);
      const h = elChartWrap.clientHeight || 300;

      const chart = LWC.createChart(elChartWrap, {
        width: w,
        height: h,
        layout: {
          background: { type: LWC.ColorType.Solid, color: '#131722' },
          textColor: '#868993',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", "Segoe UI", Roboto, sans-serif',
          fontSize: 11,
        },
        grid: {
          vertLines: { color: 'rgba(42, 46, 57, 0.35)' },
          horzLines: { color: 'rgba(42, 46, 57, 0.35)' },
        },
        rightPriceScale: {
          borderColor: '#2a2e39',
          scaleMargins: { top: 0.08, bottom: st.showDD ? 0.24 : 0.08 },
        },
        timeScale: {
          borderColor: '#2a2e39',
          timeVisible: false,
          secondsVisible: false,
          rightOffset: 3,
        },
        crosshair: {
          mode: LWC.CrosshairMode.Normal,
          vertLine: { color: 'rgba(134, 137, 147, 0.45)', labelBackgroundColor: '#2a2e39' },
          horzLine: { color: 'rgba(134, 137, 147, 0.45)', labelBackgroundColor: '#2a2e39' },
        },
        localization: {
          priceFormatter: (val) => (isPct ? `${val >= 0 ? '+' : ''}${val.toFixed(2)}%` : fmtUsd(val, true)),
        },
      });

      const eqData = series.map((pt) => ({ time: pt.t, value: isPct ? pt.pnl_pct : pt.pnl_usd }));
      const bhData = series.map((pt) => ({ time: pt.t, value: isPct ? pt.bh_pct : pt.bh_usd }));
      const ddData = series.map((pt) => ({
        time: pt.t,
        value: isPct ? pt.dd_pct : pt.dd_usd,
        color: 'rgba(242, 54, 69, 0.42)',
      }));

      // TradingView-style green-above-zero / red-below-zero equity baseline
      const eqSeries = chart.addSeries(LWC.BaselineSeries, {
        baseValue: { type: 'price', price: 0 },
        topLineColor: '#089981',
        topFillColor1: 'rgba(8, 153, 129, 0.24)',
        topFillColor2: 'rgba(8, 153, 129, 0.02)',
        bottomLineColor: '#f23645',
        bottomFillColor1: 'rgba(242, 54, 69, 0.02)',
        bottomFillColor2: 'rgba(242, 54, 69, 0.24)',
        lineWidth: 2,
        priceLineVisible: true,
        lastValueVisible: true,
      });
      eqSeries.setData(eqData);

      let bhSeries = null;
      if (st.showBH) {
        bhSeries = chart.addSeries(LWC.LineSeries, {
          color: '#787b86',
          lineWidth: 1.5,
          lineStyle: LWC.LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        bhSeries.setData(bhData);
      }

      let ddSeries = null;
      if (st.showDD) {
        ddSeries = chart.addSeries(LWC.HistogramSeries, {
          priceScaleId: 'dd_scale',
          base: 0,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        chart.priceScale('dd_scale').applyOptions({
          scaleMargins: { top: 0.78, bottom: 0.0 },
          borderVisible: false,
        });
        ddSeries.setData(ddData);
      }

      chart.timeScale().fitContent();
      st.chart = chart;
      st.chartSeries = { eq: eqSeries, bh: bhSeries, dd: ddSeries };

      // Fast lookup map for crosshair readout
      const byTime = new Map();
      series.forEach((pt) => byTime.set(pt.t, pt));

      function updateLegend(pt) {
        if (!elChartLegend || !pt) return;
        const eqTxt = isPct ? fmtPct(pt.pnl_pct, 2, true) : fmtUsd(pt.pnl_usd, true);
        const eqSub = isPct ? fmtUsd(pt.pnl_usd, true) : fmtPct(pt.pnl_pct, 2, true);
        const bhTxt = isPct ? fmtPct(pt.bh_pct, 2, true) : fmtUsd(pt.bh_usd, true);
        const ddTxt = isPct ? fmtPct(pt.dd_pct, 2, false) : fmtUsd(pt.dd_usd, false);
        elChartLegend.innerHTML = `
          <span class="tvt-leg-date">${esc(fmtDateDay(pt.t))}</span>
          <span class="tvt-leg-item"><i class="tvt-sw-eq"></i>Equity <strong class="${clsSign(pt.pnl_usd)}">${esc(eqTxt)}</strong> <span class="tvt-leg-muted">(${esc(eqSub)})</span></span>
          ${st.showBH ? `<span class="tvt-leg-item"><i class="tvt-sw-bh"></i>Buy &amp; Hold ${esc(benchSym)} <strong>${esc(bhTxt)}</strong></span>` : ''}
          ${st.showDD ? `<span class="tvt-leg-item"><i class="tvt-sw-dd"></i>Drawdown <strong class="${pt.dd_usd < -0.01 ? 'neg' : ''}">${esc(ddTxt)}</strong></span>` : ''}
        `;
      }

      updateLegend(series[series.length - 1]);
      chart.subscribeCrosshairMove((param) => {
        if (!param || !param.time) {
          updateLegend(series[series.length - 1]);
          return;
        }
        const pt = byTime.get(param.time);
        if (pt) updateLegend(pt);
      });

      if (window.ResizeObserver) {
        st.chartResizeObs = new ResizeObserver((entries) => {
          for (const ent of entries) {
            const cw = Math.floor(ent.contentRect.width);
            const ch = Math.floor(ent.contentRect.height);
            if (st.chart && cw > 40 && ch > 40) {
              st.chart.applyOptions({ width: cw, height: ch });
            }
          }
        });
        st.chartResizeObs.observe(elChartWrap);
      }
    }

    function renderYearlyTable(yearly) {
      if (!elYearly) return;
      if (!yearly.length) {
        elYearly.innerHTML = '<div class="an-empty">Žádná roční data.</div>';
        return;
      }
      elYearly.innerHTML = `<table class="an-table">
        <thead><tr><th>Rok</th><th class="num">Výnos %</th><th class="num">PnL ($)</th></tr></thead>
        <tbody>${yearly
          .map((y) => `<tr>
            <td class="num">${y.year}</td>
            <td class="num ${clsSign(y.ret_pct)}">${esc(fmtPct(y.ret_pct, 2, true))}</td>
            <td class="num ${clsSign(y.pnl_usd)}">${esc(fmtUsd(y.pnl_usd, true))}</td>
          </tr>`)
          .join('')}</tbody>
      </table>`;
    }

    function renderLegsTable(legContrib, perf) {
      if (!elLegs) return;
      const entries = Object.entries(legContrib);
      if (entries.length > 1) {
        if (elLegsHeading) elLegsHeading.textContent = 'Příspěvek strategií';
        elLegs.innerHTML = `<table class="an-table">
          <thead><tr><th>Strategie</th><th>Trh</th><th class="num">Obchodů</th><th class="num">Výnos %</th><th class="num">PnL ($)</th></tr></thead>
          <tbody>${entries
            .map(([, v]) => `<tr>
              <td>${esc(v.name)}</td>
              <td class="num">${esc(v.market)}</td>
              <td class="num">${nfInt.format(v.n_trades)}</td>
              <td class="num ${clsSign(v.ret_pct)}">${esc(fmtPct(v.ret_pct, 2, true))}</td>
              <td class="num ${clsSign(v.pnl_usd)}">${esc(fmtUsd(v.pnl_usd, true))}</td>
            </tr>`)
            .join('')}</tbody>
        </table>`;
      } else {
        if (elLegsHeading) elLegsHeading.textContent = 'Rozpad Long / Short';
        const l = perf.long || {};
        const s = perf.short || {};
        const rows = [
          { name: 'Long', n: l.total_closed_trades || 0, wr: l.percent_profitable || 0, pf: l.profit_factor || 0, pnl: l.net_profit_usd || 0 },
          { name: 'Short', n: s.total_closed_trades || 0, wr: s.percent_profitable || 0, pf: s.profit_factor || 0, pnl: s.net_profit_usd || 0 },
        ];
        elLegs.innerHTML = `<table class="an-table">
          <thead><tr><th>Směr</th><th class="num">Obchodů</th><th class="num">Úspěšnost</th><th class="num">PF</th><th class="num">PnL ($)</th></tr></thead>
          <tbody>${rows
            .map((r) => `<tr>
              <td>${r.name}</td>
              <td class="num">${nfInt.format(r.n)}</td>
              <td class="num">${esc(fmtPct(r.wr, 1, false))}</td>
              <td class="num">${esc(fmtNum(r.pf, 2))}</td>
              <td class="num ${clsSign(r.pnl)}">${esc(fmtUsd(r.pnl, true))}</td>
            </tr>`)
            .join('')}</tbody>
        </table>`;
      }
    }

    function cellPair(usd, pct, opts = {}) {
      const sign = opts.sign !== false;
      const cls = opts.neutral ? '' : (opts.forceCls || clsSign(usd));
      const uTxt = usd == null ? '—' : fmtUsd(usd, sign);
      const pTxt = pct == null ? '' : fmtPct(pct, opts.dec ?? 2, sign);
      return `<td class="num ${cls}">
        <div class="tvt-cell-main">${esc(uTxt)}</div>
        ${pTxt ? `<div class="tvt-cell-sub">${esc(pTxt)}</div>` : ''}
      </td>`;
    }

    function cellSingle(val, cls = '') {
      return `<td class="num ${cls}"><div class="tvt-cell-main">${esc(val)}</div></td>`;
    }

    function renderPerformanceSummary(perf, m) {
      if (!elSummaryTable) return;
      const A = perf.all || {};
      const L = perf.long || {};
      const S = perf.short || {};

      const rows = [
        { type: 'sec', title: 'Výnosnost a drawdown' },
        {
          label: 'Čistý zisk (Net Profit)',
          a: cellPair(A.net_profit_usd, A.net_profit_pct),
          l: cellPair(L.net_profit_usd, L.net_profit_pct),
          s: cellPair(S.net_profit_usd, S.net_profit_pct),
        },
        {
          label: 'Hrubý zisk (Gross Profit)',
          a: cellPair(A.gross_profit_usd, A.gross_profit_pct, { sign: false, forceCls: 'pos' }),
          l: cellPair(L.gross_profit_usd, L.gross_profit_pct, { sign: false, forceCls: 'pos' }),
          s: cellPair(S.gross_profit_usd, S.gross_profit_pct, { sign: false, forceCls: 'pos' }),
        },
        {
          label: 'Hrubá ztráta (Gross Loss)',
          a: cellPair(A.gross_loss_usd, A.gross_loss_pct, { sign: false, forceCls: 'neg' }),
          l: cellPair(L.gross_loss_usd, L.gross_loss_pct, { sign: false, forceCls: 'neg' }),
          s: cellPair(S.gross_loss_usd, S.gross_loss_pct, { sign: false, forceCls: 'neg' }),
        },
        {
          label: 'Výnos Buy & Hold',
          a: cellPair(A.buy_hold_return_usd, A.buy_hold_return_pct),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        {
          label: 'Max. Run-up',
          a: cellPair(A.max_runup_usd, A.max_runup_pct, { sign: false, neutral: true }),
          l: cellPair(L.max_runup_usd, L.max_runup_pct, { sign: false, neutral: true }),
          s: cellPair(S.max_runup_usd, S.max_runup_pct, { sign: false, neutral: true }),
        },
        {
          label: 'Max. Drawdown',
          a: cellPair(-(A.max_drawdown_usd || 0), -(A.max_drawdown_pct || 0), { sign: false, forceCls: (A.max_drawdown_pct || 0) >= 10 ? 'neg' : '' }),
          l: cellPair(-(L.max_drawdown_usd || 0), -(L.max_drawdown_pct || 0), { sign: false, neutral: true }),
          s: cellPair(-(S.max_drawdown_usd || 0), -(S.max_drawdown_pct || 0), { sign: false, neutral: true }),
        },
        {
          label: 'Zaplacené poplatky a spread',
          a: cellSingle(fmtUsd(A.commission_paid_usd, false)),
          l: cellSingle(fmtUsd(L.commission_paid_usd, false)),
          s: cellSingle(fmtUsd(S.commission_paid_usd, false)),
        },
        { type: 'sec', title: 'Poměrové ukazatele' },
        {
          label: 'Sharpe Ratio (rf 2 %)',
          a: cellSingle(fmtNum(A.sharpe_ratio, 3), clsSign(A.sharpe_ratio)),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        {
          label: 'Sortino Ratio (rf 2 %)',
          a: cellSingle(fmtNum(A.sortino_ratio, 3), clsSign(A.sortino_ratio)),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        {
          label: 'Profit Factor',
          a: cellSingle(fmtNum(A.profit_factor, 3), (A.profit_factor || 0) >= 1 ? 'pos' : 'neg'),
          l: cellSingle(fmtNum(L.profit_factor, 3), (L.profit_factor || 0) >= 1 ? 'pos' : 'neg'),
          s: cellSingle(fmtNum(S.profit_factor, 3), (S.profit_factor || 0) >= 1 ? 'pos' : 'neg'),
        },
        {
          label: 'CAGR (roční složený výnos)',
          a: cellSingle(fmtPct(m.cagr_pct, 2, true), clsSign(m.cagr_pct)),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        { type: 'sec', title: 'Statistika obchodů' },
        {
          label: 'Celkem uzavřených obchodů',
          a: cellSingle(nfInt.format(A.total_closed_trades || 0)),
          l: cellSingle(nfInt.format(L.total_closed_trades || 0)),
          s: cellSingle(nfInt.format(S.total_closed_trades || 0)),
        },
        {
          label: 'Výherní obchody',
          a: cellSingle(nfInt.format(A.winning_trades || 0), 'pos'),
          l: cellSingle(nfInt.format(L.winning_trades || 0), 'pos'),
          s: cellSingle(nfInt.format(S.winning_trades || 0), 'pos'),
        },
        {
          label: 'Ztrátové obchody',
          a: cellSingle(nfInt.format(A.losing_trades || 0), 'neg'),
          l: cellSingle(nfInt.format(L.losing_trades || 0), 'neg'),
          s: cellSingle(nfInt.format(S.losing_trades || 0), 'neg'),
        },
        {
          label: 'Úspěšnost (Percent Profitable)',
          a: cellSingle(fmtPct(A.percent_profitable, 2, false)),
          l: cellSingle(fmtPct(L.percent_profitable, 2, false)),
          s: cellSingle(fmtPct(S.percent_profitable, 2, false)),
        },
        {
          label: 'Průměrný obchod (Avg Trade)',
          a: cellPair(A.avg_trade_usd, A.avg_trade_pct),
          l: cellPair(L.avg_trade_usd, L.avg_trade_pct),
          s: cellPair(S.avg_trade_usd, S.avg_trade_pct),
        },
        {
          label: 'Průměrná výhra (Avg Winning Trade)',
          a: cellPair(A.avg_win_usd, A.avg_win_pct, { sign: false, forceCls: 'pos' }),
          l: cellPair(L.avg_win_usd, L.avg_win_pct, { sign: false, forceCls: 'pos' }),
          s: cellPair(S.avg_win_usd, S.avg_win_pct, { sign: false, forceCls: 'pos' }),
        },
        {
          label: 'Průměrná ztráta (Avg Losing Trade)',
          a: cellPair(A.avg_loss_usd, A.avg_loss_pct, { sign: false, forceCls: 'neg' }),
          l: cellPair(L.avg_loss_usd, L.avg_loss_pct, { sign: false, forceCls: 'neg' }),
          s: cellPair(S.avg_loss_usd, S.avg_loss_pct, { sign: false, forceCls: 'neg' }),
        },
        {
          label: 'Poměr prům. výhry / ztráty',
          a: cellSingle(fmtNum(A.ratio_avg_win_loss, 3)),
          l: cellSingle(fmtNum(L.ratio_avg_win_loss, 3)),
          s: cellSingle(fmtNum(S.ratio_avg_win_loss, 3)),
        },
        {
          label: 'Největší výherní obchod',
          a: cellPair(A.largest_win_usd, A.largest_win_pct, { sign: false, forceCls: 'pos' }),
          l: cellPair(L.largest_win_usd, L.largest_win_pct, { sign: false, forceCls: 'pos' }),
          s: cellPair(S.largest_win_usd, S.largest_win_pct, { sign: false, forceCls: 'pos' }),
        },
        {
          label: 'Největší ztrátový obchod',
          a: cellPair(A.largest_loss_usd, A.largest_loss_pct, { sign: false, forceCls: 'neg' }),
          l: cellPair(L.largest_loss_usd, L.largest_loss_pct, { sign: false, forceCls: 'neg' }),
          s: cellPair(S.largest_loss_usd, S.largest_loss_pct, { sign: false, forceCls: 'neg' }),
        },
        {
          label: 'Průměrný počet 1h svíček v obchodě',
          a: cellSingle(fmtNum(A.avg_bars_all, 1)),
          l: cellSingle(fmtNum(L.avg_bars_all, 1)),
          s: cellSingle(fmtNum(S.avg_bars_all, 1)),
        },
        {
          label: 'Průměrně svíček ve výhrách / ztrátách',
          a: cellSingle(`${fmtNum(A.avg_bars_win, 1)} / ${fmtNum(A.avg_bars_loss, 1)}`),
          l: cellSingle(`${fmtNum(L.avg_bars_win, 1)} / ${fmtNum(L.avg_bars_loss, 1)}`),
          s: cellSingle(`${fmtNum(S.avg_bars_win, 1)} / ${fmtNum(S.avg_bars_loss, 1)}`),
        },
        {
          label: 'Max. série výher / ztrát',
          a: cellSingle(`${A.max_consec_wins || 0} / ${A.max_consec_losses || 0}`),
          l: cellSingle(`${L.max_consec_wins || 0} / ${L.max_consec_losses || 0}`),
          s: cellSingle(`${S.max_consec_wins || 0} / ${S.max_consec_losses || 0}`),
        },
        { type: 'sec', title: 'FTMO Funded limity' },
        {
          label: 'Max. celkový DD (limit 10 %)',
          a: cellSingle(fmtPct(m.max_dd_pct, 2, false), m.breach_bmax ? 'neg' : 'pos'),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        {
          label: 'Nejhorší denní ztráta (limit 5 %)',
          a: cellSingle(fmtPct(m.worst_day_pct, 2, false), m.breach_dll ? 'neg' : 'pos'),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
        {
          label: 'Zásahy DD Governor / DLL blok dny',
          a: cellSingle(`${m.n_shield_events || 0} / ${m.n_dll_block_days || 0} dnů`),
          l: cellSingle('—'),
          s: cellSingle('—'),
        },
      ];

      elSummaryTable.innerHTML = `<table class="tvt-perf-table">
        <thead>
          <tr>
            <th>Metrika</th>
            <th class="num">Vše</th>
            <th class="num">Long</th>
            <th class="num">Short</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              if (r.type === 'sec') {
                return `<tr class="tvt-sec-row"><td colspan="4">${esc(r.title)}</td></tr>`;
              }
              return `<tr><td>${esc(r.label)}</td>${r.a}${r.l}${r.s}</tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
    }

    function populateSymbolFilter(trades) {
      if (!elTrSym) return;
      const syms = Array.from(new Set(trades.map((t) => t.symbol))).sort();
      const prev = elTrSym.value;
      elTrSym.innerHTML = `<option value="all">Trh: Vše (${syms.length})</option>` +
        syms.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
      if (syms.includes(prev)) elTrSym.value = prev;
    }

    function getFilteredTrades() {
      const list = st.lastResult?.prop_metrics?.tv_report?.trades_list || [];
      const side = elTrSide?.value || 'all';
      const res = elTrRes?.value || 'all';
      const sym = elTrSym?.value || 'all';
      const sort = elTrSort?.value || 'desc';

      const filtered = list.filter((tr) => {
        if (side !== 'all' && tr.side !== side) return false;
        if (sym !== 'all' && tr.symbol !== sym) return false;
        if (res === 'win' && tr.pnl_usd <= 0) return false;
        if (res === 'loss' && tr.pnl_usd >= 0) return false;
        return true;
      });

      const sorted = filtered.slice();
      if (sort === 'desc') sorted.sort((a, b) => b.no - a.no);
      else if (sort === 'asc') sorted.sort((a, b) => a.no - b.no);
      else if (sort === 'pnl_desc') sorted.sort((a, b) => b.pnl_usd - a.pnl_usd);
      else if (sort === 'pnl_asc') sorted.sort((a, b) => a.pnl_usd - b.pnl_usd);
      return sorted;
    }

    function renderTradesTable() {
      if (!elTradesTable) return;
      const rows = getFilteredTrades();
      if (!rows.length) {
        elTradesTable.innerHTML = '<div class="tvt-empty">Žádné obchody neodpovídají filtru.</div>';
        if (elTrShowing) elTrShowing.textContent = '0 obchodů';
        return;
      }

      const shown = rows.slice(0, st.tradesLimit);
      if (elTrShowing) {
        elTrShowing.textContent = `Zobrazeno ${nfInt.format(shown.length)} z ${nfInt.format(rows.length)}`;
      }

      const bodyHtml = shown
        .map((tr) => {
          const pnlCls = clsSign(tr.pnl_usd);
          const cumCls = clsSign(tr.cum_pnl_usd);
          const sideCls = tr.side === 'LONG' ? 'pos' : 'neg';
          const exitDate = tr.exit_t ? fmtDateTime(tr.exit_t) : 'Otevřeno';
          const exitPx = tr.exit_px != null ? fmtPrice(tr.exit_px) : '—';
          const ruUsd = tr.runup_usd != null ? fmtUsd(tr.runup_usd, false) : '—';
          const ruPct = tr.runup_pct != null ? fmtPct(tr.runup_pct, 2, false) : '';
          const ddUsd = tr.drawdown_usd != null ? fmtUsd(tr.drawdown_usd, false) : '—';
          const ddPct = tr.drawdown_pct != null ? fmtPct(tr.drawdown_pct, 2, false) : '';

          return `<tr class="tvt-trade-row" data-trade-id="${esc(tr.id)}" data-symbol="${esc(tr.symbol)}" tabindex="0" title="Kliknutím zobrazíš obchod v grafu">
            <td class="num tvt-tr-no">${tr.no}</td>
            <td>
              <div class="tvt-tr-pair">
                <span class="tvt-tr-sym">${esc(tr.symbol)}</span>
                <span class="tvt-tr-side ${sideCls}">${esc(tr.side)}</span>
              </div>
              <div class="tvt-cell-sub">${esc(tr.strategy || '')}</div>
            </td>
            <td>
              <div class="tvt-cell-main">Vstup · ${esc(tr.entry_signal)}</div>
              <div class="tvt-cell-sub">Výstup · ${esc(tr.exit_signal)}</div>
            </td>
            <td class="num">
              <div class="tvt-cell-main">${esc(fmtDateTime(tr.entry_t))}</div>
              <div class="tvt-cell-sub">${esc(exitDate)}</div>
            </td>
            <td class="num">
              <div class="tvt-cell-main">${esc(fmtPrice(tr.entry_px))}</div>
              <div class="tvt-cell-sub">${esc(exitPx)}</div>
            </td>
            <td class="num">
              <div class="tvt-cell-main">${esc(fmtUsd(tr.notional, false))}</div>
              <div class="tvt-cell-sub">${esc(fmtNum(tr.hold_h, 1))} h</div>
            </td>
            <td class="num ${pnlCls}">
              <div class="tvt-cell-main">${esc(fmtUsd(tr.pnl_usd, true))}</div>
              <div class="tvt-cell-sub">${esc(fmtPct(tr.pnl_acct_pct, 2, true))}</div>
            </td>
            <td class="num ${cumCls}">
              <div class="tvt-cell-main">${esc(fmtUsd(tr.cum_pnl_usd, true))}</div>
              <div class="tvt-cell-sub">${esc(fmtPct(tr.cum_pnl_pct, 2, true))}</div>
            </td>
            <td class="num">
              <div class="tvt-cell-main">${esc(ruUsd)}</div>
              <div class="tvt-cell-sub">${esc(ruPct)}</div>
            </td>
            <td class="num">
              <div class="tvt-cell-main">${esc(ddUsd)}</div>
              <div class="tvt-cell-sub">${esc(ddPct)}</div>
            </td>
          </tr>`;
        })
        .join('');

      const moreBtn = rows.length > shown.length
        ? `<div class="tvt-more-wrap"><button id="tvt-load-more" type="button" class="btn-outline tvt-btn">Načíst dalších 150 (zbývá ${nfInt.format(rows.length - shown.length)})</button></div>`
        : '';

      elTradesTable.innerHTML = `<table class="tvt-trades-table">
        <thead>
          <tr>
            <th class="num">#</th>
            <th>Trh / Typ</th>
            <th>Signál</th>
            <th class="num">Datum a čas (UTC)</th>
            <th class="num">Cena</th>
            <th class="num">Pozice / Doba</th>
            <th class="num">Čistý zisk</th>
            <th class="num">Kumul. zisk</th>
            <th class="num">Run-up</th>
            <th class="num">Drawdown</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>${moreBtn}`;

      elTradesTable.querySelectorAll('.tvt-trade-row').forEach((trEl) => {
        const openRow = () => {
          if (!st.lastResult?.descriptor) return;
          onInspectAccount(st.lastResult.descriptor, trEl.dataset.symbol, trEl.dataset.tradeId);
        };
        trEl.addEventListener('click', openRow);
        trEl.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            openRow();
          }
        });
      });

      const loadMoreEl = $('tvt-load-more');
      if (loadMoreEl) {
        loadMoreEl.addEventListener('click', () => {
          st.tradesLimit += 150;
          renderTradesTable();
        });
      }
    }

    function exportTradesCsv() {
      const rows = getFilteredTrades();
      if (!rows.length) return;
      const cols = [
        'no', 'symbol', 'strategy', 'side', 'status',
        'entry_utc', 'exit_utc', 'entry_px', 'exit_px',
        'entry_signal', 'exit_signal', 'notional', 'hold_h',
        'pnl_usd', 'pnl_acct_pct', 'cum_pnl_usd', 'cum_pnl_pct',
        'runup_usd', 'drawdown_usd', 'fees_usd',
      ];
      const csvEscape = (v) => {
        const s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [cols.join(',')];
      rows.forEach((tr) => {
        const vals = [
          tr.no, tr.symbol, tr.strategy, tr.side, tr.status,
          new Date(tr.entry_t * 1000).toISOString(),
          tr.exit_t ? new Date(tr.exit_t * 1000).toISOString() : '',
          tr.entry_px, tr.exit_px ?? '',
          tr.entry_signal, tr.exit_signal, tr.notional, tr.hold_h,
          tr.pnl_usd, tr.pnl_acct_pct, tr.cum_pnl_usd, tr.cum_pnl_pct,
          tr.runup_usd ?? '', tr.drawdown_usd ?? '', tr.fees_usd,
        ];
        lines.push(vals.map(csvEscape).join(','));
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `strategy_tester_${elTarget.value}_${elDateStart?.value || 'start'}_${elDateEnd?.value || 'end'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function renderProperties(m, dr, req) {
      if (!elPropertiesTable) return;
      const rows = [
        { k: 'Cíl testu', v: m.target || req?.target || '—' },
        { k: 'Skutečný rozsah dat', v: `${dr.actual_start || '—'} → ${dr.actual_end || '—'} (${nfInt.format(dr.n_days || 0)} obchodních dnů)` },
        { k: 'Požadovaný rozsah', v: req?.start_date || req?.end_date ? `${req.start_date || 'začátek'} → ${req.end_date || 'konec'}` : (req?.range_mode || '—').toUpperCase() },
        { k: 'Datový zdroj', v: dr.load_mode || m.range_mode || '—' },
        { k: 'Počáteční kapitál', v: fmtUsd(m.initial, false) },
        { k: 'Konečná equity', v: fmtUsd(m.final_equity, false) },
        { k: 'Risk Scale', v: `${fmtNum(req?.scale ?? 0.85, 2)}×` },
        { k: 'Násobitele nákladů (spread + slip + swap)', v: `${fmtNum(req?.cost_mult ?? 1.0, 1)}×` },
        { k: 'Sdílený DD Governor', v: req?.dd_governor ? 'Zapnuto (≥3.5 % → 0.5×, obnova ≤0.875 %)' : 'Vypnuto' },
        { k: 'Denní DLL brzda', v: req?.dll_brake ? `Zapnuto (blok ${(req.dll_brake * 100).toFixed(1)} %, nouzové zavření 3.0 %)` : 'Vypnuto' },
        { k: 'Max. párová korelace nohou', v: fmtNum(m.max_corr, 3) },
        { k: 'Benchmark Buy & Hold', v: dr.benchmark_symbol || 'SP500' },
      ];
      elPropertiesTable.innerHTML = `<table class="tvt-perf-table">
        <thead><tr><th>Vlastnost</th><th class="num">Hodnota</th></tr></thead>
        <tbody>${rows
          .map((r) => `<tr><td>${esc(r.k)}</td><td class="num"><div class="tvt-cell-main">${esc(r.v)}</div></td></tr>`)
          .join('')}</tbody>
      </table>`;
    }

    // ---- Events ----
    elTarget.addEventListener('change', () => {
      renderParamsUI();
      if (elRange && elRange.value !== 'custom') {
        applyRangePresetToDates(elRange.value);
      }
      runBacktest();
    });

    if (elRange) {
      elRange.addEventListener('change', () => {
        if (elRange.value !== 'custom') {
          applyRangePresetToDates(elRange.value);
          runBacktest();
        } else {
          setActiveChip('');
          elDateStart?.focus();
        }
      });
    }

    const onManualDateChange = () => {
      if (elRange) elRange.value = 'custom';
      setActiveChip('');
    };
    elDateStart?.addEventListener('change', onManualDateChange);
    elDateEnd?.addEventListener('change', onManualDateChange);
    elDateStart?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runBacktest(); });
    elDateEnd?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runBacktest(); });

    document.querySelectorAll('.tvt-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset;
        if (['oos', 'full', 'all'].includes(key) && elRange) {
          elRange.value = key;
        }
        applyRangePresetToDates(key);
        runBacktest();
      });
    });

    elRunBtn.addEventListener('click', runBacktest);

    if (elResetBtn) {
      elResetBtn.addEventListener('click', () => {
        renderParamsUI();
        if (elInitial) elInitial.value = '100000';
        if (elCost) elCost.value = '1.0';
      });
    }

    if (elSettingsToggle && elSettingsDrawer) {
      elSettingsToggle.addEventListener('click', () => {
        const open = elSettingsDrawer.classList.toggle('hidden') === false;
        elSettingsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        elSettingsToggle.classList.toggle('is-active', open);
      });
    }

    if (elInspectBtn) {
      elInspectBtn.addEventListener('click', () => {
        if (!st.lastResult?.descriptor) return;
        const target = elTarget.value;
        const sym = st.meta?.strategies?.[target]?.market || null;
        onInspectAccount(st.lastResult.descriptor, sym, null);
      });
    }

    document.querySelectorAll('.tvt-tab').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tvtab));
    });

    document.querySelectorAll('.tvt-unit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.unit;
        if (u === st.unit) return;
        st.unit = u;
        document.querySelectorAll('.tvt-unit-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.unit === u));
        if (st.lastResult) {
          const tv = st.lastResult.prop_metrics?.tv_report || {};
          renderTvChart(tv.chart_series || [], st.lastResult.prop_metrics || {}, tv.date_range?.benchmark_symbol || 'SP500');
        }
      });
    });

    elChkBH?.addEventListener('change', () => {
      st.showBH = Boolean(elChkBH.checked);
      if (st.lastResult) {
        const tv = st.lastResult.prop_metrics?.tv_report || {};
        renderTvChart(tv.chart_series || [], st.lastResult.prop_metrics || {}, tv.date_range?.benchmark_symbol || 'SP500');
      }
    });

    elChkDD?.addEventListener('change', () => {
      st.showDD = Boolean(elChkDD.checked);
      if (st.lastResult) {
        const tv = st.lastResult.prop_metrics?.tv_report || {};
        renderTvChart(tv.chart_series || [], st.lastResult.prop_metrics || {}, tv.date_range?.benchmark_symbol || 'SP500');
      }
    });

    [elTrSide, elTrRes, elTrSym, elTrSort].forEach((sel) => {
      sel?.addEventListener('change', () => {
        st.tradesLimit = 150;
        renderTradesTable();
      });
    });

    elExportCsv?.addEventListener('click', exportTradesCsv);

    loadMeta();
    return {
      runBacktest,
      onShow: () => {
        if (Api && Api.isStaticMode && Api.isStaticMode()) return;
        if (!st.hasRunOnce && !st.running) {
          runBacktest();
        } else if (st.chart && elChartWrap && st.activeTab === 'overview') {
          requestAnimationFrame(() => {
            const w = elChartWrap.clientWidth;
            const h = elChartWrap.clientHeight || 300;
            if (w > 20 && h > 20) st.chart.applyOptions({ width: w, height: h });
          });
        }
      },
    };
  }

  window.JournalTester = { init };
})();
