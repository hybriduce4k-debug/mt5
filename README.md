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

The proposed versioned REST/WebSocket contract is documented in
[docs/api-contract.md](./docs/api-contract.md). A future backend adapter should
implement the existing `MarketDataService` interface and this contract.
