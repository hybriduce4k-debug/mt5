#property strict
#property version   "1.00"
#property description "Deterministic virtual-only EMA crossover presentation EA. Sends no broker orders."

input double InpVirtualLots = 0.01;
input int InpStopLossPoints = 100;
input int InpTakeProfitPoints = 200;
input int InpMaxSpreadPoints = 20;
input double InpVirtualStartBalance = 10000.0;
input int InpReplayIntervalSeconds = 1;
input int InpPresentationSpreadPoints = 8;

const int FAST_EMA_PERIOD = 9;
const int SLOW_EMA_PERIOD = 21;
const int MINIMUM_SIGNAL_BARS = 22;
const int REPLAY_CYCLE_BARS = 100;

double g_basePrice = 0.0;
double g_fastEma = 0.0;
double g_slowEma = 0.0;
double g_virtualBalance = 0.0;
double g_entryPrice = 0.0;
double g_stopLoss = 0.0;
double g_takeProfit = 0.0;
double g_lastBid = 0.0;
double g_lastAsk = 0.0;
double g_lastVirtualProfit = 0.0;
int g_replayStep = 0;
int g_processedBars = 0;
int g_tradeNumber = 0;
bool g_emaReady = false;
bool g_positionOpen = false;
bool g_positionIsBuy = false;
bool g_profitErrorLogged = false;
string g_status = "Starting deterministic presentation replay.";
string g_activeStopLine = "";
string g_activeTakeLine = "";

double GetReplayBid()
{
   int phase = g_replayStep % REPLAY_CYCLE_BARS;
   double offsetPoints = 0.0;

   if(phase < 25)
      offsetPoints = -150.0 - phase * 8.0;
   else if(phase < 65)
      offsetPoints = -350.0 + (phase - 25) * 18.0;
   else
      offsetPoints = 370.0 - (phase - 65) * 18.0;

   return NormalizeDouble(g_basePrice + offsetPoints * _Point, _Digits);
}

bool CalculateVirtualProfit(const bool isBuy,
                            const double entryPrice,
                            const double exitPrice,
                            double &profit)
{
   ENUM_ORDER_TYPE orderType = isBuy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   if(OrderCalcProfit(orderType, _Symbol, InpVirtualLots, entryPrice, exitPrice, profit))
   {
      g_profitErrorLogged = false;
      return true;
   }

   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   if(tickSize > 0.0 && tickValue > 0.0)
   {
      double direction = isBuy ? 1.0 : -1.0;
      profit = direction * (exitPrice - entryPrice) / tickSize * tickValue * InpVirtualLots;
      g_profitErrorLogged = false;
      return true;
   }

   if(!g_profitErrorLogged)
   {
      PrintFormat("Virtual P/L unavailable for %s; no broker order was sent. Error %d.",
                  _Symbol, GetLastError());
      g_profitErrorLogged = true;
   }
   return false;
}

void DrawLevel(const string name, const double price, const color lineColor)
{
   if(!ObjectCreate(0, name, OBJ_HLINE, 0, 0, price))
   {
      PrintFormat("Could not draw virtual trade level %s. Error %d.", name, GetLastError());
      return;
   }

   ObjectSetInteger(0, name, OBJPROP_COLOR, lineColor);
   ObjectSetInteger(0, name, OBJPROP_STYLE, STYLE_DASH);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, 1);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawEntryMarker(const bool isBuy, const double price)
{
   string side = isBuy ? "BUY" : "SELL";
   string name = StringFormat("PaperEMA_Entry_%d", g_tradeNumber);
   datetime markerTime = TimeCurrent();

   if(!ObjectCreate(0, name, OBJ_ARROW, 0, markerTime, price))
   {
      PrintFormat("Could not draw virtual %s marker. Error %d.", side, GetLastError());
      return;
   }

   ObjectSetInteger(0, name, OBJPROP_ARROWCODE, isBuy ? 233 : 234);
   ObjectSetInteger(0, name, OBJPROP_COLOR, isBuy ? clrLimeGreen : clrTomato);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, 2);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void OpenVirtualPosition(const bool isBuy, const double bid, const double ask)
{
   g_positionIsBuy = isBuy;
   g_entryPrice = isBuy ? ask : bid;
   g_stopLoss = isBuy
      ? g_entryPrice - InpStopLossPoints * _Point
      : g_entryPrice + InpStopLossPoints * _Point;
   g_takeProfit = isBuy
      ? g_entryPrice + InpTakeProfitPoints * _Point
      : g_entryPrice - InpTakeProfitPoints * _Point;
   g_positionOpen = true;
   g_tradeNumber++;
   g_status = StringFormat("VIRTUAL %s open at %s",
                           isBuy ? "BUY" : "SELL", DoubleToString(g_entryPrice, _Digits));

   DrawEntryMarker(isBuy, g_entryPrice);
   g_activeStopLine = StringFormat("PaperEMA_SL_%d", g_tradeNumber);
   g_activeTakeLine = StringFormat("PaperEMA_TP_%d", g_tradeNumber);
   DrawLevel(g_activeStopLine, g_stopLoss, clrTomato);
   DrawLevel(g_activeTakeLine, g_takeProfit, clrDeepSkyBlue);

   PrintFormat("VIRTUAL %s #%d opened on %s at %s; virtual volume %.2f, SL %s, TP %s. NO BROKER ORDER SENT.",
               isBuy ? "BUY" : "SELL", g_tradeNumber, _Symbol,
               DoubleToString(g_entryPrice, _Digits), InpVirtualLots,
               DoubleToString(g_stopLoss, _Digits), DoubleToString(g_takeProfit, _Digits));
}

void CloseVirtualPosition(const double exitPrice, const string exitReason)
{
   double profit = 0.0;
   if(!CalculateVirtualProfit(g_positionIsBuy, g_entryPrice, exitPrice, profit))
   {
      g_status = "Virtual close delayed: unable to calculate P/L.";
      return;
   }

   g_virtualBalance += profit;
   g_lastVirtualProfit = profit;
   g_positionOpen = false;
   g_status = StringFormat("VIRTUAL position closed: %s %s",
                           exitReason, DoubleToString(profit, 2));
   ObjectDelete(0, g_activeStopLine);
   ObjectDelete(0, g_activeTakeLine);

   PrintFormat("VIRTUAL position #%d closed at %s; %s; simulated P/L %s; virtual balance %s. NO BROKER ORDER SENT.",
               g_tradeNumber, DoubleToString(exitPrice, _Digits), exitReason,
               DoubleToString(profit, 2), DoubleToString(g_virtualBalance, 2));
}

void ManageVirtualPosition(const double bid, const double ask)
{
   if(!g_positionOpen)
      return;

   if(g_positionIsBuy)
   {
      if(bid <= g_stopLoss)
         CloseVirtualPosition(g_stopLoss, "stop loss");
      else if(bid >= g_takeProfit)
         CloseVirtualPosition(g_takeProfit, "take profit");
   }
   else
   {
      if(ask >= g_stopLoss)
         CloseVirtualPosition(g_stopLoss, "stop loss");
      else if(ask <= g_takeProfit)
         CloseVirtualPosition(g_takeProfit, "take profit");
   }
}

void ProcessReplayPrice(const double bid, const double ask)
{
   g_lastBid = bid;
   g_lastAsk = ask;
   ManageVirtualPosition(bid, ask);

   if(!g_emaReady)
   {
      g_fastEma = bid;
      g_slowEma = bid;
      g_emaReady = true;
      g_processedBars = 1;
      g_status = "Building EMA history from fixed presentation data.";
      return;
   }

   double previousDifference = g_fastEma - g_slowEma;
   double fastMultiplier = 2.0 / (FAST_EMA_PERIOD + 1.0);
   double slowMultiplier = 2.0 / (SLOW_EMA_PERIOD + 1.0);
   g_fastEma = bid * fastMultiplier + g_fastEma * (1.0 - fastMultiplier);
   g_slowEma = bid * slowMultiplier + g_slowEma * (1.0 - slowMultiplier);
   g_processedBars++;

   double currentDifference = g_fastEma - g_slowEma;
   if(g_processedBars < MINIMUM_SIGNAL_BARS)
   {
      g_status = StringFormat("Building EMA history: %d/%d synthetic closes.",
                              g_processedBars, MINIMUM_SIGNAL_BARS);
      return;
   }

   if(g_positionOpen)
   {
      g_status = StringFormat("VIRTUAL %s open; managing simulated SL/TP.",
                              g_positionIsBuy ? "BUY" : "SELL");
      return;
   }

   bool buySignal = previousDifference <= 0.0 && currentDifference > 0.0;
   bool sellSignal = previousDifference >= 0.0 && currentDifference < 0.0;
   if(!buySignal && !sellSignal)
   {
      g_status = "HOLD: no EMA(9/21) crossover on the latest synthetic close.";
      return;
   }

   double spreadPoints = (ask - bid) / _Point;
   if(spreadPoints > InpMaxSpreadPoints)
   {
      g_status = StringFormat("HOLD: presentation spread %.1f exceeds limit %d.",
                              spreadPoints, InpMaxSpreadPoints);
      Print(g_status);
      return;
   }

   OpenVirtualPosition(buySignal, bid, ask);
}

void UpdatePanel()
{
   double floatingProfit = 0.0;
   bool floatingAvailable = true;
   if(g_positionOpen)
   {
      double exitPrice = g_positionIsBuy ? g_lastBid : g_lastAsk;
      floatingAvailable = CalculateVirtualProfit(g_positionIsBuy, g_entryPrice,
                                                 exitPrice, floatingProfit);
   }

   string positionText = g_positionOpen
      ? StringFormat("VIRTUAL %s %.2f lots at %s",
                     g_positionIsBuy ? "BUY" : "SELL", InpVirtualLots,
                     DoubleToString(g_entryPrice, _Digits))
      : "No virtual position open";
   string floatingText = !g_positionOpen
      ? "0.00"
      : (floatingAvailable ? DoubleToString(floatingProfit, 2) : "unavailable");

   Comment("PAPER EMA(9/21) PRESENTATION EA\n",
           "VIRTUAL TRADES ONLY - NO BROKER ORDERS\n",
           "Chart: ", _Symbol, " ", EnumToString(_Period), "\n",
           "Status: ", g_status, "\n",
           positionText, "\n",
           "Virtual balance: ", DoubleToString(g_virtualBalance, 2),
           " | Floating P/L: ", floatingText, "\n",
           "Last closed virtual P/L: ", DoubleToString(g_lastVirtualProfit, 2), "\n",
           "Synthetic replay step: ", g_replayStep);
}

int OnInit()
{
   if(InpVirtualLots <= 0.0 || InpStopLossPoints <= 0 ||
      InpTakeProfitPoints <= 0 || InpMaxSpreadPoints < 0 ||
      InpVirtualStartBalance <= 0.0 || InpReplayIntervalSeconds < 1 ||
      InpPresentationSpreadPoints < 0)
   {
      Print("Invalid virtual EA inputs; check volume, risk points, balance, and replay settings.");
      return INIT_PARAMETERS_INCORRECT;
   }

   if(!SymbolInfoDouble(_Symbol, SYMBOL_BID, g_basePrice) || g_basePrice <= 0.0)
   {
      PrintFormat("No starting quote is available for %s; attach the EA after the symbol has a quote.",
                  _Symbol);
      return INIT_FAILED;
   }

   g_virtualBalance = InpVirtualStartBalance;
   EventSetTimer(InpReplayIntervalSeconds);
   g_status = "Deterministic presentation replay ready.";

   PrintFormat("Paper EMA virtual presentation EA started on %s %s. It uses fixed synthetic candles and sends no broker orders.",
               _Symbol, EnumToString(_Period));
   UpdatePanel();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   if(g_activeStopLine != "")
      ObjectDelete(0, g_activeStopLine);
   if(g_activeTakeLine != "")
      ObjectDelete(0, g_activeTakeLine);
   Comment("");
}

void OnTimer()
{
   g_replayStep++;
   double bid = GetReplayBid();
   double ask = NormalizeDouble(bid + InpPresentationSpreadPoints * _Point, _Digits);
   ProcessReplayPrice(bid, ask);
   UpdatePanel();
   ChartRedraw(0);
}
