/**
 * Badge palettes.
 *
 * These chips render on both the navy page header and white cards, so their
 * backgrounds are opaque rather than a tint of the surface behind them: a
 * `bg-[#2BBFAB]/10` chip composites to near-white on a card and to near-navy on
 * the header, and one text colour cannot be readable on both. Solid tints keep
 * every pairing above 4.5:1 wherever the chip is placed.
 */
const TEAL = 'bg-[#E6F8F6] text-[#00615B] border border-[#2BBFAB]/40';
const GOLD = 'bg-[#FFF3D1] text-[#6B4A00] border border-[#FFB900]/45';
const NAVY = 'bg-[#E7EBF2] text-[#152354] border border-[#152354]/20';
const NEUTRAL = 'bg-[#EEF0F3] text-[#3D4756] border border-[#D8DDE4]';
const RED = 'bg-red-50 text-red-700 border border-red-200';

export function getLogStatusBadgeClass(status: string) {
  switch (status) {
    case 'approved':
      return TEAL;
    case 'flagged':
      return RED;
    case 'pending':
      return GOLD;
    default:
      return NEUTRAL;
  }
}

export function getCreatorBadgeClass(role: string) {
  switch (role) {
    case 'parent':
      return TEAL;
    case 'therapist':
      return NAVY;
    case 'admin':
      return GOLD;
    default:
      return NEUTRAL;
  }
}

export function getRoleBadgeClass(role: string) {
  switch (role) {
    case 'admin':
      return GOLD;
    case 'therapist':
      return TEAL;
    case 'consultant':
      return NAVY;
    case 'parent':
      return TEAL;
    default:
      return NEUTRAL;
  }
}

/** Log review status as parents read it ("pending" means nothing to them). */
export function getLogStatusLabel(status: string | undefined, language: string): string {
  const id = language === 'id';
  switch (status) {
    case 'approved':
      return id ? 'Sudah ditinjau' : 'Reviewed';
    case 'flagged':
      return id ? 'Perlu perhatian' : 'Needs attention';
    case 'pending':
      return id ? 'Menunggu tinjauan' : 'Awaiting review';
    default:
      return status ?? '';
  }
}

export function getCreatorRoleLabel(role: string | undefined, language: string): string {
  const id = language === 'id';
  switch (role) {
    case 'parent':
      return id ? 'Orang tua' : 'Parent';
    case 'therapist':
      return id ? 'Terapis' : 'Therapist';
    case 'consultant':
      return id ? 'Konsultan' : 'Consultant';
    case 'admin':
      return 'Admin';
    default:
      return role ?? '';
  }
}

/** "2026-12-14" → "14 Des 2026" (id) / "14 Dec 2026" (en). */
export function formatLogDate(value: string, language: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(language === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
