import type { Config } from "tailwindcss";
export default { content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"], theme: { extend: { colors: { chrome: "var(--chrome)", panel: "var(--panel)", line: "var(--bd)", hl: "var(--hl)" } } }, plugins: [] } satisfies Config;
