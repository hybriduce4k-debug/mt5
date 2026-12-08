# MT5 web clone (Next.js 14 + TypeScript + Tailwind + Zustand)
    npm install && npm run dev      # http://localhost:3000
    npm run typecheck
## Structure
- types/ shared types. services/MarketDataService.ts is the only contract the UI uses.
- services/MockMarketDataService.ts simulated ticks, candles, orders, margin and P/L. Swap it in services/index.ts for a REST + WebSocket class at the backend step.
- store/useTerminal.ts Zustand store over the service. app/page.tsx shell plus Market Watch on the store.
## Status
The terminal UI is being completed against the in-memory mock service. The UI
includes the market watch, chart workspace, order workflows, and trading
toolbox. No live broker or persistent backend is connected.

## Paper bot

To attach the built-in bot, open **Navigator → Common → Expert Advisors**,
select **Paper EMA(9/21) Bot**, choose its symbol/timeframe and inputs, then click
**Attach to Chart**. Allow Algo Trading there, then enable **Algo Trading** on
the toolbar. The chart and Navigator show where the bot is attached. Close that
chart or detach the bot to stop new signals.

The attached bot is a mock-only EMA(9/21) implementation. By default it trades
EURUSD on M5 closed-candle crossovers with 0.01 lots, a 100-point stop loss, a
200-point take profit, one open position, and a 20-point spread limit. Open
**Tools → Paper Bot Inputs** or click **EA Inputs** to change settings, choose
replay speed, or reset the simulated account. Simulated profits and losses are
not guaranteed and do not represent broker activity. The browser cannot execute
arbitrary `.mq5` or `.ex5` programs. A separate native presentation EA is
provided below.
Settings are held for the current browser session. Reset clears open simulator
positions and MT5 history and republishes the demo balance; previously closed
orders in the separate Tradex dashboard are retained.

When positions are open, the mock service publishes updated balance, equity,
floating profit, and positions to the local Tradex Demo bridge. This is a local
simulation integration, not a native MetaTrader Expert Advisor or broker
connection.

The proposed versioned REST/WebSocket contract is documented in
[docs/api-contract.md](./docs/api-contract.md). A future backend adapter should
implement the existing `MarketDataService` interface and this contract.

## Native MT5 presentation EA (virtual only)

The standalone source is
[`mt5/Experts/PaperEMA_VirtualDemo.mq5`](./mt5/Experts/PaperEMA_VirtualDemo.mq5).
It runs a deterministic synthetic-price replay with virtual EMA(9/21) positions,
SL/TP levels, chart markers, and Experts logs. It does **not** send broker
orders, so its virtual positions do not appear in MT5's Trade tab and its P/L is
not broker performance.

To load it in desktop MT5:

1. In MT5, choose **File → Open Data Folder**, then open `MQL5\Experts`.
2. Copy `PaperEMA_VirtualDemo.mq5` there and open it in MetaEditor.
3. Press **F7** to compile; MetaEditor creates `PaperEMA_VirtualDemo.ex5`.
4. Back in MT5, refresh **Navigator → Expert Advisors**, then attach
   **PaperEMA_VirtualDemo** to a chart.
5. Enable Algo Trading. The chart comment and **Experts** tab identify the
   replay as virtual-only. With default inputs, the first virtual entry appears
   after about 32 seconds and reaches its simulated take-profit about 12
   seconds later; the replay then repeats.

This EA is separate from the web app. Reattaching it resets its virtual balance
and deterministic replay.
