// One small line-icon set for the navigation: 16px, 1.5 stroke, currentColor. Inline SVG, nothing to download.
const PATHS = {
  desk: "M2.5 3.5h11v9h-11zM2.5 9h3l1 1.5h3l1-1.5h3",
  new: "M4 1.75h5.25L12.5 5v9.25H4zM9 1.75V5.25h3.5M8.25 7.5v4.5M6 9.75h4.5",
  submissions: "M3 4.5h10M3 8h10M3 11.5h6",
  referrals: "M3.5 13.5V2.5M3.5 3h8l-1.75 2.75L11.5 8.5h-8",
  policies: "M8 1.75l5.25 2v4c0 3.25-2.25 5.5-5.25 6.5-3-1-5.25-3.25-5.25-6.5v-4zM5.75 8l1.6 1.6L10.5 6.5",
  claims: "M8 2l6 11H2zM8 6.5v3M8 11.25v.25",
  portfolio: "M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5",
  rules: "M3 2.5h7.5a2 2 0 012 2v9H5a2 2 0 01-2-2zM3 11.5a2 2 0 012-2h7.5M6 5.5h4",
  system: "M3 4c0-1 2.25-1.75 5-1.75S13 3 13 4v8c0 1-2.25 1.75-5 1.75S3 13 3 12zM3 4c0 1 2.25 1.75 5 1.75S13 5 13 4M3 8c0 1 2.25 1.75 5 1.75S13 9 13 8",
  search: "M7 12a5 5 0 100-10 5 5 0 000 10zM10.75 10.75L14 14",
  seal: "M8 1.75l1.4 1.1 1.75-.2.6 1.65 1.55.85-.35 1.75.85 1.55-1.3 1.2-.1 1.8-1.75.4-1 1.45L8 12.5l-1.65.85-1-1.45-1.75-.4-.1-1.8-1.3-1.2.85-1.55L2.7 5.2l1.55-.85.6-1.65 1.75.2zM6 7.75l1.4 1.4L10 6.5",
  arrow: "M3 8h10M9.5 4.5L13 8l-3.5 3.5",
  lock: "M4.5 7.25h7v6.25h-7zM5.75 7.25V5a2.25 2.25 0 014.5 0v2.25",
  menu: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11",
  close: "M4 4l8 8M12 4l-8 8",
  worksheet: "M3.5 2h9v12h-9zM5.75 5h4.5M5.75 8h4.5M5.75 11h2.5",
  history: "M2.75 8a5.25 5.25 0 101.6-3.8M2.5 2.75v2.5H5M8 5.25V8l2 1.5",
  file: "M4 1.75h5.25L12.5 5v9.25H4zM9 1.75V5.25h3.5M6.25 9.5L5.25 10.5l1 1M9.75 9.5l1 1-1 1",
};

export function Icon({ name, size = 16 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
