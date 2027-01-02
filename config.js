/* config.js — Konfigurace vzhledu a market-data zdroje pro PORT4 Funded Terminal */
window.JOURNAL_CONFIG = {
  // Nazev v zahlavi a na zamcene obrazovce
  TITLE: 'PORT4 Funded Terminal',

  // Vychozi symbol, stitek a timeframe v horni liste
  DEFAULT_SYMBOL: 'XAUUSD',
  DEFAULT_TAG: 'CFD · 1h',
  DEFAULT_TF: '1h',
  DEFAULT_SYMBOLS: ['XAUUSD', 'JPN225', 'SP500', 'ETHUSD', 'BTCUSD'],
  BENCHMARK_LABEL: 'SP500',

  // Zdroj zivych svickovych dat a cen primo v prohlizeci:
  //   'auto'            -> localhost pouzije local_proxy (/api/market/*), GitHub Pages pouzije
  //                        sifrovany staticky balik + zivy Binance public mirror pro ETHUSD/BTCUSD
  //   'local_proxy'     -> lokalni server (/api/market/*)
  //   'static_bundle'   -> pouze sifrovane baliky + Binance data-api.binance.vision pro ETHUSD/BTCUSD
  //   'binance_futures' -> https://fapi.binance.com (USDT-M perpetuals)
  //   'binance_spot'    -> https://data-api.binance.vision (Spot pary)
  //   'none'            -> bez ziveho API (jen data ze zasifrovaneho baliku)
  MARKET_DATA_PROVIDER: 'auto',

  // Volitelne vlastni proxy URL (nech null pro vychozi)
  MARKET_API_BASE: null,
};
