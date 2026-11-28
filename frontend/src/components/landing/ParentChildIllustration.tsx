/** Parent hugging child — the design's shared illustration (Homepage, Dasbor kosong). */
export function ParentChildIllustration({ className, title = 'Ilustrasi Bunda memeluk anak' }: { className?: string; title?: string }) {
  return (
    <svg role="img" aria-label={title} viewBox="0 0 220 150" className={className}>
      <circle cx="30" cy="26" r="6" fill="#F5A623" />
      <circle cx="192" cy="22" r="5" fill="#2BBFAB" />
      <path d="M176 52l4 8 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z" fill="#F5A623" />
      <path d="M44 150c0-34 18-54 42-54s42 20 42 54z" fill="#2BBFAB" />
      <circle cx="86" cy="64" r="26" fill="#ffd9b3" />
      <path d="M60 62c0-18 12-28 26-28s26 10 26 28c-6-10-16-14-26-14s-20 4-26 14z" fill="#0b1433" />
      <circle cx="78" cy="66" r="2.6" fill="#152354" />
      <circle cx="94" cy="66" r="2.6" fill="#152354" />
      <path d="M80 76c4 3 8 3 12 0" stroke="#152354" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M132 150c0-24 12-38 30-38s30 14 30 38z" fill="#F5A623" />
      <circle cx="162" cy="94" r="20" fill="#ffd9b3" />
      <path d="M142 90c2-12 10-18 20-18s18 6 20 18c-6-6-12-8-20-8s-14 2-20 8z" fill="#0b1433" />
      <circle cx="156" cy="96" r="2.2" fill="#152354" />
      <circle cx="168" cy="96" r="2.2" fill="#152354" />
      <path d="M157 104c3 2 7 2 10 0" stroke="#152354" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M120 112l22-30" stroke="#ffd9b3" strokeWidth="12" strokeLinecap="round" />
      <path d="M150 118l-6-34" stroke="#ffd9b3" strokeWidth="10" strokeLinecap="round" />
      <circle cx="143" cy="80" r="9" fill="#ffd9b3" />
    </svg>
  );
}

/** Small uppercase teal label above a section heading. */
export function Eyebrow({ children, onDark }: { children: React.ReactNode; onDark?: boolean }) {
  return (
    <span className={`text-xs font-bold uppercase tracking-[0.04em] ${onDark ? 'text-[#BFE9E2]' : 'text-g-teal-ink'}`}>
      {children}
    </span>
  );
}
