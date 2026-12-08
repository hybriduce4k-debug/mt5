import type { Account, Candle, Deal, OrderRequest, PendingOrder, Position, SymbolInfo, Tick, Timeframe } from "@/types";
/** The UI talks only to this interface. Swap MockMarketDataService for a REST/WebSocket implementation later. */
export interface MarketDataService {
  readonly executionMode: "simulation" | "live";
  getSymbols(): Promise<SymbolInfo[]>;
  subscribeTicks(symbols: string[], cb: (t: Tick) => void): () => void;
  getCandles(symbol: string, tf: Timeframe, count: number): Promise<Candle[]>;
  getAccount(): Promise<Account>;
  getPositions(): Promise<Position[]>;
  getPending(): Promise<PendingOrder[]>;
  getHistory(): Promise<Deal[]>;
  placeOrder(r: OrderRequest): Promise<Position | PendingOrder>;
  modifyPosition(id: number, sl: number, tp: number): Promise<void>;
  closePosition(id: number): Promise<Deal>;
  cancelPending(id: number): Promise<void>;
  setReplaySpeed?(speed: number): void;
  resetSimulation?(): Promise<void>;
}
