"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import mt5AppIcon from "../../img/images.jpg";

export type ChartDisplayType = "bars" | "candles" | "line";
export type ToolbarColor = "blue" | "cyan" | "orange" | "green" | "red" | "muted" | "text" | "yellow";
export type ToolbarIconName =
  | "line-chart" | "chart-windows" | "dollar" | "sparkle" | "ide" | "shopping-bag"
  | "broadcast" | "cloud" | "community" | "algo" | "new-order"
  | "bars" | "candles" | "line" | "zoom-in" | "zoom-out" | "tile-windows"
  | "auto-scroll" | "chart-shift" | "screenshot" | "cursor" | "crosshair"
  | "vertical-line" | "horizontal-line" | "trendline" | "channel" | "fibonacci"
  | "text" | "shapes" | "search" | "notifications" | "level" | "latency";

export interface ToolbarButtonConfig {
  id: string;
  label: string;
  icon: ToolbarIconName;
  color: ToolbarColor;
  disabled: boolean;
  active: boolean;
  hasDropdown: boolean;
}

interface MenuItem {
  label: string;
  items: readonly string[];
}

export function TitleBar({ title }: { title: string }) {
  return (
    <header className="title">
      <img className="mt5-logo" src={mt5AppIcon.src} alt="MetaTrader 5" />
      <span className="title-text">MetaTrader 5 - Netting - {title}</span>
      <span className="window-controls">
        <button type="button" aria-label="Minimize" title="Minimize"><WindowIcon name="minimize" /></button>
        <button type="button" aria-label="Maximize" title="Maximize"><WindowIcon name="maximize" /></button>
        <button type="button" aria-label="Close terminal" title="Close"><WindowIcon name="close" /></button>
      </span>
    </header>
  );
}

export function MenuBar({ items, openMenu, onToggle, onMenuItem }: {
  items: readonly MenuItem[];
  openMenu: string | null;
  onToggle(name: string): void;
  onMenuItem(item: string): void;
}) {
  return (
    <nav className="menubar" aria-label="Main menu" onClick={event => event.stopPropagation()}>
      {items.map(({ label, items: menuItems }) => (
        <div className="menu" key={label}>
          <button type="button" className={openMenu === label ? "open" : ""} onClick={() => onToggle(label)}>
            <u>{label[0]}</u>{label.slice(1)}
          </button>
          {openMenu === label && (
            <div className={`dropdown ${label.toLowerCase()}`} role="menu">
              {menuItems.map((item, index) => item === "—"
                ? <hr key={`${label}-separator-${index}`} />
                : <button type="button" role="menuitem" key={`${label}-${index}`} onClick={() => onMenuItem(item)}>{item}</button>)}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}

function WindowIcon({ name }: { name: "minimize" | "maximize" | "close" }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {name === "minimize" && <path d="M3 11.5h10" />}
      {name === "maximize" && <rect x="3.5" y="3.5" width="9" height="9" />}
      {name === "close" && <path d="m4 4 8 8m0-8-8 8" />}
    </svg>
  );
}

const dropdownItems: Record<string, readonly string[]> = {
  "line-chart": ["Line chart", "Candlesticks", "Bars"],
  "chart-windows": ["Tile Windows", "Cascade"],
  shapes: ["Rectangle", "Ellipse", "Triangle", "Arrow"],
};

function createToolbarGroups(
  chartType: ChartDisplayType,
  activeTool: string,
  autoScroll: boolean,
  chartShift: boolean,
): ToolbarButtonConfig[][] {
  const item = (
    id: string,
    label: string,
    icon: ToolbarIconName,
    color: ToolbarColor,
    options: Partial<Pick<ToolbarButtonConfig, "disabled" | "active" | "hasDropdown">> = {},
  ): ToolbarButtonConfig => ({
    id,
    label,
    icon,
    color,
    disabled: false,
    active: false,
    hasDropdown: false,
    ...options,
  });

  return [
    [
      item("line-chart", "Chart type", "line-chart", "blue", { hasDropdown: true }),
      item("chart-windows", "Chart windows", "chart-windows", "cyan", { hasDropdown: true }),
      item("market", "Market", "dollar", "orange"),
    ],
    [
      item("signals", "Signals", "sparkle", "blue"),
      item("ide", "MetaEditor", "ide", "blue"),
      item("marketplace", "Market", "shopping-bag", "yellow"),
    ],
    [
      item("broadcast", "Signals connection", "broadcast", "muted", { disabled: true }),
      item("hosting", "Virtual hosting", "cloud", "muted", { disabled: true }),
      item("community", "Community", "community", "muted", { disabled: true }),
    ],
    [
      item("algo-trading", "Algo Trading", "algo", "red"),
      item("new-order", "New Order", "new-order", "muted"),
    ],
    [
      item("chart-bars", "Bars", "bars", "green", { active: chartType === "bars" }),
      item("chart-candles", "Candles", "candles", "green", { active: chartType === "candles" }),
      item("chart-line", "Line", "line", "green", { active: chartType === "line" }),
    ],
    [
      item("zoom-in", "Zoom in", "zoom-in", "blue"),
      item("zoom-out", "Zoom out", "zoom-out", "blue"),
      item("tile-windows", "Tile Windows", "tile-windows", "blue"),
      item("auto-scroll", "Auto scroll", "auto-scroll", "green", { active: autoScroll }),
      item("chart-shift", "Chart shift", "chart-shift", "green", { active: chartShift }),
      item("screenshot", "Screenshot", "screenshot", "blue"),
    ],
    [
      item("cursor", "Cursor", "cursor", "blue", { active: activeTool === "cursor" }),
      item("crosshair", "Crosshair", "crosshair", "blue", { active: activeTool === "crosshair" }),
      item("vertical-line", "Vertical line", "vertical-line", "blue", { active: activeTool === "vertical-line" }),
      item("horizontal-line", "Horizontal line", "horizontal-line", "blue", { active: activeTool === "horizontal-line" }),
      item("trendline", "Trendline", "trendline", "blue", { active: activeTool === "trendline" }),
      item("channel", "Channel", "channel", "blue", { active: activeTool === "channel" }),
      item("fibonacci", "Fibonacci", "fibonacci", "blue", { active: activeTool === "fibonacci" }),
      item("text", "Text", "text", "blue", { active: activeTool === "text" }),
      item("shapes", "Shapes", "shapes", "blue", { active: activeTool === "shapes", hasDropdown: true }),
    ],
    [
      item("search", "Search", "search", "blue"),
      item("notifications", "Notifications", "notifications", "blue"),
      item("level", "Signal level", "level", "green"),
      item("latency", "Connection latency", "latency", "text"),
    ],
    [
      item("right-market", "Market", "shopping-bag", "yellow"),
      item("right-signals", "Signals", "sparkle", "blue"),
      item("right-vps", "VPS", "cloud", "green"),
      item("right-tester", "Tester", "chart-windows", "cyan"),
    ],
  ];
}

export function ToolbarGroup({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`toolbar-group ${className}`}>{children}</div>;
}

export function ToolbarGrip() {
  return <span className="toolbar-grip" aria-hidden="true" />;
}

function ToolbarIcon({ name }: { name: ToolbarIconName }) {
  const strokeProps = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const common = { viewBox: "0 0 24 24", "aria-hidden": true, ...strokeProps };

  switch (name) {
    case "line-chart": return <svg {...common}><path className="chart-axes" d="M3 18V5m0 13h18" /><path d="M5 15l5-6 4 3 6-7" /></svg>;
    case "chart-windows": return <svg {...common}><rect x="3" y="4" width="18" height="16" /><path d="M6 16v-3m4 3V9m4 7v-5m4 5V6" /></svg>;
    case "dollar": return <span className="toolbar-dollar">$</span>;
    case "sparkle": return <svg {...common}><path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" /></svg>;
    case "ide": return <span className="toolbar-ide">IDE</span>;
    case "shopping-bag": return <svg {...common}><path d="M4 8h16l-1.5 13h-13zM8 8V6a4 4 0 0 1 8 0v2" /></svg>;
    case "broadcast": return <svg {...common}><path d="M12 18v3m-4-3h8M8 14a6 6 0 0 1 0-8m8 0a6 6 0 0 1 0 8M5 17a10 10 0 0 1 0-14m14 0a10 10 0 0 1 0 14" /><circle cx="12" cy="11" r="1" /></svg>;
    case "cloud": return <svg {...common}><path d="M6 18h12a4 4 0 0 0 .4-8A6.5 6.5 0 0 0 6 8a5 5 0 0 0 0 10z" /></svg>;
    case "community": return <svg {...common}><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20a6 6 0 0 1 12 0m0-4a5 5 0 0 1 6 4" /></svg>;
    case "algo": return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="1" /></svg>;
    case "new-order": return <svg {...common}><path d="M6 3.5h8l4 4V20H6zM14 4v4h4m-8 5h6m-3-3v6" /></svg>;
    case "bars": return <svg {...common}><path d="M5 4v16m5-12v8m5-13v18m5-11v8M3 20h19" /></svg>;
    case "candles": return <svg {...common}><path d="M5 3v18m7-16v18m7-20v18" /><rect x="3" y="8" width="4" height="7" /><rect x="10" y="6" width="4" height="9" /><rect x="17" y="4" width="4" height="8" /></svg>;
    case "line": return <svg {...common}><path d="m3 17 5-6 4 3 8-9" /></svg>;
    case "zoom-in": return <svg {...common}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M10.5 7v7m-3.5-3.5h7m1.5 5 5 5" /></svg>;
    case "zoom-out": return <svg {...common}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M7 10.5h7m1.5 5 5 5" /></svg>;
    case "tile-windows": return <svg {...common}><rect x="3" y="3" width="8" height="8" /><rect x="13" y="3" width="8" height="8" /><rect x="3" y="13" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /></svg>;
    case "auto-scroll": return <svg {...common}><path d="M3 18h18M5 16V9m4 7V5m5 11v-8m4 8V7M3 5l3 3 3-3" /></svg>;
    case "chart-shift": return <svg {...common}><path d="M4 18h16M6 16V8m4 8V5m4 11V9m4 7V6M3 4l3 3 3-3m7 4h4m-2-2 2 2-2 2" /></svg>;
    case "screenshot": return <svg {...common}><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
    case "cursor": return <svg {...common}><path d="M5 3v17l4.5-4 3.5 6 3-1.5-3.5-6H19z" /></svg>;
    case "crosshair": return <svg {...common}><circle cx="12" cy="12" r="6.5" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" /></svg>;
    case "vertical-line": return <svg {...common}><path d="M12 3v18M8 6h8m-8 12h8" /></svg>;
    case "horizontal-line": return <svg {...common}><path d="M3 12h18M6 8v8m12-8v8" /></svg>;
    case "trendline": return <svg {...common}><path d="m4 19 15-14M4 15v4h4m7-14h4v4" /></svg>;
    case "channel": return <svg {...common}><path d="m4 19 14-14m-11 16L21 7M4 12v7h7m3-14h7v7" /></svg>;
    case "fibonacci": return <svg {...common}><path d="M4 5h16M4 9h11M4 13h8M4 17h5M4 21h16" /><path d="m4 21 16-16" /></svg>;
    case "text": return <svg {...common}><path d="M5 5h14M12 5v14m-4 0h8" /></svg>;
    case "shapes": return <svg {...common}><rect x="2.5" y="3" width="7" height="7" /><circle cx="17" cy="6.5" r="3.5" /><path d="m3 21 4-8 4 8zM16 12l4 4-4 4-4-4z" /></svg>;
    case "search": return <svg {...common}><circle cx="10" cy="10" r="6.5" /><path d="m15 15 5 5" /></svg>;
    case "notifications": return <svg {...common}><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /><circle className="notification-badge" cx="19" cy="5" r="4" /><text className="notification-count" x="19" y="6.7" textAnchor="middle">1</text></svg>;
    case "level": return <svg {...common}><path d="m3 16 4-5 4 3 5-8 4 3M5 20V4m3 16v-3m3 3V9m3 11v-6m3 6V7" /></svg>;
    case "latency": return null;
  }
}

export function ToolbarButton({ item, isOpen, onClick, onToggleDropdown, onSelect }: {
  item: ToolbarButtonConfig;
  isOpen: boolean;
  onClick(): void;
  onToggleDropdown(): void;
  onSelect(label: string): void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ left: number; top: number } | null>(null);
  const className = [
    "toolbar-button",
    `is-${item.color}`,
    item.active ? "is-active" : "",
    item.disabled ? "is-disabled" : "",
    item.hasDropdown ? "has-dropdown" : "",
    item.id === "cursor" && item.active ? "is-cursor-active" : "",
  ].filter(Boolean).join(" ");

  useEffect(() => {
    if (!isOpen) {
      setDropdownPosition(null);
      return;
    }
    const bounds = buttonRef.current?.getBoundingClientRect();
    if (bounds) {
      const maxLeft = Math.max(4, document.documentElement.clientWidth - 150);
      setDropdownPosition({ left: Math.min(Math.max(4, bounds.left), maxLeft), top: bounds.bottom });
    }
  }, [isOpen]);

  return (
    <div className={`toolbar-button-wrap${item.id === "algo-trading" ? " is-algo-trading" : item.id === "new-order" ? " is-new-order" : item.id === "latency" ? " is-latency" : ""}`}>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        title={item.id === "algo-trading"
          ? `Paper EMA(9/21) bot ${item.active ? "running" : "stopped"}; simulation only`
          : item.label}
        aria-label={item.label}
        aria-pressed={item.active}
        aria-haspopup={item.hasDropdown ? "menu" : undefined}
        aria-expanded={item.hasDropdown ? isOpen : undefined}
        disabled={item.disabled}
        onClick={item.disabled ? undefined : item.hasDropdown ? onToggleDropdown : onClick}
      >
        {item.icon === "latency"
          ? <span className="latency-box" aria-hidden="true" />
          : <ToolbarIcon name={item.icon} />}
        {(item.id === "algo-trading" || item.id === "new-order") && <span className="toolbar-button-label">{item.label}</span>}
        {item.hasDropdown && <span className="toolbar-caret" aria-hidden="true"><svg viewBox="0 0 8 5"><path d="m1 1 3 3 3-3" /></svg></span>}
      </button>
      {item.hasDropdown && isOpen && dropdownPosition && (
        <div className="toolbar-dropdown" role="menu" style={dropdownPosition}>
          {(dropdownItems[item.id] ?? []).map(label => (
            <button type="button" role="menuitem" key={label} onClick={() => onSelect(label)}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Toolbar({ chartType, onChartTypeChange, autoScroll, onAutoScrollChange, chartShift, onChartShiftChange, algoTrading, onAlgoTradingChange, onOpenOrder, onOpenBotSettings, onZoomIn, onZoomOut }: {
  chartType: ChartDisplayType;
  onChartTypeChange(type: ChartDisplayType): void;
  autoScroll: boolean;
  onAutoScrollChange(value: boolean): void;
  chartShift: boolean;
  onChartShiftChange(value: boolean): void;
  algoTrading: boolean;
  onAlgoTradingChange(value: boolean): void;
  onOpenOrder(): void;
  onOpenBotSettings(): void;
  onZoomIn(): void;
  onZoomOut(): void;
}) {
  const [activeTool, setActiveTool] = useState("cursor");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const groups = createToolbarGroups(chartType, activeTool, autoScroll, chartShift);

  const actionFor = (id: string) => {
    if (id === "chart-bars") onChartTypeChange("bars");
    else if (id === "chart-candles") onChartTypeChange("candles");
    else if (id === "chart-line") onChartTypeChange("line");
    else if (id === "auto-scroll") onAutoScrollChange(!autoScroll);
    else if (id === "chart-shift") onChartShiftChange(!chartShift);
    else if (id === "algo-trading") onAlgoTradingChange(!algoTrading);
    else if (id === "new-order") onOpenOrder();
    else if (id === "zoom-in") onZoomIn();
    else if (id === "zoom-out") onZoomOut();
    else if (id === "cursor" || id === "crosshair" || id.endsWith("-line") || id === "trendline" || id === "channel" || id === "fibonacci" || id === "text" || id === "shapes") setActiveTool(id);
  };

  return (
    <div className="toolbar" role="toolbar" aria-label="Chart tools" onScroll={() => setOpenDropdown(null)}>
      {groups.map((group, index) => (
        <ToolbarGroup key={index} className={`${index === groups.length - 1 ? "toolbar-group-right" : ""} ${openDropdown && group.some(item => item.id === openDropdown) ? "toolbar-group-menu-open" : ""}`}>
          <ToolbarGrip />
          {group.map(item => {
            const config = item.id === "algo-trading" ? { ...item, active: algoTrading } : item;
            return (
              <ToolbarButton
                key={config.id}
                item={config}
                isOpen={openDropdown === config.id}
                onClick={() => actionFor(config.id)}
                onToggleDropdown={() => setOpenDropdown(openDropdown === config.id ? null : config.id)}
                onSelect={label => {
                  if (label === "Line chart") onChartTypeChange("line");
                  if (label === "Candlesticks") onChartTypeChange("candles");
                  if (label === "Bars") onChartTypeChange("bars");
                  setOpenDropdown(null);
                }}
              />
            );
          })}
        </ToolbarGroup>
      ))}
      <button type="button" className="toolbar-extra-button" onClick={onOpenBotSettings}>EA Inputs</button>
    </div>
  );
}
