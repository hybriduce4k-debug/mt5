import type { Account, Candle, Deal, OrderRequest, PendingOrder, PendingType, Position, Side, SymbolInfo, Tick, Timeframe } from "@/types";
import { TIMEFRAMES } from "@/types";
import type { MarketDataService } from "./MarketDataService";

const MINUTES: Record<Timeframe, number> = { M1:1,M2:2,M3:3,M4:4,M5:5,M6:6,M10:10,M12:12,M15:15,M20:20,M30:30,H1:60,H2:120,H3:180,H4:240,H6:360,H8:480,H12:720,D1:1440,W1:10080,MN:43200 };
interface Sym extends SymbolInfo { mid: number; vol: number; spread: number }
const SEED: [string, number, number, number, number][] = [["EURUSD",1.0852,5,1e5,.00012],["GBPUSD",1.271,5,1e5,.00015],["USDJPY",149.85,3,1e3,.02],["AUDUSD",.654,5,1e5,.0001],["USDCAD",1.359,5,1e5,.00012],["XAUUSD",2035.5,2,100,.5],["BTCUSD",43250,2,1,15],["US30",37500,1,1,3]];

export class MockMarketDataService implements MarketDataService {
  readonly executionMode = "simulation" as const;
  private syms = new Map<string, Sym>(SEED.map(([name, mid, digits, contractSize, vol]) => [name, { name, mid, digits, contractSize, vol, point: 10 ** -digits, spread: vol * 0.4 }]));
  private candles = new Map<string, Candle[]>();
  private positions: Position[] = [];
  private pending: PendingOrder[] = [];
  private history: Deal[] = [];
  private balance = 10000;
  private nextId = 1000001;
  private subs = new Set<(t: Tick) => void>();
  private timer?: ReturnType<typeof setInterval>;

  private s(name: string) { const s = this.syms.get(name); if (!s) throw new Error("Unknown symbol " + name); return s; }
  private tick(s: Sym): Tick { return { symbol: s.name, bid: s.mid, ask: s.mid + s.spread, time: Date.now() }; }
  private profit(p: Position) { const s = this.s(p.symbol); return (p.type === "buy" ? s.mid - p.price : p.price - (s.mid + s.spread)) * p.volume * s.contractSize; }

  private start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      for (const s of this.syms.values()) {
        if (Math.random() > 0.65) continue;
        s.mid += (Math.random() - 0.5) * s.vol;
        this.feed(s);
        this.subs.forEach(cb => cb(this.tick(s)));
      }
      this.checkOrders();
    }, 500);
  }
  private feed(s: Sym) {
    for (const tf of TIMEFRAMES) {
      const a = this.candles.get(s.name + "|" + tf); if (!a) continue;
      let c = a[a.length - 1]; const ms = MINUTES[tf] * 6e4;
      if (Date.now() >= c.t + ms) { c = { t: c.t + ms, o: s.mid, h: s.mid, l: s.mid, c: s.mid }; a.push(c); }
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
    let p = s.mid; const t0 = Math.floor(Date.now() / 6e4 / m) * m * 6e4;
    for (let n = 0; n < Math.max(count, 600); n++) { const o = p - (Math.random() - 0.5) * vol * 2; a.push({ t: t0 - n * m * 6e4, o, h: Math.max(o, p) + Math.random() * vol, l: Math.min(o, p) - Math.random() * vol, c: p }); p = o; }
    a.reverse(); this.candles.set(key, a); return a.slice(-count);
  }
  async getAccount(): Promise<Account> {
    let f = 0, m = 0; for (const p of this.positions) { f += this.profit(p); m += p.volume * this.s(p.symbol).contractSize * p.price / 100; }
    const equity = this.balance + f;
    return { login: 10547291, server: "MetaQuotes-Demo", balance: this.balance, equity, margin: m, freeMargin: equity - m, marginLevel: m ? equity / m * 100 : 0, profit: f };
  }
  async getPositions() { return this.positions.map(p => ({ ...p })); }
  async getPending() { return this.pending.map(o => ({ ...o })); }
  async getHistory() { return this.history.map(d => ({ ...d })); }
  async placeOrder(r: OrderRequest) {
    const s = this.s(r.symbol), base = { id: this.nextId++, symbol: r.symbol, volume: r.volume, sl: r.sl ?? 0, tp: r.tp ?? 0, time: Date.now() };
    if (r.type === "buy" || r.type === "sell") { const p: Position = { ...base, type: r.type, price: r.type === "buy" ? s.mid + s.spread : s.mid, comment: r.comment }; this.positions.push(p); return { ...p }; }
    if (!r.price) throw new Error("Pending orders need a price");
    const o: PendingOrder = { ...base, type: r.type as PendingType, price: r.price }; this.pending.push(o); return { ...o };
  }
  async modifyPosition(id: number, sl: number, tp: number) { const p = this.positions.find(x => x.id === id); if (p) { p.sl = sl; p.tp = tp; } }
  async closePosition(id: number) {
    const i = this.positions.findIndex(x => x.id === id); if (i < 0) throw new Error("No such position");
    const [p] = this.positions.splice(i, 1), s = this.s(p.symbol), profit = this.profit(p);
    this.balance += profit; const d: Deal = { ...p, closePrice: p.type === "buy" ? s.mid : s.mid + s.spread, closeTime: Date.now(), profit };
    this.history.unshift(d); return d;
  }
  async cancelPending(id: number) { this.pending = this.pending.filter(o => o.id !== id); }
}
