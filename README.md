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

The Algo Trading switch controls a mock-only EMA(9/21) bot. By default it
trades EURUSD on M5 closed-candle crossovers with 0.01 lots, a 100-point stop
loss, a 200-point take profit, one open position, and a 20-point spread limit.
Open **Tools → Paper Bot Inputs** or click **EA Inputs** to change the settings,
choose replay speed, or reset the simulated account. The fixed mock candle
fixture and replay are deterministic; simulated profits and losses are not
guaranteed and do not represent broker activity.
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
