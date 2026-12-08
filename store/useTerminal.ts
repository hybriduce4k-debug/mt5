import { create } from "zustand";
import { service } from "@/services";
import type { Account, Candle, Deal, JournalEntry, OrderRequest, PendingOrder, Position, Side, SymbolInfo, Tick, Timeframe } from "@/types";
import { DEFAULT_PAPER_BOT_SETTINGS, decidePaperBot, FAST_EMA_PERIOD, SLOW_EMA_PERIOD, type PaperBotSettings } from "./paperBotStrategy";

interface State {
  symbols: SymbolInfo[]; ticks: Record<string, Tick>; symbol: string; tf: Timeframe; candles: Candle[];
  account: Account | null; positions: Position[]; pending: PendingOrder[]; history: Deal[]; journal: JournalEntry[];
  paperBotEnabled: boolean; paperBotSettings: PaperBotSettings;
  init(): () => void; setSymbol(s: string): Promise<void>; setTf(tf: Timeframe): Promise<void>;
  order(r: OrderRequest): Promise<void>; modify(id: number, sl: number, tp: number): Promise<void>; close(id: number): Promise<void>; cancel(id: number): Promise<void>;
  refreshTrading(): Promise<void>;
  setPaperBotEnabled(enabled: boolean): void;
  setPaperBotSettings(settings: PaperBotSettings): void;
  resetPaperDemo(): Promise<void>;
}

export const useTerminal = create<State>((set, get) => {
  const processedBars = new Map<string, number>();
  const ordersInFlight = new Set<string>();

  const evaluatePaperBot = (tick: Tick, info: SymbolInfo) => {
    const settings = get().paperBotSettings;
    if (tick.symbol !== settings.symbol || ordersInFlight.has(tick.symbol)) return;

    ordersInFlight.add(tick.symbol);
    void (async () => {
      try {
        if (service.executionMode !== "simulation") {
          throw new Error("The EMA bot is restricted to the simulated trading service.");
        }
        if (!get().paperBotEnabled) return;
        const [candles, openPositions] = await Promise.all([
          service.getCandles(settings.symbol, settings.timeframe, 600),
          service.getPositions(),
        ]);
        if (!get().paperBotEnabled) return;
        const currentSettings = get().paperBotSettings;
        if (currentSettings.symbol !== settings.symbol || currentSettings.timeframe !== settings.timeframe) return;
        const closedCandles = candles.slice(0, -1);
        const latestClosedCandle = closedCandles[closedCandles.length - 1];
        if (!latestClosedCandle || processedBars.get(settings.symbol) === latestClosedCandle.t) return;
        processedBars.set(settings.symbol, latestClosedCandle.t);

        const spreadPoints = (tick.ask - tick.bid) / info.point;
        const decision = decidePaperBot(closedCandles, openPositions, currentSettings, spreadPoints);
        if (decision.action === "hold") {
          set(state => ({
            journal: [{
              time: Date.now(),
              message: `Paper bot: HOLD ${settings.symbol} — ${decision.reason}`,
            }, ...state.journal],
          }));
          return;
        }

        const side: Side = decision.action;
        const entry = side === "buy" ? tick.ask : tick.bid;
        const roundPrice = (value: number) => Number(value.toFixed(info.digits));
        const request: OrderRequest = {
          symbol: settings.symbol,
          type: side,
          volume: currentSettings.volume,
          sl: roundPrice(entry + (side === "buy" ? -info.point * currentSettings.stopLossPoints : info.point * currentSettings.stopLossPoints)),
          tp: roundPrice(entry + (side === "buy" ? info.point * currentSettings.takeProfitPoints : -info.point * currentSettings.takeProfitPoints)),
          comment: `Paper EMA(${FAST_EMA_PERIOD}/${SLOW_EMA_PERIOD}) bot`,
        };
        await get().order(request);
        set(state => ({
          journal: [{
            time: Date.now(),
            message: `Paper bot: ${side.toUpperCase()} ${currentSettings.volume} ${settings.symbol}; ${decision.reason} SL ${request.sl}, TP ${request.tp}`,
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
    paperBotSettings: DEFAULT_PAPER_BOT_SETTINGS,
    init() {
      let off = () => {};
      service.setReplaySpeed?.(get().paperBotSettings.replaySpeed);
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
      processedBars.clear();
      set(state => ({
        paperBotEnabled: enabled,
        journal: [{
          time: Date.now(),
          message: enabled
            ? `Paper EMA(9/21) bot started on ${state.paperBotSettings.symbol} ${state.paperBotSettings.timeframe}: ${state.paperBotSettings.volume} lot, SL ${state.paperBotSettings.stopLossPoints} points, TP ${state.paperBotSettings.takeProfitPoints} points, max ${state.paperBotSettings.maxOpenPositions} position(s), spread <= ${state.paperBotSettings.maxSpreadPoints} points.`
            : "Paper trading bot stopped. Existing simulated positions remain open.",
        }, ...state.journal],
      }));
    },
    setPaperBotSettings(settings) {
      service.setReplaySpeed?.(settings.replaySpeed);
      processedBars.clear();
      set(state => ({
        paperBotSettings: settings,
        journal: [{
          time: Date.now(),
          message: `Paper bot inputs updated: ${settings.symbol} ${settings.timeframe}, ${settings.volume} lot, SL ${settings.stopLossPoints}, TP ${settings.takeProfitPoints}, max ${settings.maxOpenPositions}, spread <= ${settings.maxSpreadPoints} points, replay ${settings.replaySpeed}x.`,
        }, ...state.journal],
      }));
    },
    async resetPaperDemo() {
      if (service.executionMode !== "simulation" || !service.resetSimulation) {
        throw new Error("Reset is only available for the mock simulation service.");
      }
      processedBars.clear();
      set(state => ({
        paperBotEnabled: false,
        journal: [{ time: Date.now(), message: "Paper bot stopped and simulated demo account reset to 10,000.00." }, ...state.journal],
      }));
      await service.resetSimulation();
      await get().refreshTrading();
      await get().setSymbol(get().symbol);
    },
  };
});
