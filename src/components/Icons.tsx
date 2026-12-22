// The app's small line icons. They're decoration beside a text label, so screen
// readers skip them; a button with only an icon needs its own aria-label.
const PATHS = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10.5h16M8 3.5V8M16 3.5V8",
  book: "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13",
  tag: "M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01",
  menu: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  cart: "M3 4h2.5l2 11h10.5l2-8H6.3M9 19.5h.01M17 19.5h.01",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2",
  plus: "M12 5v14M5 12h14",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20",
  filter: "M4 7h16M7 12h10M10 17h4",
  right: "m9 5 7 7-7 7",
  left: "m15 5-7 7 7 7",
  down: "m5 9 7 7 7-7",
  close: "M6 6l12 12M18 6 6 18",
  check: "m5 12.5 4.5 4.5L19 7.5",
  edit: "m4 20 1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5",
  copy: "M9 9h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1zM15 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4",
  print: "M7 9V4h10v5M7 16H4v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6h-3M7 14h10v6H7z",
  people: "M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c0-3.5 2.9-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5a3.5 3.5 0 0 1 0 6.5M18 15c2 .7 3.5 2.3 3.5 5",
  wand: "M5 19 15 9M17.5 3v4M15.5 5h4M20 11v3M18.5 12.5h3M9 4v3M7.5 5.5h3",
  warning: "M12 4 3 19.5h18zM12 10v4.5M12 17h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// The pot from the app icon.
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={`shrink-0 ${className}`}>
      <rect width="64" height="64" rx="15" fill="#1d4ed8" />
      <g fill="#fff">
        <path d="M17 38.5h30V44a7 7 0 0 1-7 7H24a7 7 0 0 1-7-7z" />
        <path d="M17 36.7v-1.2a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v1.2z" />
        <rect x="11.5" y="34" width="8" height="4" rx="2" />
        <rect x="44.5" y="34" width="8" height="4" rx="2" />
        <rect x="14.5" y="27" width="35" height="3.2" rx="1.6" />
        <rect x="29" y="24.5" width="6" height="4" rx="1.4" />
      </g>
      <path
        d="M25.5 12c3 3-3 5.5 1 10M32 12c3 3-3 5.5 1 10M38.5 12c3 3-3 5.5 1 10"
        fill="none"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
