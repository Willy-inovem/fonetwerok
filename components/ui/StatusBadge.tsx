'use client';

import type { CableType, CoreStatus, SiteType } from '@/lib/types';

export function CoreStatusBadge({ status }: { status: CoreStatus }) {
  const styles: Record<CoreStatus, string> = {
    USED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    FREE: 'bg-slate-100 text-slate-700 border-slate-300',
    RESERVED: 'bg-amber-100 text-amber-800 border-amber-300',
    DAMAGED: 'bg-rose-100 text-rose-800 border-rose-300',
  };

  const labels: Record<CoreStatus, string> = {
    USED: 'USED',
    FREE: 'FREE',
    RESERVED: 'RESERVED',
    DAMAGED: 'DAMAGED',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${styles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'USED'
            ? 'bg-emerald-600'
            : status === 'FREE'
              ? 'bg-slate-400'
              : status === 'RESERVED'
                ? 'bg-amber-600'
                : 'bg-rose-600'
        }`}
      />
      {labels[status]}
    </span>
  );
}

export function SiteTypeBadge({ type }: { type: SiteType }) {
  const styles: Record<SiteType, string> = {
    POP: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    ODC: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    ODP: 'bg-teal-100 text-teal-800 border-teal-200',
    BUILDING: 'bg-blue-100 text-blue-800 border-blue-200',
    CUSTOMER: 'bg-violet-100 text-violet-800 border-violet-200',
    CLOSURE: 'bg-amber-100 text-amber-800 border-amber-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
        styles[type] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {type}
    </span>
  );
}

export function CableTypeBadge({ type }: { type: CableType }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        type === 'AERIAL'
          ? 'bg-sky-50 text-sky-700 border-sky-200'
          : 'bg-stone-100 text-stone-700 border-stone-300'
      }`}
    >
      {type === 'AERIAL' ? 'Udara (AERIAL)' : 'Tanam (UNDERGROUND)'}
    </span>
  );
}
