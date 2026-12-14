// Standar 12 warna serat optik TIA-598 (selaras dengan backend src/cables/fiber-colors.ts)
export const FIBER_COLORS = [
  'BLUE',
  'ORANGE',
  'GREEN',
  'BROWN',
  'SLATE',
  'WHITE',
  'RED',
  'BLACK',
  'YELLOW',
  'VIOLET',
  'ROSE',
  'AQUA',
] as const;

export function fiberColorName(n: number): string {
  return FIBER_COLORS[(n - 1) % FIBER_COLORS.length];
}

export const FIBER_COLOR_META: Record<
  string,
  { hex: string; labelId: string; textClass: string; borderClass: string }
> = {
  BLUE: { hex: '#2563eb', labelId: 'Biru', textClass: 'text-white', borderClass: 'border-blue-600' },
  ORANGE: { hex: '#f97316', labelId: 'Oranye', textClass: 'text-white', borderClass: 'border-orange-500' },
  GREEN: { hex: '#16a34a', labelId: 'Hijau', textClass: 'text-white', borderClass: 'border-green-600' },
  BROWN: { hex: '#92400e', labelId: 'Cokelat', textClass: 'text-white', borderClass: 'border-amber-800' },
  SLATE: { hex: '#64748b', labelId: 'Abu-abu', textClass: 'text-white', borderClass: 'border-slate-500' },
  WHITE: { hex: '#f8fafc', labelId: 'Putih', textClass: 'text-slate-900', borderClass: 'border-slate-300' },
  RED: { hex: '#dc2626', labelId: 'Merah', textClass: 'text-white', borderClass: 'border-red-600' },
  BLACK: { hex: '#0f172a', labelId: 'Hitam', textClass: 'text-white', borderClass: 'border-slate-800' },
  YELLOW: { hex: '#eab308', labelId: 'Kuning', textClass: 'text-slate-950', borderClass: 'border-yellow-500' },
  VIOLET: { hex: '#7c3aed', labelId: 'Ungu', textClass: 'text-white', borderClass: 'border-violet-600' },
  ROSE: { hex: '#ec4899', labelId: 'Merah Muda', textClass: 'text-white', borderClass: 'border-pink-500' },
  AQUA: { hex: '#06b6d4', labelId: 'Toska', textClass: 'text-slate-950', borderClass: 'border-cyan-500' },
};

export function getFiberColorMeta(color: string) {
  return (
    FIBER_COLOR_META[color.toUpperCase()] ?? {
      hex: '#94a3b8',
      labelId: color,
      textClass: 'text-slate-900',
      borderClass: 'border-slate-400',
    }
  );
}
