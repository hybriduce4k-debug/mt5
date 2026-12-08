export const TIMEFRAMES = ["M1","M2","M3","M4","M5","M6","M10","M12","M15","M20","M30","H1","H2","H3","H4","H6","H8","H12","D1","W1","MN"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];
export type Side = "buy" | "sell";
export type PendingType = "buy limit" | "sell limit" | "buy stop" | "sell stop";
export interface SymbolInfo { name: string; digits: number; contractSize: number; point: number }
export interface Tick { symbol: string; bid: number; ask: number; time: number }
export interface Candle { t: number; o: number; h: number; l: number; c: number }
export interface Position { id: number; symbol: string; type: Side; volume: number; price: number; sl: number; tp: number; time: number; trail?: boolean; comment?: string }
export interface PendingOrder { id: number; symbol: string; type: PendingType; volume: number; price: number; sl: number; tp: number; time: number }
export interface Deal extends Position { closePrice: number; closeTime: number; profit: number }
export interface Account { login: number; server: string; accountKind: "demo"; balance: number; equity: number; margin: number; freeMargin: number; marginLevel: number; profit: number }
export interface OrderRequest { symbol: string; type: Side | PendingType; volume: number; price?: number; sl?: number; tp?: number; comment?: string }
export interface JournalEntry { time: number; message: string }
