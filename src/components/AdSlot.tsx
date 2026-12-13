interface AdSlotProps {
  placement: 'header' | 'homepage-content' | 'sidebar' | 'between-tools' | 'footer';
  className?: string;
}

const SLOT_SPECS: Record<
  AdSlotProps['placement'],
  { title: string; dimensions: string; minHeightClass: string; slotKey: string }
> = {
  header: {
    title: 'Header Ad Placement',
    dimensions: '728 × 90 Leaderboard / Responsive',
    minHeightClass: 'min-h-[90px]',
    slotKey: 'lmt-header-leaderboard',
  },
  'homepage-content': {
    title: 'In-Content Ad Placement',
    dimensions: '970 × 90 or Responsive Display',
    minHeightClass: 'min-h-[104px]',
    slotKey: 'lmt-home-incontent',
  },
  sidebar: {
    title: 'Sidebar Ad Placement',
    dimensions: '300 × 250 / 300 × 600 Half Page',
    minHeightClass: 'min-h-[260px]',
    slotKey: 'lmt-desktop-sidebar',
  },
  'between-tools': {
    title: 'Mid-Page Ad Placement',
    dimensions: 'Responsive Horizontal Unit',
    minHeightClass: 'min-h-[100px]',
    slotKey: 'lmt-between-tools',
  },
  footer: {
    title: 'Footer Ad Placement',
    dimensions: '728 × 90 / Responsive Banner',
    minHeightClass: 'min-h-[90px]',
    slotKey: 'lmt-footer-banner',
  },
};

export function AdSlot({ placement, className = '' }: AdSlotProps) {
  const spec = SLOT_SPECS[placement];
  const adsenseClient = import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined;

  return (
    <aside
      aria-label="Advertisement"
      data-ad-placement={placement}
      data-ad-slot-key={spec.slotKey}
      className={`rounded-xl border border-slate-800/80 bg-[#0B0F1A] px-5 py-4 flex flex-col justify-center ${spec.minHeightClass} ${className}`}
    >
      <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500 mb-1.5">
        <span className="font-medium tracking-wide text-slate-400">Advertisement</span>
        <span className="font-mono tabular-nums text-slate-500">{spec.dimensions}</span>
      </div>

      {adsenseClient ? (
        <ins
          className="adsbygoogle block w-full"
          style={{ display: 'block' }}
          data-ad-client={adsenseClient}
          data-ad-slot={spec.slotKey}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Google AdSense container ready for publisher activation</span>
          <span className="font-mono text-[11px] text-slate-600">{spec.slotKey}</span>
        </div>
      )}
    </aside>
  );
}
