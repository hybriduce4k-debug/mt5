# Terminal API contract (v1)

The browser UI consumes `MarketDataService`. The current implementation is
in-memory mock data; a server implementation should preserve these operations
and data shapes so the UI can switch adapters without changing workflows.

## Conventions

- Base path: `/api/v1`.
- JSON request and response bodies use the shared TypeScript types in `types/`.
- Times are Unix epoch milliseconds, matching `Tick`, `Candle`, `Position`,
  `Deal`, and `JournalEntry`.
- Successful reads return their resource directly (arrays for collections).
- Failures return a non-2xx status and
  `{ "error": { "code": "invalid_request", "message": "..." } }`.
- Authentication and broker credentials are server concerns. Never put broker
  secrets in browser code or expose them through this API.

## HTTP operations

| Operation | Request | Response |
| --- | --- | --- |
| `GET /symbols` | — | `SymbolInfo[]` |
| `GET /market/candles?symbol=EURUSD&timeframe=H1&limit=600` | — | `Candle[]`, oldest first |
| `GET /account` | — | `Account` |
| `GET /positions` | — | `Position[]` |
| `GET /orders?status=pending` | — | `PendingOrder[]` |
| `GET /history` | Optional `from`, `to`, `limit` query parameters | `Deal[]`, newest first |
| `POST /orders` | `OrderRequest` | Created `Position` or `PendingOrder` |
| `PATCH /positions/{id}` | `{ "sl": number, "tp": number }` | Updated `Position` |
| `POST /positions/{id}/close` | — | Closed `Deal` |
| `DELETE /orders/{id}` | — | `204 No Content` |

`OrderRequest.type` accepts `buy`, `sell`, `buy limit`, `sell limit`,
`buy stop`, or `sell stop`. `price` is required for pending orders and omitted
for market orders. `sl` and `tp` may be omitted or set to `0` to disable them.

## Live ticks

Connect to `GET /api/v1/market/ticks?symbols=EURUSD,GBPUSD` using a
WebSocket-upgrade request. The server sends one JSON message per tick:

```json
{
  "type": "tick",
  "data": {
    "symbol": "EURUSD",
    "bid": 1.0852,
    "ask": 1.08525,
    "time": 1795752000000
  }
}
```

Clients close the socket to unsubscribe. The server may send
`{ "type": "error", "error": { "code": "...", "message": "..." } }` before
closing when a subscription cannot be served.

## Adapter mapping

The operations map directly to `MarketDataService`: `getSymbols`,
`getCandles`, `getAccount`, `getPositions`, `getPending`, `getHistory`,
`placeOrder`, `modifyPosition`, `closePosition`, `cancelPending`, and
`subscribeTicks`. Order placement and position mutations must be authorized
and validated on the server; the mock adapter is for UI development only.
Replay speed and demo reset are optional mock-service controls and are not
part of the server adapter contract.
