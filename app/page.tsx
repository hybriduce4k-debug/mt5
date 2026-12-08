"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTerminal } from "@/store/useTerminal";
import { service } from "@/services";
import { MenuBar, TitleBar, Toolbar } from "./components/TerminalChrome";
import { TIMEFRAMES } from "@/types";
import type { Candle, Deal, OrderRequest, PendingOrder, PendingType, Position, SymbolInfo, Tick, Timeframe } from "@/types";
import type { PaperBotSettings } from "@/store/paperBotStrategy";

const menus = {
  File: ["New Chart ›", "Open Deleted ›", "Profiles ›", "—", "Close                     Ctrl+F4", "Save                       Ctrl+S", "Save as Picture", "Open Data Folder", "—", "Print", "Print Preview", "—", "Open an Account", "Login to Trade Account", "Exit"],
  View: ["Languages ›", "Color Themes ›", "—", "Toolbars ›", "✓  Status Bar", "✓  Charts Bar", "—", "Symbols      Ctrl+U", "Market Watch Ctrl+M", "Data Window  Ctrl+D", "Navigator    Ctrl+N", "Toolbox      Ctrl+T", "Strategy Tester Ctrl+R", "—", "Fullscreen F11"],
  Insert: ["Indicators ›", "Objects ›", "—", "Lines ›", "Channels ›", "Gann ›", "Fibonacci ›", "Elliott Wave ›", "Shapes ›", "Arrows ›", "—", "Text", "Text Label"],
  Charts: ["Depth Of Market Alt+B", "Indicator List Ctrl+I", "Objects ›", "—", "Bar Chart Alt+1", "Candlesticks Alt+2", "Line Chart Alt+3", "—", "Timeframes ›", "Templates ›", "—", "Grid Ctrl+G", "Auto Scroll", "Chart Shift", "Volumes Ctrl+K", "—", "Zoom In +", "Zoom Out -", "Properties F8"],
  Tools: ["New Order F9", "Paper Bot Inputs...", "—", "Strategy Tester Agents Manager F6", "MetaQuotes Language Editor F4", "Task Manager F2", "Global Variables F3", "—", "MQL5 Market", "MQL5 Signals", "Options Ctrl+O"],
  Window: ["Tile Windows Alt+R", "—", "Cascade", "Tile Horizontally", "Tile Vertically", "Arrange Icons", "Reset to Default", "—", "Resolution ›", "—", "✓  1 EURUSD,H1", "   2 USDCHF,H1", "   3 GBPUSD,H1", "   4 USDJPY,H1"],
  Help: ["Help Topics F1", "What is New", "MQL5 Telegram Channel", "Video Guides ›", "—", "MQL5 Web Trader", "MQL5 Documentation", "MQL5 AlgoBook", "MQL5 Articles", "MQL5 Code Base", "MQL5 Market", "MQL5 Quotes", "MQL5 Forum", "—", "MetaTrader 5 Mobile ›", "Check For Updates ›", "About"],
} as const;

type MenuName = keyof typeof menus;
type IndicatorName = "CCI" | "MACD";
type ToolboxTab = "Trade" | "Exposure" | "History" | "News" | "Mailbox" | "Calendar" | "Company" | "Alerts" | "Articles" | "Code Base" | "Experts" | "Journal";
type MarketTab = "Symbols" | "Details" | "Trading" | "Ticks";
type NavigatorTab = "Common" | "Favorites" | "Chats";
type Dialog = "order" | "chart" | "indicator" | "bot-inputs" | "bot-attach" | null;
type ChartType = "candles" | "bars" | "line";
type PaperBotAttachment = { symbol: string; timeframe: Timeframe; allowAlgoTrading: boolean };

const initialCharts = ["EURUSD", "GBPUSD", "USDCHF", "USDJPY"];
const initialTabOrder = ["EURUSD", "USDCHF", "GBPUSD", "USDJPY"];
const chartFixtures: Record<string, {
  start: number;
  interval: number;
  min: number;
  max: number;
  noise: number;
  anchors: [number, number][];
}> = {
  EURUSD: {
    start: Date.UTC(2024, 7, 20, 0, 35), interval: 5 * 60_000, min: 1.08234, max: 1.09084, noise: 0.00038,
    anchors: [[0, 1.0845], [0.08, 1.0892], [0.16, 1.0861], [0.25, 1.0852], [0.34, 1.0864], [0.42, 1.0848], [0.5, 1.08245], [0.58, 1.0853], [0.67, 1.0862], [0.76, 1.0857], [0.84, 1.0871], [0.92, 1.0892], [0.96, 1.0884], [1, 1.0848]],
  },
  GBPUSD: {
    start: 0, interval: 60 * 60_000, min: 1.26796, max: 1.27767, noise: 0.00038,
    anchors: [[0, 1.2728], [0.1, 1.2751], [0.16, 1.2772], [0.22, 1.2757], [0.3, 1.2731], [0.4, 1.2736], [0.48, 1.2732], [0.55, 1.26825], [0.61, 1.2706], [0.68, 1.2738], [0.76, 1.27325], [0.81, 1.2728], [0.87, 1.2761], [0.92, 1.2771], [0.96, 1.274], [1, 1.2728]],
  },
  USDCHF: {
    start: Date.UTC(2024, 7, 12, 0), interval: 60 * 60_000, min: 0.84010, max: 0.84617, noise: 0.00028,
    anchors: [[0, 0.8422], [0.08, 0.8451], [0.15, 0.8459], [0.22, 0.8435], [0.3, 0.843], [0.38, 0.8438], [0.46, 0.8427], [0.51, 0.8402], [0.59, 0.8429], [0.68, 0.8437], [0.77, 0.8431], [0.84, 0.8445], [0.91, 0.8459], [0.96, 0.845], [1, 0.8434]],
  },
  USDJPY: {
    start: 0, interval: 60 * 60_000, min: 148.842, max: 149.692, noise: 0.035,
    anchors: [[0, 149.28], [0.1, 149.48], [0.16, 149.68], [0.22, 149.55], [0.3, 149.34], [0.4, 149.39], [0.48, 149.37], [0.55, 148.86], [0.61, 149.08], [0.68, 149.42], [0.76, 149.4], [0.81, 149.32], [0.87, 149.58], [0.92, 149.68], [0.96, 149.49], [1, 149.46]],
  },
};
const layoutStorageKey = "mt5-terminal-layout-v3";
const toolboxTabs: ToolboxTab[] = ["News", "Mailbox", "Calendar", "Alerts", "Articles", "Code Base", "Experts", "Journal", "Company", "Trade", "Exposure", "History"];
const orderTypes: OrderRequest["type"][] = ["buy", "sell", "buy limit", "sell limit", "buy stop", "sell stop"];

function defaultToolboxHeight(viewportHeight: number) {
  return Math.max(200, Math.min(325, Math.round(viewportHeight * 0.4 - 107)));
}

function defaultMarketHeight(viewportHeight: number, toolboxHeight = defaultToolboxHeight(viewportHeight)) {
  return Math.max(160, Math.min(485, Math.round(viewportHeight * 0.45), viewportHeight - 112 - toolboxHeight - 100));
}

const startupLogs = [
  ["2026.12.01 16:40:19.325", "Terminal", "MetaTrader 5 x64 build 6333 started for MetaQuotes Ltd."],
  ["2026.12.01 16:40:19.326", "Terminal", "Windows 11 build 26200, 12 x Intel Core 7 150U, AVX2, 3 / 15 Gb memory, 59 / 225 Gb disk, touchable, UAC, GMT+3"],
  ["2026.12.01 16:40:19.326", "Terminal", "C:\\Users\\neith\\AppData\\Roaming\\MetaQuotes\\Terminal\\DE08209F77C8CF37AD8BF550E51FF075"],
  ["2026.12.01 16:40:19.328", "MCP", "started on 127.0.0.1:22346"],
  ["2026.12.07 09:47:31.309", "LiveUpdate", "new version build 6380 (IDE: 6380, Tester: 6380) is available"],
  ["2026.12.07 09:48:46.292", "LiveUpdate", "'mt5clw64' downloaded (62061 kb)"],
  ["2026.12.07 09:48:46.292", "LiveUpdate", "'mt5clw64' downloaded (30232 kb)"],
  ["2026.12.07 09:48:51.715", "LiveUpdate", "'mt5clwts64' downloaded (11693 kb)"],
];

function isPendingOrder(type: OrderRequest["type"]): type is PendingType {
  return type === "buy limit" || type === "sell limit" || type === "buy stop" || type === "sell stop";
}

function instrumentName(name: string) {
  const names: Record<string, string> = {
    EURUSD: "Euro vs US Dollar",
    GBPUSD: "Pound Sterling vs US Dollar",
    USDCHF: "US Dollar vs Swiss Franc",
    USDJPY: "US Dollar vs Yen",
    USDCNH: "US Dollar vs Chinese Yuan",
    AUDUSD: "Australian Dollar vs US Dollar",
    NZDUSD: "New Zealand Dollar vs US Dollar",
    USDCAD: "US Dollar vs Canadian Dollar",
    USDSEK: "US Dollar vs Swedish Krona",
    SP500m: "S&P 500 Index",
    AMD: "Advanced Micro Devices",
    MSFT: "Microsoft Corporation",
    INTC: "Intel Corporation",
    XAUUSD: "Gold vs US Dollar",
    BTCUSD: "Bitcoin vs US Dollar",
    US30: "Dow Jones 30",
  };
  return names[name] ?? name;
}

function formatPrice(value: number, digits = 5) {
  return value.toFixed(digits);
}

function formatTime(value: number) {
  return new Date(value).toISOString().replace("T", " ").slice(0, 19);
}

function formatChartTime(value: number, first: boolean) {
  const date = new Date(value);
  const day = date.getUTCDate();
  const month = date.toLocaleString("en", { month: "short", timeZone: "UTC" });
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return first ? `${day} ${month} ${date.getUTCFullYear()}` : `${day} ${month} ${hour}:${minute}`;
}

function seedCandles(name: string, timeframe: Timeframe): Candle[] {
  const fixture = chartFixtures[name];
  const length = name === "USDJPY" || name === "GBPUSD" ? 72 : name === "USDCHF" ? 160 : name === "EURUSD" ? 160 : 180;
  const interval = timeframe === "M5" ? 5 * 60_000 : 60 * 60_000;
  const start = fixture?.start ?? Date.UTC(2024, 7, 1);
  const scale = name === "USDJPY" ? 0.035 : name === "EURUSD" ? 0.0007 : name === "GBPUSD" ? 0.0008 : name === "USDCHF" ? 0.0005 : 0.001;
  const anchors = fixture?.anchors ?? [[0, 1], [0.25, 1 + scale], [0.5, 1 - scale], [0.75, 1 + scale / 2], [1, 1]];
  let state = [...name].reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0, 0x5eed1234);
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  let previousClose = anchors[0][1];
  return Array.from({ length }, (_, index) => {
    const progress = index / (length - 1);
    let segment = 0;
    while (segment < anchors.length - 2 && progress > anchors[segment + 1][0]) segment++;
    const [startAt, startPrice] = anchors[segment];
    const [endAt, endPrice] = anchors[segment + 1];
    const trend = startPrice + (endPrice - startPrice) * ((progress - startAt) / (endAt - startAt));
    const noise = fixture?.noise ?? scale * 0.3;
    const close = index === length - 1 && name === "USDJPY"
      ? 149.460
      : trend + (random() - 0.5) * noise * 2;
    const open = previousClose;
    const high = Math.max(open, close) + random() * noise * 0.55;
    const low = Math.min(open, close) - random() * noise * 0.55;
    previousClose = close;
    return { t: start + index * (fixture?.interval ?? interval), o: open, h: high, l: low, c: close };
  });
}

function Chart({ name, timeframe, indicator, chartType, zoom, grid, onActivate }: {
  name: string;
  timeframe: Timeframe;
  indicator?: IndicatorName;
  chartType: ChartType;
  zoom: number;
  grid: boolean;
  onActivate(): void;
}) {
  const referenceChart = name === "GBPUSD" || name === "USDJPY";
  const displayType = referenceChart ? "line" : chartType;
  const displayZoom = referenceChart ? 600 : zoom;
  const fixture = chartFixtures[name];
  const data = seedCandles(name, timeframe).slice(-displayZoom);
  const lows = data.map(candle => candle.l).sort((a, b) => a - b);
  const highs = data.map(candle => candle.h).sort((a, b) => a - b);
  const min = fixture?.min ?? lows[0];
  const max = fixture?.max ?? highs[highs.length - 1];
  const range = max - min || 1;
  const y = (value: number) => (1 - (Math.min(max, Math.max(min, value)) - min) / range) * height;
  const width = 1000;
  const height = referenceChart ? 220 : indicator ? 108 : 145;
  const step = width / data.length;
  const movingAverage = data.map((_, index) => {
    const window = data.slice(Math.max(0, index - 9), index + 1);
    return window.reduce((sum, candle) => sum + candle.c, 0) / window.length;
  });
  const averagePoints = movingAverage.map((value, index) => `${(index * step + step / 2).toFixed(2)},${y(value).toFixed(2)}`).join(" ");
  const typicalPrices = data.map(candle => (candle.h + candle.l + candle.c) / 3);
  const cciValues = typicalPrices.map((price, index) => {
    if (index < 13) return 0;
    const window = typicalPrices.slice(index - 13, index + 1);
    const mean = window.reduce((sum, value) => sum + value, 0) / window.length;
    const deviation = window.reduce((sum, value) => sum + Math.abs(value - mean), 0) / window.length;
    return deviation ? (price - mean) / (0.015 * deviation) : 0;
  });
  const cciY = (value: number) => 4 + (418.46 - Math.max(-366.45, Math.min(418.46, value))) / (418.46 + 366.45) * 36;
  const cciPoints = cciValues.map((value, index) => `${(index * (1000 / Math.max(1, cciValues.length - 1))).toFixed(2)},${cciY(value).toFixed(2)}`).join(" ");
  const ema = (values: number[], period: number) => values.reduce<number[]>((result, value, index) => {
    const prior = result[index - 1] ?? value;
    result.push(index === 0 ? value : value * (2 / (period + 1)) + prior * (1 - 2 / (period + 1)));
    return result;
  }, []);
  const closes = data.map(candle => candle.c);
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const macdLine = ema12.map((value, index) => value - ema26[index]);
  const macdSignal = ema(macdLine, 9);
  const macdValues = macdLine.map((value, index) => value - macdSignal[index]);
  const macdMin = -1.7667;
  const macdMax = 0.8748;
  const macdY = (value: number) => 4 + (macdMax - Math.max(macdMin, Math.min(macdMax, value))) / (macdMax - macdMin) * 36;
  const macdSignalPoints = macdSignal.map((value, index) => `${(index * (1000 / Math.max(1, macdSignal.length - 1))).toFixed(2)},${macdY(value).toFixed(2)}`).join(" ");
  const labels = referenceChart ? [max, (max + min) / 2, min] : [max, max - range / 3, max - range * 2 / 3, min];
  const digits = name === "USDJPY" || name === "USDSEK" || name === "USDCNH" ? 3 : name === "SP500m" || ["AMD", "MSFT", "INTC"].includes(name) ? (name === "SP500m" ? 1 : 2) : name === "XAUUSD" ? 2 : 5;
  const timeLabels = Array.from({ length: 6 }, (_, index) => {
    const candleIndex = Math.round(index * (data.length - 1) / 5);
    return { label: formatChartTime(data[candleIndex]?.t ?? 0, index === 0), position: index * 20 };
  });
  const current = data[data.length - 1];
  return (
    <div className={`chartbox ${indicator ? "with-indicator" : ""} ${referenceChart ? "reference-chart" : ""}`} onClick={onActivate}>
      <div className={`plot ${grid ? "" : "grid-hidden"}`}>
        <span className="chart-title"><i className="chart-indicator-icon" aria-hidden="true" />{name}, {timeframe}: {instrumentName(name)}</span>
        <svg className="candles" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-label={`${name} candlestick chart`}>
          {grid && Array.from({ length: referenceChart ? 6 : 9 }, (_, index) => <line key={`v${index}`} x1={index * (width / (referenceChart ? 5 : 8))} x2={index * (width / (referenceChart ? 5 : 8))} y1="0" y2={height} className="grid-v" />)}
          {grid && Array.from({ length: referenceChart ? 3 : 4 }, (_, index) => <line key={`h${index}`} x1="0" x2={width} y1={index * (height / (referenceChart ? 2 : 3))} y2={index * (height / (referenceChart ? 2 : 3))} className="grid-h" />)}
          {displayType === "line" ? (
            <polyline points={data.map((candle, index) => `${index * step + step / 2},${y(candle.c)}`).join(" ")} className="price-line" />
          ) : data.map((candle, index) => {
            const x = index * step + step / 2;
            const open = y(candle.o);
            const close = y(candle.c);
            const up = candle.c >= candle.o;
            return (
              <g key={index} className={up ? "candle-up" : "candle-down"}>
                <line x1={x} x2={x} y1={y(candle.h)} y2={y(candle.l)} />
                {displayType === "candles"
                  ? <rect x={x - step * 0.28} y={Math.min(open, close)} width={step * 0.56} height={Math.max(2, Math.abs(close - open))} />
                  : <><line x1={x - step * 0.3} x2={x} y1={open} y2={open} /><line x1={x} x2={x + step * 0.3} y1={close} y2={close} /></>}
              </g>
            );
          })}
          {name === "USDJPY" && current && <line x1="0" x2={width} y1={y(current.c)} y2={y(current.c)} className="current-price-line" />}
        {!referenceChart && <polyline points={averagePoints} className="moving-average" />}
        </svg>
        <div className="axis">{labels.map((value, index) => <span key={index}>{formatPrice(value, digits)}</span>)}
          {name === "USDJPY" && current && <span className="current-price-label" style={{ top: `${(y(current.c) / height) * 100}%` }}>{formatPrice(current.c, digits)}</span>}
        </div>
      </div>
      {indicator && (
        <div className={`indicator ${indicator === "MACD" ? "macd" : "cci"}`}>
          <span>{indicator === "MACD" ? "MACD(12,26,9) -0.3582  -0.3739" : "CCI(14) 12.83"}</span>
          <svg viewBox="0 0 1000 44" preserveAspectRatio="none">
            {referenceChart && Array.from({ length: 6 }, (_, index) => <line key={`indicator-v${index}`} x1={index * 200} x2={index * 200} y1="0" y2="44" className="grid-v" />)}
            {indicator === "MACD" ? (
              <>
                <line x1="0" x2="1000" y1={macdY(0)} y2={macdY(0)} className="zero" />
                {macdValues.map((value, index) => {
                  const x = index * (1000 / macdValues.length) + 1;
                  const zeroY = macdY(0);
                  const valueY = macdY(value);
                  return <rect key={index} x={x} y={Math.min(zeroY, valueY)} width={referenceChart ? "1.5" : "3.5"} height={Math.max(1, Math.abs(valueY - zeroY))} className={value >= 0 ? "hist-up" : "hist-down"} vectorEffect="non-scaling-stroke" />;
                })}
                <polyline points={macdSignalPoints} className="macd-signal" />
              </>
            ) : (
              <>
                <line x1="0" x2="1000" y1={cciY(100)} y2={cciY(100)} className="cci-level" />
                <line x1="0" x2="1000" y1={cciY(0)} y2={cciY(0)} className="zero" />
                <line x1="0" x2="1000" y1={cciY(-100)} y2={cciY(-100)} className="cci-level" />
                <polyline points={cciPoints} className="cci-line" />
              </>
            )}
          </svg>
          <div className={`indicator-scale ${indicator === "MACD" ? "macd-scale" : "cci-scale"}`}>
            {indicator === "MACD"
              ? <><span>0.8748</span><span>0.0000</span><span>-1.7667</span></>
              : <><span>418.46</span><span>100.00</span><span>0.00</span><span>-100.00</span><span>-366.45</span></>}
          </div>
        </div>
      )}
      {referenceChart && <div className="time-axis">{timeLabels.map((item, index) => <span key={`${item.label}-${index}`} style={{ left: `${item.position}%` }}>{item.label}</span>)}</div>}
    </div>
  );
}

function MarketWatch({ symbols, ticks, selected, tab, onTab, onSelect, onOpenChart, onOrder, onOrderFor, onRemoveSymbol, onClose }: {
  symbols: SymbolInfo[];
  ticks: Record<string, Tick>;
  selected: string;
  tab: MarketTab;
  onTab(tab: MarketTab): void;
  onSelect(name: string): void;
  onOpenChart(name: string): void;
  onOrder(side: "buy" | "sell"): void;
  onOrderFor(name: string): void;
  onRemoveSymbol(name: string): void;
  onClose(): void;
}) {
  const [contextMenu, setContextMenu] = useState<{ symbol: string; x: number; y: number } | null>(null);
  const symbol = symbols.find(item => item.name === selected);
  const tick = ticks[selected];
  useEffect(() => {
    if (!contextMenu) return;
    const dismiss = () => setContextMenu(null);
    window.addEventListener("click", dismiss);
    window.addEventListener("blur", dismiss);
    return () => {
      window.removeEventListener("click", dismiss);
      window.removeEventListener("blur", dismiss);
    };
  }, [contextMenu]);
  return (
    <section className="market">
      <h2>Market Watch <button type="button" aria-label="Close Market Watch" onClick={onClose}>×</button></h2>
      {tab === "Symbols" && (
        <>
          <div className="quote labels"><span aria-hidden="true" /><span>Symbol</span><span>Bid</span><span>Ask</span><span>Daily...</span></div>
          <div className="market-symbol-list">
          {symbols.map((item, index) => {
            const quote = ticks[item.name];
            const movement = ({ EURUSD: "down", GBPUSD: "up", USDCHF: "down", USDJPY: "up", USDCNH: "down", AUDUSD: "down", NZDUSD: "up", USDCAD: "down", USDSEK: "down", SP500m: "unchanged", AMD: "unchanged", MSFT: "unchanged", INTC: "unchanged" } as Record<string, "up" | "down" | "unchanged">)[item.name] ?? (index % 3 === 0 ? "down" : "up");
            const daily = movement === "unchanged" ? "0.00%" : movement === "up" ? "+1.33%" : "-0.54%";
            const dailyChange = ({ EURUSD: "+0.73%", GBPUSD: "+0.93%", USDJPY: "-1.34%", USDCNH: "-0.44%", NZDUSD: "+1.49%", USDSEK: "-0.66%" } as Record<string, string>)[item.name] ?? daily;
            const isAsset = ["SP500m", "AMD", "MSFT", "INTC"].includes(item.name);
            const assetIcon = item.name === "SP500m" ? "index" : "equity";
            return <button type="button" title={item.name} className={`quote ${selected === item.name ? "hilite" : ""}`} key={item.name} onClick={() => onSelect(item.name)} onDoubleClick={() => onOpenChart(item.name)} onContextMenu={event => {
              event.preventDefault();
              event.stopPropagation();
              setContextMenu({ symbol: item.name, x: Math.min(event.clientX, window.innerWidth - 180), y: Math.min(event.clientY, window.innerHeight - 132) });
            }}>
              <span className={`market-arrow ${isAsset ? assetIcon : movement}`} aria-hidden="true">{isAsset ? "●" : movement === "unchanged" ? "•" : <svg viewBox="0 0 12 12"><path d={movement === "up" ? "M2 10 10 2M4 2h6v6" : "M2 2l8 8M4 10h6V4"} /></svg>}</span>
              <span className="quote-symbol">{item.name}</span>
              <span className={`quote-price ${movement}`}>{quote ? formatPrice(quote.bid, item.digits) : "—"}</span>
              <span className={`quote-price ${movement}`}>{quote ? formatPrice(quote.ask, item.digits) : "—"}</span>
              <span className={`quote-change ${movement}`}>{dailyChange}</span>
            </button>;
          })}
          </div>
          {contextMenu && <div className="market-context-menu" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={event => event.stopPropagation()}>
            <button type="button" role="menuitem" onClick={() => { onOpenChart(contextMenu.symbol); setContextMenu(null); }}>Chart Window</button>
            <button type="button" role="menuitem" onClick={() => { onOrderFor(contextMenu.symbol); setContextMenu(null); }}>New Order</button>
            <button type="button" role="menuitem" onClick={() => { onRemoveSymbol(contextMenu.symbol); setContextMenu(null); }}>Remove</button>
            <button type="button" role="menuitem" onClick={() => { onSelect(contextMenu.symbol); onTab("Details"); setContextMenu(null); }}>Properties</button>
          </div>}
        </>
      )}
      {tab === "Details" && <div className="market-details">
        <strong>{selected}</strong><span>{instrumentName(selected)}</span>
        <span>Bid <b>{tick && symbol ? formatPrice(tick.bid, symbol.digits) : "—"}</b></span>
        <span>Ask <b>{tick && symbol ? formatPrice(tick.ask, symbol.digits) : "—"}</b></span>
        <span>Digits <b>{symbol?.digits ?? "—"}</b></span>
        <span>Contract size <b>{symbol?.contractSize.toLocaleString() ?? "—"}</b></span>
      </div>}
      {tab === "Trading" && <div className="market-trading">
        <b>{selected}</b><span>Bid {tick && symbol ? formatPrice(tick.bid, symbol.digits) : "—"}</span>
        <button type="button" onClick={() => onOrder("sell")}>Sell</button>
        <button type="button" onClick={() => onOrder("buy")}>Buy</button>
      </div>}
      {tab === "Ticks" && <div className="market-tick">
        <span>Time</span><span>Bid</span><span>Ask</span>
        <span>{tick ? new Date(tick.time).toLocaleTimeString() : "Waiting…"}</span>
        <span>{tick && symbol ? formatPrice(tick.bid, symbol.digits) : "—"}</span>
        <span>{tick && symbol ? formatPrice(tick.ask, symbol.digits) : "—"}</span>
      </div>}
      <footer>{(["Symbols", "Details", "Trading", "Ticks"] as MarketTab[]).map(name => <button type="button" className={tab === name ? "selected" : ""} onClick={() => onTab(name)} key={name}>{name}</button>)}</footer>
    </section>
  );
}

function PositionRow({ position, digits, onModify, onClose }: {
  position: Position;
  digits: number;
  onModify(id: number, sl: number, tp: number): void;
  onClose(id: number): void;
}) {
  const [sl, setSl] = useState(position.sl ? String(position.sl) : "");
  const [tp, setTp] = useState(position.tp ? String(position.tp) : "");
  useEffect(() => {
    setSl(position.sl ? String(position.sl) : "");
    setTp(position.tp ? String(position.tp) : "");
  }, [position.sl, position.tp]);
  return <tr>
    <td>{position.symbol}</td><td className={position.type}>{position.type.toUpperCase()}</td><td>{position.volume.toFixed(2)}</td>
    <td>{formatPrice(position.price, digits)}</td>
    <td><input aria-label={`Stop loss for ${position.symbol}`} value={sl} onChange={event => setSl(event.target.value)} /></td>
    <td><input aria-label={`Take profit for ${position.symbol}`} value={tp} onChange={event => setTp(event.target.value)} /></td>
    <td>{position.id}</td>
    <td><button type="button" onClick={() => onModify(position.id, Number(sl) || 0, Number(tp) || 0)}>Modify</button><button type="button" className="danger" onClick={() => onClose(position.id)}>Close</button></td>
  </tr>;
}

function Toolbox({ tab, onTab, expanded, onToggle, onCloseDock, account, positions, pending, history, symbols, ticks, journal, onClose, onModify, onCancel }: {
  tab: ToolboxTab;
  onTab(tab: ToolboxTab): void;
  expanded: boolean;
  onToggle(): void;
  onCloseDock(): void;
  account: ReturnType<typeof useTerminal.getState>["account"];
  positions: Position[];
  pending: PendingOrder[];
  history: Deal[];
  symbols: SymbolInfo[];
  ticks: Record<string, Tick>;
  journal: { time: number; message: string }[];
  onClose(id: number): void;
  onModify(id: number, sl: number, tp: number): void;
  onCancel(id: number): void;
}) {
  const digitsFor = (name: string) => symbols.find(item => item.name === name)?.digits ?? 5;
  const exposure = useMemo(() => positions.reduce<Record<string, { volume: number; profit: number }>>((result, position) => {
    const row = result[position.symbol] ?? { volume: 0, profit: 0 };
    const quote = ticks[position.symbol];
    const info = symbols.find(item => item.name === position.symbol);
    row.volume += position.type === "buy" ? position.volume : -position.volume;
    if (quote && info) {
      const priceMove = position.type === "buy" ? quote.bid - position.price : position.price - quote.ask;
      row.profit += priceMove * position.volume * info.contractSize;
    }
    result[position.symbol] = row;
    return result;
  }, {}), [positions, symbols, ticks]);
  return (
    <section className={`tool ${expanded ? "expanded" : ""}`}>
      <div className="toolbox-rail">
        <button type="button" className="toolbox-close" aria-label="Close Toolbox" title="Close Toolbox" onClick={onCloseDock}>×</button>
        <button type="button" className="toolbox-toggle" aria-label={expanded ? "Collapse Toolbox" : "Expand Toolbox"} onClick={onToggle}>Toolbox</button>
      </div>
      <div className="toolbox-content">
        <main className={`tool-content ${tab === "Journal" ? "journal-content" : ""}`}>
          {tab === "Trade" && <>
            <div className="account-strip">
              <span>Account <b>{account?.accountKind === "demo" ? `Demo #${account.login}` : "Simulation"}</b></span>
              <span>Server <b>{account?.server ?? "Tradex-Demo"}</b></span>
              <span>Balance <b>{account?.balance.toFixed(2) ?? "—"}</b></span><span>Equity <b>{account?.equity.toFixed(2) ?? "—"}</b></span>
              <span>Margin <b>{account?.margin.toFixed(2) ?? "—"}</b></span><span>Free margin <b>{account?.freeMargin.toFixed(2) ?? "—"}</b></span>
              <span>Profit <b className={(account?.profit ?? 0) >= 0 ? "positive" : "negative"}>{account?.profit.toFixed(2) ?? "—"}</b></span>
            </div>
            <header><span>Symbol</span><span>Type</span><span>Volume</span><span>Price</span><span>S/L</span><span>T/P</span><span>Ticket</span><span>Actions</span></header>
            {positions.length ? positions.map(position => <table className="single-row" key={position.id}><tbody><PositionRow position={position} digits={digitsFor(position.symbol)} onModify={onModify} onClose={onClose} /></tbody></table>) : <p className="empty-row">No open positions</p>}
            {pending.length > 0 && <><h4>Pending orders</h4><table className="terminal-table"><thead><tr><th>Symbol</th><th>Type</th><th>Volume</th><th>Price</th><th>S/L</th><th>T/P</th><th>Ticket</th><th>Action</th></tr></thead><tbody>{pending.map(item => <tr key={item.id}><td>{item.symbol}</td><td>{item.type}</td><td>{item.volume.toFixed(2)}</td><td>{formatPrice(item.price, digitsFor(item.symbol))}</td><td>{item.sl ? formatPrice(item.sl, digitsFor(item.symbol)) : "—"}</td><td>{item.tp ? formatPrice(item.tp, digitsFor(item.symbol)) : "—"}</td><td>{item.id}</td><td><button type="button" className="danger" onClick={() => onCancel(item.id)}>Cancel</button></td></tr>)}</tbody></table></>}</>}
          {tab === "Exposure" && <><header><span>Symbol</span><span>Net volume</span><span>Floating P/L</span></header>{Object.entries(exposure).length ? Object.entries(exposure).map(([name, value]) => <p className="data-row" key={name}><span>{name}</span><span>{value.volume.toFixed(2)}</span><span>{value.profit.toFixed(2)}</span></p>) : <p className="empty-row">No market exposure</p>}</>}
          {tab === "History" && <><header><span>Close time</span><span>Symbol</span><span>Type</span><span>Volume</span><span>Close price</span><span>Profit</span></header>{history.length ? history.slice(0, 100).map(deal => <p className="data-row" key={`${deal.id}-${deal.closeTime}`}><span>{formatTime(deal.closeTime)}</span><span>{deal.symbol}</span><span>{deal.type}</span><span>{deal.volume.toFixed(2)}</span><span>{formatPrice(deal.closePrice, digitsFor(deal.symbol))}</span><span>{deal.profit.toFixed(2)}</span></p>) : <p className="empty-row">No closed deals yet</p>}</>}
          {tab === "Journal" && <><header><span>Time</span><span>Source</span><span>Message</span></header>{[...startupLogs, ...journal.map(item => [formatTime(item.time), "Trade", item.message])].map((row, index) => <p className="data-row journal-row" key={`${row[1]}-${index}`}><span>•　{row[0]}</span><span>{row[1]}</span><span>{row[2]}</span></p>)}</>}
          {!["Trade", "Exposure", "History", "Journal"].includes(tab) && <InfoPanel tab={tab} journal={journal} />}
        </main>
        <footer>{toolboxTabs.map(name => <button type="button" className={tab === name ? "current" : ""} onClick={() => onTab(name)} key={name}>{name}</button>)}</footer>
      </div>
    </section>
  );
}

function InfoPanel({ tab, journal }: { tab: ToolboxTab; journal: { time: number; message: string }[] }) {
  const descriptions: Record<string, string> = {
    News: "Market headlines will appear here when a news feed is connected.",
    Company: "Broker and company information will appear here.",
    Mailbox: "Your terminal messages and broker notices will appear here.",
    Calendar: "Economic events and scheduled releases will appear here.",
    Alerts: "Price and indicator alerts are not configured.",
    Articles: "Trading articles will appear here.",
    "Code Base": "Community indicators and scripts will appear here.",
  };
  if (tab === "Experts") {
    const botEntries = journal.filter(entry => entry.message.startsWith("Paper bot:") || entry.message.includes("Paper EMA"));
    return botEntries.length
      ? <>{botEntries.map((entry, index) => <p className="data-row expert-row" key={`${entry.time}-${index}`}><span>{formatTime(entry.time)}</span><span>{entry.message}</span></p>)}</>
      : <div className="empty-panel"><b>Experts</b><span>Paper bot decisions and execution messages will appear here.</span></div>;
  }
  return <div className="empty-panel"><b>{tab}</b><span>{descriptions[tab] ?? "No items to display."}</span></div>;
}

function OrderDialog({ symbol, initialType, symbols, ticks, onClose, onSubmit }: {
  symbol: string;
  initialType: "buy" | "sell";
  symbols: SymbolInfo[];
  ticks: Record<string, Tick>;
  onClose(): void;
  onSubmit(request: OrderRequest): Promise<void>;
}) {
  const [selectedSymbol, setSelectedSymbol] = useState(symbol);
  const [type, setType] = useState<OrderRequest["type"]>(initialType);
  const [volume, setVolume] = useState("0.10");
  const [price, setPrice] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const selectedTick = ticks[selectedSymbol];
  const selectedInfo = symbols.find(item => item.name === selectedSymbol);
  const pendingOrder = isPendingOrder(type);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(volume);
    const entry = Number(price);
    if (!Number.isFinite(amount) || amount <= 0) return setError("Enter a volume greater than zero.");
    if (pendingOrder && (!Number.isFinite(entry) || entry <= 0)) return setError("Enter a valid pending-order price.");
    if ((sl && (!Number.isFinite(Number(sl)) || Number(sl) < 0)) || (tp && (!Number.isFinite(Number(tp)) || Number(tp) < 0))) return setError("Stop loss and take profit must be zero or positive prices.");
    try {
      await onSubmit({
        symbol: selectedSymbol,
        type,
        volume: amount,
        ...(pendingOrder ? { price: entry } : {}),
        ...(sl ? { sl: Number(sl) } : {}),
        ...(tp ? { tp: Number(tp) } : {}),
        ...(comment ? { comment } : {}),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Order could not be placed.");
    }
  };

  const changeType = (value: string) => {
    const nextType = value as OrderRequest["type"];
    setType(nextType);
    if (!isPendingOrder(nextType)) return;
    const quote = ticks[selectedSymbol];
    if (!quote || !selectedInfo) return;
    const buy = nextType.startsWith("buy");
    const limit = nextType.endsWith("limit");
    const current = buy ? quote.ask : quote.bid;
    const movesAway = (buy && limit) || (!buy && !limit);
    const offset = selectedInfo.point * 20;
    setPrice((current + (movesAway ? -offset : offset)).toFixed(selectedInfo.digits));
  };

  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="terminal-dialog" role="dialog" aria-modal="true" aria-labelledby="order-title">
      <header><b id="order-title">New Order</b><button type="button" aria-label="Close order dialog" onClick={onClose}>×</button></header>
      <form onSubmit={submit}>
        <label>Symbol<select value={selectedSymbol} onChange={event => setSelectedSymbol(event.target.value)}>{symbols.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
        <label>Type<select value={type} onChange={event => changeType(event.target.value)}>{orderTypes.map(item => <option value={item} key={item}>{item === "buy" ? "Market Buy" : item === "sell" ? "Market Sell" : item}</option>)}</select></label>
        <label>Volume<input type="number" min="0.01" step="0.01" value={volume} onChange={event => setVolume(event.target.value)} /></label>
        {pendingOrder && <label>Price<input type="number" step={selectedInfo ? 10 ** -selectedInfo.digits : 0.00001} value={price} onChange={event => setPrice(event.target.value)} placeholder={selectedTick ? formatPrice(type.startsWith("buy") ? selectedTick.ask : selectedTick.bid, selectedInfo?.digits) : "Entry price"} /></label>}
        <div className="order-quote"><span>Bid <b>{selectedTick && selectedInfo ? formatPrice(selectedTick.bid, selectedInfo.digits) : "—"}</b></span><span>Ask <b>{selectedTick && selectedInfo ? formatPrice(selectedTick.ask, selectedInfo.digits) : "—"}</b></span></div>
        <label>Stop loss<input type="number" min="0" step={selectedInfo ? 10 ** -selectedInfo.digits : 0.00001} value={sl} onChange={event => setSl(event.target.value)} placeholder="Disabled" /></label>
        <label>Take profit<input type="number" min="0" step={selectedInfo ? 10 ** -selectedInfo.digits : 0.00001} value={tp} onChange={event => setTp(event.target.value)} placeholder="Disabled" /></label>
        <label>Comment<input value={comment} onChange={event => setComment(event.target.value)} maxLength={64} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer><button type="button" onClick={onClose}>Cancel</button><button type="submit" className={type.startsWith("buy") ? "buy-button" : "sell-button"}>{pendingOrder ? "Place Pending" : type === "buy" ? "Buy" : "Sell"} {selectedSymbol}</button></footer>
      </form>
    </section>
  </div>;
}

function PaperBotInputsDialog({ settings, symbols, mode, attached, onClose, onSave, onAttach, onDetach, onReset }: {
  settings: PaperBotSettings;
  symbols: SymbolInfo[];
  mode: "settings" | "attach";
  attached: PaperBotAttachment | null;
  onClose(): void;
  onSave(settings: PaperBotSettings, allowAlgoTrading: boolean): void;
  onAttach(settings: PaperBotSettings, allowAlgoTrading: boolean): void;
  onDetach(): void;
  onReset(): void;
}) {
  const [form, setForm] = useState(settings);
  const [allowAlgoTrading, setAllowAlgoTrading] = useState(attached?.allowAlgoTrading ?? true);
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!Number.isFinite(form.volume) || form.volume <= 0) return setError("Lot size must be greater than zero.");
    if (!Number.isInteger(form.stopLossPoints) || form.stopLossPoints <= 0) return setError("Stop loss must be a positive number of points.");
    if (!Number.isInteger(form.takeProfitPoints) || form.takeProfitPoints <= 0) return setError("Take profit must be a positive number of points.");
    if (!Number.isInteger(form.maxOpenPositions) || form.maxOpenPositions < 1) return setError("Maximum open positions must be at least one.");
    if (!Number.isInteger(form.maxSpreadPoints) || form.maxSpreadPoints < 0) return setError("Maximum spread must be a non-negative number of points.");
    if (![1, 10, 30, 60].includes(form.replaySpeed)) return setError("Choose a supported replay speed.");
    if (mode === "attach") onAttach(form, allowAlgoTrading);
    else onSave(form, allowAlgoTrading);
    onClose();
  };

  const updateNumber = (key: "volume" | "stopLossPoints" | "takeProfitPoints" | "maxOpenPositions" | "maxSpreadPoints", value: string) => {
    setForm(current => ({ ...current, [key]: Number(value) }));
  };

  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="terminal-dialog bot-inputs-dialog" role="dialog" aria-modal="true" aria-labelledby="bot-inputs-title">
      <header><b id="bot-inputs-title">Paper Bot Inputs</b><button type="button" aria-label="Close paper bot inputs" onClick={onClose}>×</button></header>
      <form onSubmit={submit}>
        <label>Symbol<select value={form.symbol} onChange={event => setForm(current => ({ ...current, symbol: event.target.value }))}>{symbols.map(item => <option value={item.name} key={item.name}>{item.name}</option>)}</select></label>
        <label>Timeframe<select value={form.timeframe} onChange={event => setForm(current => ({ ...current, timeframe: event.target.value as Timeframe }))}>{TIMEFRAMES.map(item => <option value={item} key={item}>{item}</option>)}</select></label>
        <label>Lot size<input type="number" min="0.01" step="0.01" value={form.volume} onChange={event => updateNumber("volume", event.target.value)} /></label>
        <label>Stop loss (points)<input type="number" min="1" step="1" value={form.stopLossPoints} onChange={event => updateNumber("stopLossPoints", event.target.value)} /></label>
        <label>Take profit (points)<input type="number" min="1" step="1" value={form.takeProfitPoints} onChange={event => updateNumber("takeProfitPoints", event.target.value)} /></label>
        <label>Max positions<input type="number" min="1" step="1" value={form.maxOpenPositions} onChange={event => updateNumber("maxOpenPositions", event.target.value)} /></label>
        <label>Max spread (points)<input type="number" min="0" step="1" value={form.maxSpreadPoints} onChange={event => updateNumber("maxSpreadPoints", event.target.value)} /></label>
        <label>Replay speed<select value={form.replaySpeed} onChange={event => setForm(current => ({ ...current, replaySpeed: Number(event.target.value) }))}><option value={1}>1x</option><option value={10}>10x</option><option value={30}>30x</option><option value={60}>60x</option></select></label>
        <label className="ea-allow-trading"><input type="checkbox" checked={allowAlgoTrading} onChange={event => setAllowAlgoTrading(event.target.checked)} />Allow Algo Trading</label>
        <p className="form-note">{attached ? `Currently attached to ${attached.symbol},${attached.timeframe}. ` : ""}This attaches the built-in Paper EMA bot to a chart. The browser simulates trades; it cannot execute .mq5 or .ex5 files.</p>
        <p className="form-note">EMA(9/21) signals use closed candles. Simulated results can be gains or losses.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="reset-demo-button" onClick={() => {
            if (window.confirm("Reset the mock balance to 10,000 and clear open positions and MT5 history? Tradex closed-order history will remain.")) onReset();
          }}>Reset demo</button>
          {attached && <button type="button" onClick={onDetach}>Detach</button>}
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit">{mode === "attach" ? "Attach to Chart" : "Apply"}</button>
        </footer>
      </form>
    </section>
  </div>;
}

export default function Page() {
  const {
    symbols, ticks, candles, symbol, tf, account, positions, pending, history, journal,
    paperBotEnabled, paperBotSettings, setPaperBotEnabled, setPaperBotSettings, resetPaperDemo,
    setSymbol, setTf, init, order, modify, close, cancel,
  } = useTerminal();
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [activeChart, setActiveChart] = useState("EURUSD");
  const [attachedPaperBot, setAttachedPaperBot] = useState<PaperBotAttachment | null>(() =>
    paperBotEnabled ? {
      symbol: paperBotSettings.symbol,
      timeframe: paperBotSettings.timeframe,
      allowAlgoTrading: true,
    } : null,
  );
  const [marketSelected, setMarketSelected] = useState("EURUSD");
  const [maximizedChart, setMaximizedChart] = useState<string | null>(null);
  const [chartSymbols, setChartSymbols] = useState(initialCharts);
  const [marketTab, setMarketTab] = useState<MarketTab>("Symbols");
  const [toolboxTab, setToolboxTab] = useState<ToolboxTab>("Journal");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newChartSymbol, setNewChartSymbol] = useState("EURUSD");
  const [indicatorChoice, setIndicatorChoice] = useState<IndicatorName | "None">("CCI");
  const [indicators, setIndicators] = useState<Record<string, IndicatorName | undefined>>({ GBPUSD: "CCI", USDJPY: "MACD" });
  const [chartType, setChartType] = useState<ChartType>("bars");
  const [zoom, setZoom] = useState(300);
  const [grid, setGrid] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [chartShift, setChartShift] = useState(true);
  const [initialOrderType, setInitialOrderType] = useState<"buy" | "sell">("buy");
  const [showMarket, setShowMarket] = useState(true);
  const [showNavigator, setShowNavigator] = useState(true);
  const [navigatorTab, setNavigatorTab] = useState<NavigatorTab>("Chats");
  const [showToolbox, setShowToolbox] = useState(true);
  const [toolboxExpanded, setToolboxExpanded] = useState(true);
  const [leftWidth, setLeftWidth] = useState(355);
  const [marketHeight, setMarketHeight] = useState(485);
  const [toolboxHeight, setToolboxHeight] = useState(325);
  const [layoutReady, setLayoutReady] = useState(false);
  const [removedWatchSymbols, setRemovedWatchSymbols] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const deskRef = useRef<HTMLElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const resizeKind = useRef<"left" | "market" | "toolbox" | null>(null);

  useEffect(() => init(), [init]);
  useEffect(() => {
    const responsiveToolboxHeight = defaultToolboxHeight(window.innerHeight);
    const responsiveMarketHeight = defaultMarketHeight(window.innerHeight, responsiveToolboxHeight);
    try {
      const raw = window.localStorage.getItem(layoutStorageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<{ showMarket: boolean; showNavigator: boolean; showToolbox: boolean; toolboxExpanded: boolean; leftWidth: number; marketHeight: number; toolboxHeight: number }>;
        if (typeof saved.showMarket === "boolean") setShowMarket(saved.showMarket);
        if (typeof saved.showNavigator === "boolean") setShowNavigator(saved.showNavigator);
        if (typeof saved.showToolbox === "boolean") setShowToolbox(saved.showToolbox);
        if (typeof saved.toolboxExpanded === "boolean") setToolboxExpanded(saved.toolboxExpanded);
        if (typeof saved.leftWidth === "number" && Number.isFinite(saved.leftWidth)) setLeftWidth(Math.min(900, Math.max(260, saved.leftWidth)));
        const nextToolboxHeight = typeof saved.toolboxHeight === "number" && Number.isFinite(saved.toolboxHeight)
          ? Math.min(responsiveToolboxHeight, Math.max(180, saved.toolboxHeight))
          : responsiveToolboxHeight;
        setToolboxHeight(nextToolboxHeight);
        const maxMarketHeight = defaultMarketHeight(window.innerHeight, nextToolboxHeight);
        setMarketHeight(typeof saved.marketHeight === "number" && Number.isFinite(saved.marketHeight)
          ? Math.min(maxMarketHeight, Math.max(160, saved.marketHeight))
          : maxMarketHeight);
      } else {
        setToolboxHeight(responsiveToolboxHeight);
        setMarketHeight(responsiveMarketHeight);
      }
    } catch {
      // Keep the default layout when browser storage is unavailable or malformed.
    } finally {
      setLayoutReady(true);
    }
  }, []);
  useEffect(() => {
    const resizeLayout = () => {
      const nextToolboxHeight = defaultToolboxHeight(window.innerHeight);
      setToolboxHeight(nextToolboxHeight);
      setMarketHeight(defaultMarketHeight(window.innerHeight, nextToolboxHeight));
    };
    window.addEventListener("resize", resizeLayout);
    return () => window.removeEventListener("resize", resizeLayout);
  }, []);
  useEffect(() => {
    if (!layoutReady) return;
    try {
      window.localStorage.setItem(layoutStorageKey, JSON.stringify({ showMarket, showNavigator, showToolbox, toolboxExpanded, leftWidth, marketHeight, toolboxHeight }));
    } catch { /* Storage may be unavailable in private browsing. */ }
  }, [layoutReady, showMarket, showNavigator, showToolbox, toolboxExpanded, leftWidth, marketHeight, toolboxHeight]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if (event.key === "F9") { event.preventDefault(); setDialog("order"); }
      if (event.ctrlKey && event.key.toLowerCase() === "m") { event.preventDefault(); setShowMarket(value => !value); }
      if (event.ctrlKey && event.key.toLowerCase() === "n") { event.preventDefault(); setShowNavigator(value => !value); }
      if (event.ctrlKey && event.key.toLowerCase() === "t") { event.preventDefault(); setShowToolbox(value => !value); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const kind = resizeKind.current;
      if (!kind) return;
      if (kind === "left" && deskRef.current) {
        const bounds = deskRef.current.getBoundingClientRect();
        setLeftWidth(Math.min(Math.max(260, event.clientX - bounds.left), Math.max(260, bounds.width - 520)));
      }
      if (kind === "market" && asideRef.current) {
        const bounds = asideRef.current.getBoundingClientRect();
        setMarketHeight(Math.min(Math.max(160, event.clientY - bounds.top), Math.max(160, bounds.height - 180)));
      }
      if (kind === "toolbox" && deskRef.current) {
        const bounds = deskRef.current.getBoundingClientRect();
        setToolboxHeight(Math.min(Math.max(120, bounds.bottom - event.clientY), Math.max(120, bounds.height - 220)));
      }
    };
    const onPointerUp = () => { resizeKind.current = null; document.body.classList.remove("resizing-panels"); };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      document.body.classList.remove("resizing-panels");
    };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setErrorMessage("");
    try { await action(); }
    catch (reason) { setErrorMessage(reason instanceof Error ? reason.message : "The requested action failed."); }
  };
  const showPaperBotChart = (settings: PaperBotSettings) => {
    setChartSymbols(current => {
      if (current.includes(settings.symbol)) return current;
      if (current.length < 4) return [...current, settings.symbol];
      const activeIndex = current.indexOf(activeChart);
      const replaceIndex = activeIndex < 0 ? current.length - 1 : activeIndex;
      return current.map((name, index) => index === replaceIndex ? settings.symbol : name);
    });
    setMaximizedChart(null);
    setActiveChart(settings.symbol);
    setMarketSelected(settings.symbol);
    void run(async () => {
      await setSymbol(settings.symbol);
      await setTf(settings.timeframe);
    });
  };
  const savePaperBotSettings = (settings: PaperBotSettings, allowAlgoTrading: boolean) => {
    setPaperBotSettings(settings);
    if (attachedPaperBot) {
      setAttachedPaperBot({ symbol: settings.symbol, timeframe: settings.timeframe, allowAlgoTrading });
      showPaperBotChart(settings);
    }
  };
  const attachPaperBot = (settings: PaperBotSettings, allowAlgoTrading: boolean) => {
    setPaperBotSettings(settings);
    setAttachedPaperBot({ symbol: settings.symbol, timeframe: settings.timeframe, allowAlgoTrading });
    showPaperBotChart(settings);
  };
  const detachPaperBot = () => {
    setAttachedPaperBot(null);
    if (paperBotEnabled) setPaperBotEnabled(false);
  };
  const togglePaperBot = (enabled: boolean) => {
    setErrorMessage("");
    if (enabled) {
      if (!attachedPaperBot) {
        setErrorMessage("Attach the Paper EMA bot from Navigator > Common > Expert Advisors before enabling Algo Trading.");
        return;
      }
      if (!attachedPaperBot.allowAlgoTrading) {
        setErrorMessage("Enable Allow Algo Trading in the attached bot's settings first.");
        return;
      }
    }
    setPaperBotEnabled(enabled);
  };
  const pickSymbol = (name: string) => {
    setActiveChart(name);
    setMarketSelected(name);
    void run(() => setTf(name === "EURUSD" ? "M5" : "H1"));
    setChartSymbols(current => {
      if (current.includes(name)) return current;
      if (current.length < 4) return [...current, name];
      const activeIndex = current.indexOf(activeChart);
      const replaceIndex = activeIndex < 0 ? current.length - 1 : activeIndex;
      return current.map((item, index) => index === replaceIndex ? name : item);
    });
    void run(() => setSymbol(name));
  };
  const openOrder = () => { setInitialOrderType("buy"); setErrorMessage(""); setDialog("order"); setOpenMenu(null); };
  const orderFromMarket = (side: "buy" | "sell") => {
    setActiveChart(symbol);
    setInitialOrderType(side);
    setDialog("order");
    setOpenMenu(null);
    setMarketTab("Trading");
  };

  const onMenuItem = (item: string) => {
    setOpenMenu(null);
    if (item.startsWith("New Order")) return openOrder();
    if (item.startsWith("Paper Bot Inputs")) { setDialog("bot-inputs"); return; }
    if (item.startsWith("New Chart")) { setNewChartSymbol(symbol); setDialog("chart"); return; }
    if (item.startsWith("Indicator List")) { setIndicatorChoice(indicators[activeChart] ?? "None"); setDialog("indicator"); return; }
    if (item.startsWith("Market Watch")) { setShowMarket(value => !value); return; }
    if (item.startsWith("Navigator")) { setShowNavigator(value => !value); return; }
    if (item.startsWith("Toolbox")) { setShowToolbox(value => !value); return; }
    if (item.startsWith("Bar Chart")) { setChartType("bars"); return; }
    if (item.startsWith("Candlesticks")) { setChartType("candles"); return; }
    if (item.startsWith("Line Chart")) { setChartType("line"); return; }
    if (item.startsWith("Grid")) { setGrid(value => !value); return; }
    if (item.startsWith("Zoom In")) { setZoom(value => Math.max(24, value - 12)); return; }
    if (item.startsWith("Zoom Out")) { setZoom(value => Math.min(120, value + 12)); return; }
    if (/^\s*[1-4]\s/.test(item)) {
      const index = Number(item.trim()[0]) - 1;
      const name = chartSymbols[index];
      if (name) pickSymbol(name);
    }
  };

  const submitOrder = async (request: OrderRequest) => {
    await order(request);
    setDialog(null);
    setToolboxTab("Trade");
    setToolboxExpanded(true);
  };

  const createChart = (event: FormEvent) => {
    event.preventDefault();
    if (chartSymbols.includes(newChartSymbol)) {
      pickSymbol(newChartSymbol);
      setDialog(null);
      return;
    }
    if (chartSymbols.length >= 4) {
      setErrorMessage("Close a chart before opening another one; this workspace shows up to four charts.");
      return;
    }
    setChartSymbols(current => [...current, newChartSymbol]);
    pickSymbol(newChartSymbol);
    setDialog(null);
  };

  const saveIndicator = (event: FormEvent) => {
    event.preventDefault();
    setIndicators(current => {
      const next = { ...current };
      if (indicatorChoice === "None") delete next[activeChart];
      else next[activeChart] = indicatorChoice;
      return next;
    });
    setDialog(null);
  };

  const closeChart = (name: string) => {
    if (chartSymbols.length === 1) {
      setErrorMessage("The workspace must keep at least one chart open.");
      return;
    }
    if (attachedPaperBot?.symbol === name) detachPaperBot();
    const next = chartSymbols.filter(item => item !== name);
    setChartSymbols(next);
    if (maximizedChart === name) setMaximizedChart(null);
    if (activeChart === name) pickSymbol(next[0]);
  };

  return (
    <main className="terminal" onClick={() => setOpenMenu(null)}>
      <TitleBar title={`${symbol},${tf}`} />
      <MenuBar
        items={(Object.keys(menus) as MenuName[]).map(label => ({ label, items: menus[label] }))}
        openMenu={openMenu}
        onToggle={name => setOpenMenu(current => current === name ? null : name as MenuName)}
        onMenuItem={onMenuItem}
      />
      <Toolbar
        chartType={chartType}
        onChartTypeChange={setChartType}
        autoScroll={autoScroll}
        onAutoScrollChange={setAutoScroll}
        chartShift={chartShift}
        onChartShiftChange={setChartShift}
        algoTrading={paperBotEnabled}
        onAlgoTradingChange={togglePaperBot}
        onOpenOrder={openOrder}
        onOpenBotSettings={() => setDialog("bot-inputs")}
        onZoomIn={() => setZoom(value => Math.max(24, value - 12))}
        onZoomOut={() => setZoom(value => Math.min(600, value + 12))}
      />

      <section
        ref={deskRef}
        className={`desk ${showToolbox && toolboxExpanded ? "toolbox-open" : ""}`}
        style={{
          gridTemplateColumns: showMarket || showNavigator ? `${leftWidth}px 4px minmax(0,1fr)` : "minmax(0,1fr)",
          gridTemplateRows: showToolbox ? `minmax(0,1fr) 4px ${toolboxExpanded ? toolboxHeight : 40}px` : "minmax(0,1fr)",
        }}
      >
        {(showMarket || showNavigator) && <aside ref={asideRef} style={{ gridColumn: "1", gridRow: "1", gridTemplateRows: showMarket && showNavigator ? `${marketHeight}px 4px minmax(0,1fr)` : "minmax(0,1fr)" }}>
          {showMarket && <MarketWatch symbols={symbols.filter(item => !removedWatchSymbols.includes(item.name))} ticks={ticks} selected={marketSelected} tab={marketTab} onTab={setMarketTab} onSelect={setMarketSelected} onOpenChart={pickSymbol} onOrder={orderFromMarket} onOrderFor={name => { pickSymbol(name); setInitialOrderType("buy"); setDialog("order"); }} onRemoveSymbol={name => setRemovedWatchSymbols(current => [...current, name])} onClose={() => setShowMarket(false)} />}
          {showMarket && showNavigator && <div className="splitter horizontal" role="separator" aria-orientation="horizontal" aria-label="Resize Market Watch and Navigator" onPointerDown={event => { event.preventDefault(); resizeKind.current = "market"; document.body.classList.add("resizing-panels"); }} />}
          {showNavigator && <section className="navigator">
            <h2>Navigator <button type="button" aria-label="Close Navigator" onClick={() => setShowNavigator(false)}>×</button></h2>
            <button type="button" className="navigator-new-chat" onClick={() => setNavigatorTab("Chats")}>
              <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 12.8 12.9 2.9l2.2 2.2-9.9 9.9-3 .8zM10.9 4.9l2.2 2.2M3 12.8l2.2 2.2" /></svg>
              <span>New chat</span>
            </button>
            {navigatorTab === "Common" ? <div className="navigator-tree">
              <details open><summary>Accounts</summary><span className="navigator-leaf">Demo #{account?.login ?? 10547291} — {account?.server ?? "Tradex-Demo"}</span></details>
              <details open><summary>Expert Advisors</summary><button type="button" className="navigator-leaf" onClick={() => setDialog("bot-attach")}>Paper EMA(9/21) Bot — {attachedPaperBot ? `attached to ${attachedPaperBot.symbol},${attachedPaperBot.timeframe}` : "mock only; click to attach"}</button></details>
              <details><summary>Indicators</summary><span className="navigator-leaf">Moving Average</span><span className="navigator-leaf">MACD</span><span className="navigator-leaf">CCI</span></details>
              <details><summary>Scripts</summary><span className="navigator-leaf">No scripts loaded</span></details>
            </div> : <div className="navigator-chat-space" />}
            <footer>{(["Common", "Favorites", "Chats"] as NavigatorTab[]).map(name => <button type="button" className={navigatorTab === name ? "selected" : ""} onClick={() => setNavigatorTab(name)} key={name}>{name}</button>)}</footer>
          </section>}
        </aside>}
        {(showMarket || showNavigator) && <div className="splitter vertical" role="separator" aria-orientation="vertical" aria-label="Resize left panels and charts" onPointerDown={event => { event.preventDefault(); resizeKind.current = "left"; document.body.classList.add("resizing-panels"); }} />}
        <section className="main" style={{ gridColumn: showMarket || showNavigator ? "3" : "1", gridRow: "1" }}>
          <div className={`charts ${maximizedChart ? "has-maximized-chart" : ""}`}>{chartSymbols.map(name => {
            const chartTf = name === activeChart ? tf : name === "EURUSD" ? "M5" : "H1";
            return (
              <article className={`${activeChart === name ? "activechart" : ""} ${name === "GBPUSD" || name === "USDJPY" ? "reference-panel" : ""} ${maximizedChart === name ? "maximized-chart" : ""}`} key={name}>
                <h3 onClick={() => pickSymbol(name)} onDoubleClick={() => setMaximizedChart(current => current === name ? null : name)}><i className="candle-head"><svg viewBox="0 0 20 22" aria-hidden="true"><path d="M5 1v20M2 5h6v11H2zM15 1v20m-3-15h6v11h-6z" /></svg></i>{name},{chartTf}<span>
                  {attachedPaperBot?.symbol === name && <button type="button" className="ea-attached-badge" aria-label={`Paper EMA bot attached to ${name}`} title="Paper EMA bot attached" onClick={event => { event.stopPropagation(); setDialog("bot-inputs"); }}>EA</button>}
                  <button type="button" aria-label={`Minimize ${name} chart`} onClick={event => event.stopPropagation()}>—</button>
                  <button type="button" aria-label={`${maximizedChart === name ? "Restore" : "Maximize"} ${name} chart`} onClick={event => { event.stopPropagation(); setMaximizedChart(current => current === name ? null : name); }}>□</button>
                  <button type="button" aria-label={`Close ${name} chart`} onClick={event => { event.stopPropagation(); closeChart(name); }}>×</button>
                </span></h3>
                <Chart name={name} timeframe={chartTf} indicator={indicators[name]} chartType={chartType} zoom={zoom} grid={grid} onActivate={() => pickSymbol(name)} />
              </article>
            );
          })}</div>
          <div className="tabs">{[...initialTabOrder.filter(name => chartSymbols.includes(name)), ...chartSymbols.filter(name => !initialTabOrder.includes(name))].map(name => {
            const chartTf = name === activeChart ? tf : name === "EURUSD" ? "M5" : "H1";
            return <button type="button" className={activeChart === name ? "current" : ""} key={name} onClick={() => { setMaximizedChart(null); pickSymbol(name); }}>{name},{chartTf}</button>;
          })}<span>‹　›</span></div>
        </section>
        {showToolbox && <div className="splitter toolbox-splitter" role="separator" aria-orientation="horizontal" aria-label="Resize Toolbox" onPointerDown={event => { event.preventDefault(); resizeKind.current = "toolbox"; document.body.classList.add("resizing-panels"); }} />}
        {showToolbox && <div className="toolbox-slot" style={{ gridColumn: "1 / -1", gridRow: "3" }}><Toolbox tab={toolboxTab} onTab={tab => { setToolboxTab(tab); setToolboxExpanded(true); }} expanded={toolboxExpanded} onToggle={() => setToolboxExpanded(value => !value)} onCloseDock={() => setShowToolbox(false)} account={account} positions={positions} pending={pending} history={history} symbols={symbols} ticks={ticks} journal={journal} onClose={id => void run(() => close(id))} onModify={(id, sl, tp) => void run(() => modify(id, sl, tp))} onCancel={id => void run(() => cancel(id))} /></div>}
      </section>
      <footer className="status"><span>For Help, press F1</span><span>Default</span><span className="status-connection" aria-label="Connection speed 0 / 0 Kb"><svg viewBox="0 0 16 14" aria-hidden="true"><path d="M1 13V10h2v3m2 0V7h2v6m2 0V4h2v9m2 0V1h2v12" /></svg><span>0 / 0 Kb</span></span></footer>

      {errorMessage && <div className="terminal-error" role="alert">{errorMessage}<button type="button" onClick={() => setErrorMessage("")}>×</button></div>}
      {dialog === "order" && <OrderDialog symbol={activeChart} initialType={initialOrderType} symbols={symbols} ticks={ticks} onClose={() => setDialog(null)} onSubmit={submitOrder} />}
      {(dialog === "bot-inputs" || dialog === "bot-attach") && <PaperBotInputsDialog
        settings={paperBotSettings}
        symbols={symbols}
        mode={dialog === "bot-attach" ? "attach" : "settings"}
        attached={attachedPaperBot}
        onClose={() => setDialog(null)}
        onSave={savePaperBotSettings}
        onAttach={attachPaperBot}
        onDetach={detachPaperBot}
        onReset={() => void run(async () => { await resetPaperDemo(); setDialog(null); })}
      />}
      {dialog === "chart" && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(null); }}>
        <section className="terminal-dialog" role="dialog" aria-modal="true" aria-labelledby="chart-dialog-title">
          <header><b id="chart-dialog-title">New Chart</b><button type="button" onClick={() => setDialog(null)}>×</button></header>
          <form onSubmit={createChart}><label>Symbol<select value={newChartSymbol} onChange={event => setNewChartSymbol(event.target.value)}>{symbols.map(item => <option value={item.name} key={item.name}>{item.name}</option>)}</select></label>
            <p className="form-note">The tiled workspace supports up to four charts. Close one to make room.</p><footer><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit">Open Chart</button></footer>
          </form>
        </section>
      </div>}
      {dialog === "indicator" && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(null); }}>
        <section className="terminal-dialog" role="dialog" aria-modal="true" aria-labelledby="indicator-dialog-title">
          <header><b id="indicator-dialog-title">Indicators — {activeChart}</b><button type="button" onClick={() => setDialog(null)}>×</button></header>
          <form onSubmit={saveIndicator}><label>Subwindow indicator<select value={indicatorChoice} onChange={event => setIndicatorChoice(event.target.value as IndicatorName | "None")}><option value="None">None</option><option value="CCI">Commodity Channel Index (14)</option><option value="MACD">MACD (12, 26, 9)</option></select></label>
            <footer><button type="button" onClick={() => setDialog(null)}>Cancel</button><button type="submit">Apply</button></footer>
          </form>
        </section>
      </div>}
    </main>
  );
}
