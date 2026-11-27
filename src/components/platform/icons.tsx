/** One icon family for the whole product: 24px grid, 1.7 stroke, round joins. */
const paths = {
  home: "M4 11.2 12 4l8 7.2M6.2 9.6V20h11.6V9.6M10 20v-5.5h4V20",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c1.8.9 3 2.9 3 5.6",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8.5c.6-3.6 3.7-6 7.5-6s6.9 2.4 7.5 6",
  briefcase: "M4 8h16v11H4zM9 8V5.5h6V8M4 13h16",
  message: "M5 5h14v11H10l-5 4z",
  folder: "M3.5 6.5h6l2 2.5h9V19h-17z",
  file: "M7 3.5h7l4 4V20.5H7zM14 3.5v4h4M9.5 12.5h5M9.5 16h5",
  scroll: "M7 4h10v13a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3V7M7 4a3 3 0 0 0-3 3h3M10 9h4M10 13h4",
  calendar: "M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5v4M15.5 3.5v4",
  bell: "M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14zM10 20.5a2.2 2.2 0 0 0 4 0",
  settings: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM19 12c0-.6-.1-1.1-.2-1.6l1.7-1.3-1.8-3.1-2 .8a7 7 0 0 0-2.7-1.6L13.7 3h-3.4L10 5.2a7 7 0 0 0-2.7 1.6l-2-.8-1.8 3.1 1.7 1.3a7 7 0 0 0 0 3.2l-1.7 1.3 1.8 3.1 2-.8a7 7 0 0 0 2.7 1.6l.3 2.2h3.4l.3-2.2a7 7 0 0 0 2.7-1.6l2 .8 1.8-3.1-1.7-1.3c.1-.5.2-1 .2-1.6Z",
  shield: "M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6zM9 12l2.2 2.2L15.2 10",
  sparkle: "M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5 15 9M9 15l-2.5 2.5",
  scale: "M12 4v16M7 20h10M5 7h14M5 7l-2.5 6a2.8 2.8 0 0 0 5 0zM19 7l-2.5 6a2.8 2.8 0 0 0 5 0z",
  plus: "M12 5v14M5 12h14",
  check: "m5 12.5 4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6 6 18",
  chevronRight: "m9 6 6 6-6 6",
  chevronLeft: "m15 6-6 6 6 6",
  chevronDown: "m6 9 6 6 6-6",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  external: "M14 5h5v5M19 5l-8 8M11 6H6v12h12v-5",
  menu: "M4 7h16M4 12h16M4 17h16",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  eyeOff: "M4 4l16 16M9.9 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a15 15 0 0 1-3 3.7M6.3 7.5A15 15 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.8-.8M9.9 9.9a3 3 0 0 0 4.2 4.2",
  alert: "M12 4 3 19.5h18zM12 10v4.5M12 17.2v.1",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.7v.1",
  checkCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12.3l2.7 2.7L16 9.5",
  xCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9l6 6M15 9l-6 6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5.2l3.3 2",
  upload: "M12 16V4.5M7.5 9 12 4.5 16.5 9M4.5 15.5v4h15v-4",
  download: "M12 4.5V16M7.5 11.5 12 16l4.5-4.5M4.5 19.5h15",
  send: "M4 12 20 4.5 14.5 20l-3-6.5z",
  pen: "M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5 17.5 10",
  signature: "M3 17c2.5-6 4.5-9 6-9 2.5 0-1.5 8 1 8 1.8 0 2.5-4 4-4 1.2 0 .5 3 2 3 1 0 2-.7 3-1.5M3 20.5h18",
  star: "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z",
  money: "M3.5 6.5h17v11h-17zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.5 9.5v.1M17.5 14.5v.1",
  mail: "M3.5 5.5h17v13h-17zM3.5 7l8.5 6 8.5-6",
  lock: "M6 10.5h12V20H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5",
  logout: "M10 4.5H5v15h5M15 8l4 4-4 4M9.5 12H19",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  filter: "M4 6h16M7 12h10M10 18h4",
  pin: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  handshake: "M3 8l4-2 5 2 5-2 4 2v7l-4 2-5 3-5-3-4-2zM8.5 11.5 12 14l3.5-2.5",
  inbox: "M3.5 13.5 6 5h12l2.5 8.5v5.5h-17zM3.5 13.5h5l1 2.5h5l1-2.5h5",
  activity: "M3 12h4l2.5-7 5 14 2.5-7h4",
  flag: "M6 21V4.5M6 5h11.5l-2 4 2 4H6",
  trash: "M5 7h14M9.5 7V4.5h5V7M7 7l.8 13h8.4L17 7M10.5 11v5.5M13.5 11v5.5",
  refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1",
  building: "M5 20.5V4.5h9v16M14 9.5h5v11M3 20.5h18M8 8.5h3M8 12h3M8 15.5h3",
  book: "M5 4.5h11.5a2.5 2.5 0 0 1 2.5 2.5v13H7.5A2.5 2.5 0 0 1 5 17.5zM5 17.5A2.5 2.5 0 0 1 7.5 15H19",
} as const;
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 18,
  className,
  title,
}: {
  name: IconName;
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
/** Wordmark with the section-sign seal. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="lm-logo">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="var(--primary)" />
        <path
          d="M19.5 11.5c0-1.7-1.5-3-3.5-3s-3.5 1.2-3.5 2.9c0 3.6 7 2.4 7 6.1 0 1.5-1.3 2.5-3 2.9M12.5 20.5c0 1.7 1.5 3 3.5 3s3.5-1.2 3.5-2.9c0-3.6-7-2.4-7-6.1 0-1.5 1.3-2.5 3-2.9"
          fill="none"
          stroke="var(--on-primary)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
      <span>LegalMind</span>
    </span>
  );
}
