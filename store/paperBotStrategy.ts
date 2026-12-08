import type { Candle, Position, Side, Timeframe } from "@/types";

export interface PaperBotSettings {
  symbol: string;
  timeframe: Timeframe;
  volume: number;
  stopLossPoints: number;
  takeProfitPoints: number;
  maxOpenPositions: number;
  maxSpreadPoints: number;
  replaySpeed: number;
}

export const FAST_EMA_PERIOD = 9;
export const SLOW_EMA_PERIOD = 21;

export const DEFAULT_PAPER_BOT_SETTINGS: PaperBotSettings = {
  symbol: "EURUSD",
  timeframe: "M5",
  volume: 0.01,
  stopLossPoints: 100,
  takeProfitPoints: 200,
  maxOpenPositions: 1,
  maxSpreadPoints: 20,
  replaySpeed: 30,
};

export interface PaperBotDecision {
  action: Side | "hold";
  reason: string;
}

function ema(values: number[], period: number) {
  const multiplier = 2 / (period + 1);
  return values.reduce<number[]>((result, value, index) => {
    result.push(index === 0 ? value : value * multiplier + result[index - 1] * (1 - multiplier));
    return result;
  }, []);
}

export function decidePaperBot(
  closedCandles: Candle[],
  openPositions: Position[],
  settings: PaperBotSettings,
  spreadPoints: number,
): PaperBotDecision {
  if (openPositions.filter(position => position.symbol === settings.symbol).length >= settings.maxOpenPositions) {
    return { action: "hold", reason: "Maximum open positions reached; exits are managed by stop-loss and take-profit." };
  }
  if (spreadPoints > settings.maxSpreadPoints) {
    return { action: "hold", reason: `Spread ${spreadPoints.toFixed(1)} points exceeds the ${settings.maxSpreadPoints}-point limit.` };
  }
  if (closedCandles.length < 22) {
    return { action: "hold", reason: "Waiting for at least 22 closed candles." };
  }

  const closes = closedCandles.map(candle => candle.c);
  const fast = ema(closes, FAST_EMA_PERIOD);
  const slow = ema(closes, SLOW_EMA_PERIOD);
  const previousDifference = fast[fast.length - 2] - slow[slow.length - 2];
  const difference = fast[fast.length - 1] - slow[slow.length - 1];

  if (previousDifference <= 0 && difference > 0) {
    return { action: "buy", reason: "EMA(9) crossed above EMA(21) on a closed candle." };
  }
  if (previousDifference >= 0 && difference < 0) {
    return { action: "sell", reason: "EMA(9) crossed below EMA(21) on a closed candle." };
  }
  return { action: "hold", reason: "No EMA(9/21) crossover on the latest closed candle." };
}
