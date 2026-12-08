import type { Account, Candle, Deal, OrderRequest, PendingOrder, PendingType, Position, Side, SymbolInfo, Tick, Timeframe } from "@/types";
import { TIMEFRAMES } from "@/types";
import type { MarketDataService } from "./MarketDataService";

const MINUTES: Record<Timeframe, number> = { M1:1,M2:2,M3:3,M4:4,M5:5,M6:6,M10:10,M12:12,M15:15,M20:20,M30:30,H1:60,H2:120,H3:180,H4:240,H6:360,H8:480,H12:720,D1:1440,W1:10080,MN:43200 };
interface Sym extends SymbolInfo { mid: number; vol: number; spread: number }
const SEED: [string, number, number, number, number][] = [
  ["EURUSD",1.1095,5,1e5,.00012],["GBPUSD",1.3001,5,1e5,.00015],["USDCHF",.8702,5,1e5,.0001],["USDJPY",148.2,3,1e3,.02],
  ["USDCNH",7.11,3,1e5,.001],["AUDUSD",.674,5,1e5,.0001],["NZDUSD",.621,5,1e5,.0001],["USDCAD",1.354,5,1e5,.00012],
  ["USDSEK",10.12,3,1e5,.002],["SP500m",3936.7,1,1,3],["AMD",110.5,2,1,.8],["MSFT",420.5,2,1,1.4],["INTC",34.5,2,1,.25],
];
export class MockMarketDataService implements MarketDataService {
  readonly executionMode = "simulation" as const;
  private demoLogin = 10547291;
  private demoServer = "Tradex-Demo";
  private syms = new Map<string, Sym>(SEED.map(([name, mid, digits, contractSize, vol]) => [name, { name, mid, digits, contractSize, vol, point: 10 ** -digits, spread: vol * 0.4 }]));
  private candles = new Map<string, Candle[]>();
  private positions: Position[] = [];
  private pending: PendingOrder[] = [];
  private history: Deal[] = [];
  private balance = 10000;
  private nextId = 1000001;
  private subs = new Set<(t: Tick) => void>();
  private timer?: ReturnType<typeof setInterval>;
  private replaySpeed = 30;
  private simulationTime = Date.now();
  private randomState = 0x5eed1234;
  private bridgeQueue: Promise<void> = Promise.resolve();
  private bridgeFailureLogged = false;

  constructor() {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tradexAccount") === "demo") {
        const login = Number(params.get("tradexLogin"));
        if (Number.isSafeInteger(login) && login > 0) this.demoLogin = login;
        const server = params.get("tradexServer");
        if (server) this.demoServer = server;
      }
      window.addEventListener("message", event => {
        if (event.origin !== "http://localhost:4173" && event.origin !== "http://127.0.0.1:4173") return;
        const payload = event.data as { type?: string; accountKind?: string; login?: number } | null;
        if (payload?.type !== "tradex-demo-account-request" || payload.accountKind !== "demo" || payload.login !== this.demoLogin) return;
        void this.publishDemoAccountSnapshot();
      });
    }
  }

  private publishToTradex(payload: Record<string, unknown>) {
    if (typeof window === "undefined") return;
    const message = {
      accountKind: "demo",
      login: this.demoLogin,
      server: this.demoServer,
      ...payload,
    };
    if (window.opener) window.opener.postMessage(message, "*");
    const bridgeUrl = process.env.NEXT_PUBLIC_TRADEX_BRIDGE_URL || "http://localhost:4173";
    this.bridgeQueue = this.bridgeQueue.then(async () => {
      try {
        const response = await fetch(`${bridgeUrl}/api/demo/bridge`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(message),
        });
        if (!response.ok) throw new Error(`Tradex Demo bridge returned HTTP ${response.status}.`);
        this.bridgeFailureLogged = false;
      } catch (reason) {
        if (!this.bridgeFailureLogged) {
          console.error("Could not publish simulated account data to Tradex Demo:", reason);
          this.bridgeFailureLogged = true;
        }
      }
    });
  }

  private async publishDemoAccountSnapshot() {
    const account = await this.getAccount();
    this.publishToTradex({
      type: "tradex-demo-account-snapshot",
      balance: account.balance,
      equity: account.equity,
      margin: account.margin,
      freeMargin: account.freeMargin,
      profit: account.profit,
      positions: await this.getPositions(),
      pending: await this.getPending(),
    });
  }

  private s(name: string) { const s = this.syms.get(name); if (!s) throw new Error("Unknown symbol " + name); return s; }
  private tick(s: Sym): Tick { return { symbol: s.name, bid: s.mid, ask: s.mid + s.spread, time: this.simulationTime }; }
  private profit(p: Position) { const s = this.s(p.symbol); return (p.type === "buy" ? s.mid - p.price : p.price - (s.mid + s.spread)) * p.volume * s.contractSize; }
  private random() {
    this.randomState = (1664525 * this.randomState + 1013904223) >>> 0;
    return this.randomState / 0x100000000;
  }

  private start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.simulationTime += 500 * this.replaySpeed;
      for (const s of this.syms.values()) {
        if (this.random() > 0.65) continue;
        s.mid += (this.random() - 0.5) * s.vol * Math.sqrt(this.replaySpeed);
        this.feed(s);
        this.subs.forEach(cb => cb(this.tick(s)));
      }
      this.checkOrders();
      if (this.positions.length) void this.publishDemoAccountSnapshot();
    }, 500);
  }
  private feed(s: Sym) {
    for (const tf of TIMEFRAMES) {
      const a = this.candles.get(s.name + "|" + tf); if (!a) continue;
      let c = a[a.length - 1]; const ms = MINUTES[tf] * 6e4;
      while (this.simulationTime >= c.t + ms) {
        c = { t: c.t + ms, o: s.mid, h: s.mid, l: s.mid, c: s.mid };
        a.push(c);
      }
      c.c = s.mid; c.h = Math.max(c.h, s.mid); c.l = Math.min(c.l, s.mid);
    }
  }
  private checkOrders() {
    for (const p of [...this.positions]) {
      const s = this.s(p.symbol), buy = p.type === "buy", px = buy ? s.mid : s.mid + s.spread;
      if (p.trail) { const n = buy ? s.mid - 30 * s.vol : s.mid + s.spread + 30 * s.vol; if (!p.sl || (buy ? n > p.sl : n < p.sl)) p.sl = n; }
      if ((p.sl && (buy ? px <= p.sl : px >= p.sl)) || (p.tp && (buy ? px >= p.tp : px <= p.tp))) void this.closePosition(p.id);
    }
    for (const o of [...this.pending]) {
      const s = this.s(o.symbol), [side, kind] = o.type.split(" ") as [Side, string], px = side === "buy" ? s.mid + s.spread : s.mid;
      const hit = kind === "limit" ? (side === "buy" ? px <= o.price : px >= o.price) : (side === "buy" ? px >= o.price : px <= o.price);
      if (hit) { this.pending = this.pending.filter(x => x.id !== o.id); void this.placeOrder({ symbol: o.symbol, type: side, volume: o.volume, sl: o.sl, tp: o.tp }); }
    }
  }

  async getSymbols() { return [...this.syms.values()].map(({ name, digits, contractSize, point }) => ({ name, digits, contractSize, point })); }
  subscribeTicks(symbols: string[], cb: (t: Tick) => void) {
    const f = (t: Tick) => { if (symbols.includes(t.symbol)) cb(t); };
    this.subs.add(f); this.start(); symbols.forEach(n => cb(this.tick(this.s(n))));
    return () => { this.subs.delete(f); };
  }
  async getCandles(symbol: string, tf: Timeframe, count: number) {
    const key = symbol + "|" + tf, hit = this.candles.get(key); if (hit) return hit.slice(-count);
    const s = this.s(symbol), m = MINUTES[tf], vol = s.vol * Math.sqrt(m) * 1.6, a: Candle[] = [];
    const length = Math.max(count, 600);
    const interval = m * 6e4;
    const t0 = Math.floor(this.simulationTime / interval) * interval;
    const flatPrice = s.mid - vol * 2.5;
    const closes = Array.from({ length }, (_, index) => {
      if (index < length - 61) return s.mid + Math.sin(index * 0.13) * vol * 2 + Math.cos(index * 0.037) * vol;
      if (index === length - 2) return flatPrice + vol * 1.5;
      if (index === length - 1) return s.mid;
      return flatPrice + (length - 2 - index) * vol * 0.02;
    });
    for (let index = 0; index < length; index++) {
      const open = index ? closes[index - 1] : closes[index];
      const close = closes[index];
      a.push({
        t: t0 - (length - index - 1) * interval,
        o: open,
        h: Math.max(open, close) + vol * 0.15,
        l: Math.min(open, close) - vol * 0.15,
        c: close,
      });
    }
    this.candles.set(key, a); return a.slice(-count);
  }
  async getAccount(): Promise<Account> {
    let f = 0, m = 0; for (const p of this.positions) { f += this.profit(p); m += p.volume * this.s(p.symbol).contractSize * p.price / 100; }
    const equity = this.balance + f;
    return { login: this.demoLogin, server: this.demoServer, accountKind: "demo", balance: this.balance, equity, margin: m, freeMargin: equity - m, marginLevel: m ? equity / m * 100 : 0, profit: f };
  }
  async getPositions() { return this.positions.map(p => ({ ...p })); }
  async getPending() { return this.pending.map(o => ({ ...o })); }
  async getHistory() { return this.history.map(d => ({ ...d })); }
  async placeOrder(r: OrderRequest) {
    if (r.comment?.includes("Paper EMA(9/21) bot")) {
      if (!Number.isFinite(r.sl) || !Number.isFinite(r.tp) || (r.sl ?? 0) <= 0 || (r.tp ?? 0) <= 0) throw new Error("Stop-loss and take-profit are required for the paper bot.");
    }
    const s = this.s(r.symbol), base = { id: this.nextId++, symbol: r.symbol, volume: r.volume, sl: r.sl ?? 0, tp: r.tp ?? 0, time: Date.now() };
    if (r.type === "buy" || r.type === "sell") {
      const p: Position = { ...base, type: r.type, price: r.type === "buy" ? s.mid + s.spread : s.mid, comment: r.comment };
      this.positions.push(p);
      this.publishToTradex({ type: "tradex-demo-order-opened", order: { ...p } });
      void this.publishDemoAccountSnapshot();
      return { ...p };
    }
    if (!r.price) throw new Error("Pending orders need a price");
    const o: PendingOrder = { ...base, type: r.type as PendingType, price: r.price }; this.pending.push(o);
    this.publishToTradex({ type: "tradex-demo-order-opened", order: { ...o } });
    void this.publishDemoAccountSnapshot();
    return { ...o };
  }
  async modifyPosition(id: number, sl: number, tp: number) {
    const p = this.positions.find(x => x.id === id);
    if (p) {
      p.sl = sl;
      p.tp = tp;
      this.publishToTradex({ type: "tradex-demo-order-modified", order: { ...p } });
      void this.publishDemoAccountSnapshot();
    }
  }
  async closePosition(id: number) {
    const i = this.positions.findIndex(x => x.id === id); if (i < 0) throw new Error("No such position");
    const [p] = this.positions.splice(i, 1), s = this.s(p.symbol), profit = this.profit(p);
    this.balance += profit; const d: Deal = { ...p, closePrice: p.type === "buy" ? s.mid : s.mid + s.spread, closeTime: Date.now(), profit };
    this.history.unshift(d);
    this.publishToTradex({ type: "tradex-demo-deal-closed", deal: { ...d }, balance: this.balance });
    void this.publishDemoAccountSnapshot();
    return d;
  }
  async cancelPending(id: number) {
    const cancelled = this.pending.find(o => o.id === id);
    this.pending = this.pending.filter(o => o.id !== id);
    if (cancelled) {
      this.publishToTradex({ type: "tradex-demo-order-cancelled", order: { ...cancelled } });
      void this.publishDemoAccountSnapshot();
    }
  }
  setReplaySpeed(speed: number) {
    if (![1, 10, 30, 60].includes(speed)) throw new Error("Replay speed must be 1x, 10x, 30x or 60x.");
    this.replaySpeed = speed;
  }
  async resetSimulation() {
    this.positions = [];
    this.pending = [];
    this.history = [];
    this.balance = 10000;
    this.nextId = 1000001;
    this.simulationTime = Date.now();
    this.randomState = 0x5eed1234;
    this.candles.clear();
    this.syms = new Map(SEED.map(([name, mid, digits, contractSize, vol]) => [
      name,
      { name, mid, digits, contractSize, vol, point: 10 ** -digits, spread: vol * 0.4 },
    ]));
    await this.publishDemoAccountSnapshot();
  }
}
