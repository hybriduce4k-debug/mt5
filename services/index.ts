import type { MarketDataService } from "./MarketDataService";
import { MockMarketDataService } from "./MockMarketDataService";
// Backend step: return new RestMarketDataService(process.env.NEXT_PUBLIC_API_URL!) here instead.
export const service: MarketDataService = new MockMarketDataService();
