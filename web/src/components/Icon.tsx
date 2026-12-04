const P: Record<string, string> = {
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  plan: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  log: "M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  chart: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12h.01",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  flame: "M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 .8-3.4 2-4.6.2 1.4.9 2.2 1.8 2.6C10.5 7.6 11 5 12 2z",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3",
  weight: "M6 8h12l2 12H4zM9 8a3 3 0 1 1 6 0",
  check: "M5 12.5l4.5 4.5L19 7.5",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  bell: "M6 17v-6a6 6 0 1 1 12 0v6l2 2H4zM10 21h4",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-6 7-6s7 2.5 7 6M17 11a3 3 0 1 0 0-6M19 14c2 .6 3 2.4 3 4.5",
  apple: "M12 7c-2-2-7-1-7 4 0 5 3 10 5.5 10 1 0 1-.6 1.5-.6s.5.6 1.5.6c2.5 0 5.5-5 5.5-10 0-5-5-6-7-4zM12 7c0-2 1-3.5 3-4",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4",
  clipboard: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4",
  cart: "M3 4h2l2.5 11h10L20 7H6.5M10 20h.01M17 20h.01",
  video: "M3 7h12v10H3zM15 11l6-3v8l-6-3",
  plus: "M12 5v14M5 12h14",
  x: "M6 6l12 12M18 6 6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM21 21l-4.5-4.5",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9 2h6",
  swap: "M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  alert: "M12 3 2 20h20zM12 10v5M12 18h.01",
};
export function Icon({ name, className = "h-5 w-5" }: { name: keyof typeof P | string; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d={P[name] ?? P.bolt} /></svg>;
}
export const Logo = ({ size = "text-2xl" }: { size?: string }) => (
  <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${size}`}>
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-glow"><Icon name="bolt" className="h-5 w-5" /></span>
    <span>Fit<span className="text-accent">Track</span></span>
  </span>
);
