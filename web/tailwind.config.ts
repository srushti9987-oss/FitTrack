import type { Config } from "tailwindcss";

// Colours are RGB channels in CSS variables so opacity modifiers (bg-accent/15) work.
const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { bg: c("bg"), surface: c("surface"), raised: c("raised"), ink: c("ink"), muted: c("muted"), line: c("line"), accent: c("accent"), blue: c("blue"), pop: c("pop"), ok: c("ok"), danger: c("danger") },
      fontFamily: { sans: ['"Bricolage Grotesque"', "system-ui", "sans-serif"] },
      boxShadow: { glow: "0 12px 32px -12px rgb(var(--accent) / 0.7)", cyan: "0 12px 32px -14px rgb(var(--blue) / 0.6)" },
    },
  },
  plugins: [],
} satisfies Config;
