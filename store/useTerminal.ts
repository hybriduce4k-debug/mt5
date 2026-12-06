import { create } from "zustand";
import { service } from "@/services";
import type { Account, Candle, Deal, JournalEntry, OrderRequest, PendingOrder, Position, Side, SymbolInfo, Tick, Timeframe } from "@/types";

const PAPER_BOT_VOLUME = 0.01;
const FAST_EMA_PERIOD = 9;
const SLOW_EMA_PERIOD = 21;

interface EmaTracker {
  fast: number;
  slow: number;
  samples: number;
}

function nextEma(previous: number, price: number, period: number) {
  return previous + (2 / (period + 1)) * (price - previous);
}

interface State {
  symbols: SymbolInfo[]; ticks: Record<string, Tick>; symbol: string; tf: Timeframe; candles: Candle[];
  account: Account | null; positions: Position[]; pending: PendingOrder[]; history: Deal[]; journal: JournalEntry[];
  paperBotEnabled: boolean;
  init(): () => void; setSymbol(s: string): Promise<void>; setTf(tf: Timeframe): Promise<void>;
  order(r: OrderRequest): Promise<void>; modify(id: number, sl: number, tp: number): Promise<void>; close(id: number): Promise<void>; cancel(id: number): Promise<void>;
  refreshTrading(): Promise<void>;
  setPaperBotEnabled(enabled: boolean): void;
}

export const useTerminal = create<State>((set, get) => {
  const trackers = new Map<string, EmaTracker>();
  const ordersInFlight = new Set<string>();

  const evaluatePaperBot = (tick: Tick, info: SymbolInfo) => {
    const price = (tick.bid + tick.ask) / 2;
    const tracker = trackers.get(tick.symbol);
    if (!tracker) {
      trackers.set(tick.symbol, { fast: price, slow: price, samples: 1 });
      return;
    }

    const previousDifference = tracker.fast - tracker.slow;
    const fast = nextEma(tracker.fast, price, FAST_EMA_PERIOD);
    const slow = nextEma(tracker.slow, price, SLOW_EMA_PERIOD);
    const samples = tracker.samples + 1;
    trackers.set(tick.symbol, { fast, slow, samples });
    if (samples < SLOW_EMA_PERIOD) return;

    const difference = fast - slow;
    const side: Side | null = previousDifference <= 0 && difference > 0
      ? "buy"
      : previousDifference >= 0 && difference < 0
        ? "sell"
        : null;
    if (!side || ordersInFlight.has(tick.symbol)) return;

    ordersInFlight.add(tick.symbol);
    void (async () => {
      try {
        if (service.executionMode !== "simulation") {
          throw new Error("The EMA bot is restricted to the simulated trading service.");
        }
        if (!get().paperBotEnabled) return;
        const openPositions = await service.getPositions();
        if (!get().paperBotEnabled || openPositions.some(position => position.symbol === tick.symbol)) return;

        const entry = side === "buy" ? tick.ask : tick.bid;
        const spread = tick.ask - tick.bid;
        const stopDistance = Math.max(info.point * 100, spread * 20);
        const targetDistance = Math.max(info.point * 200, spread * 40);
        const roundPrice = (value: number) => Number(value.toFixed(info.digits));
        const request: OrderRequest = {
          symbol: tick.symbol,
          type: side,
          volume: PAPER_BOT_VOLUME,
          sl: roundPrice(entry + (side === "buy" ? -stopDistance : stopDistance)),
          tp: roundPrice(entry + (side === "buy" ? targetDistance : -targetDistance)),
          comment: `Paper EMA(${FAST_EMA_PERIOD}/${SLOW_EMA_PERIOD}) bot`,
        };
        await get().order(request);
        set(state => ({
          journal: [{
            time: Date.now(),
            message: `Paper bot: EMA(${FAST_EMA_PERIOD}/${SLOW_EMA_PERIOD}) ${side} ${PAPER_BOT_VOLUME} ${tick.symbol}; SL ${request.sl}, TP ${request.tp}`,
          }, ...state.journal],
        }));
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : String(reason);
        set(state => ({
          journal: [{ time: Date.now(), message: `Paper bot order failed: ${message}` }, ...state.journal],
        }));
      } finally {
        ordersInFlight.delete(tick.symbol);
      }
    })();
  };

  return {
    symbols: [],
    ticks: {},
    symbol: "EURUSD",
    tf: "M5",
    candles: [],
    account: null,
    positions: [],
    pending: [],
    history: [],
    journal: [],
    paperBotEnabled: false,
    init() {
      let off = () => {};
      service.getSymbols().then(async symbols => {
        set({ symbols });
        off = service.subscribeTicks(symbols.map(item => item.name), tick => {
          set(state => ({ ticks: { ...state.ticks, [tick.symbol]: tick } }));
          const info = symbols.find(item => item.name === tick.symbol);
          if (info && get().paperBotEnabled) evaluatePaperBot(tick, info);
        });
        await get().setSymbol(get().symbol);
        await get().refreshTrading();
      });
      const id = setInterval(() => {
        void get().refreshTrading();
        void service.getCandles(get().symbol, get().tf, 600).then(candles => set({ candles }));
      }, 500);
      return () => {
        off();
        clearInterval(id);
      };
    },
    async setSymbol(symbol) {
      set({ symbol, candles: await service.getCandles(symbol, get().tf, 600) });
    },
    async setTf(tf) {
      set({ tf, candles: await service.getCandles(get().symbol, tf, 600) });
    },
    async order(request) {
      await service.placeOrder(request);
      set(state => ({
        journal: [{ time: Date.now(), message: `${request.type} ${request.volume} ${request.symbol} placed` }, ...state.journal],
      }));
      await get().refreshTrading();
    },
    async modify(id, sl, tp) {
      await service.modifyPosition(id, sl, tp);
      set(state => ({
        journal: [{ time: Date.now(), message: `Position ${id} protection updated` }, ...state.journal],
      }));
      await get().refreshTrading();
    },
    async close(id) {
      await service.closePosition(id);
      set(state => ({
        journal: [{ time: Date.now(), message: `Position ${id} closed` }, ...state.journal],
      }));
      await get().refreshTrading();
    },
    async cancel(id) {
      await service.cancelPending(id);
      set(state => ({
        journal: [{ time: Date.now(), message: `Pending order ${id} cancelled` }, ...state.journal],
      }));
      await get().refreshTrading();
    },
    async refreshTrading() {
      const [account, positions, pending, history] = await Promise.all([
        service.getAccount(),
        service.getPositions(),
        service.getPending(),
        service.getHistory(),
      ]);
      set({ account, positions, pending, history });
    },
    setPaperBotEnabled(enabled) {
      if (enabled && service.executionMode !== "simulation") {
        set(state => ({
          paperBotEnabled: false,
          journal: [{
            time: Date.now(),
            message: "Paper bot was not started: the active trading service is not in simulation mode.",
          }, ...state.journal],
        }));
        return;
      }
      trackers.clear();
      set(state => ({
        paperBotEnabled: enabled,
        journal: [{
          time: Date.now(),
          message: enabled
            ? `Paper EMA(${FAST_EMA_PERIOD}/${SLOW_EMA_PERIOD}) bot started: max ${PAPER_BOT_VOLUME} lot, one position per symbol, stop-loss and take-profit required.`
            : "Paper trading bot stopped. Existing simulated positions remain open.",
        }, ...state.journal],
      }));
    },
  };
});
