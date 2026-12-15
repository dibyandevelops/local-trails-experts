export type TrailsViewMode = 'grid' | 'quick';

type TrailViewToggleProps = {
  value: TrailsViewMode;
  onChange: (value: TrailsViewMode) => void;
  className?: string;
};

export function TrailViewToggle({ value, onChange, className = '' }: TrailViewToggleProps) {
  return (
    <div
      className={`inline-flex items-center rounded-full border border-emerald-200 bg-white/80 p-1 shadow-sm dark:border-emerald-800/60 dark:bg-slate-950/70 ${className}`}
      role="group"
      aria-label="Trail results view"
    >
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-pressed={value === 'grid'}
        className={`min-w-0 flex-1 rounded-full px-2 py-2 text-xs font-semibold transition sm:px-3 sm:py-1.5 lg:flex-none ${
          value === 'grid'
            ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950'
            : 'text-gray-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-950/40'
        }`}
      >
        Default view
      </button>
      <button
        type="button"
        onClick={() => onChange('quick')}
        aria-pressed={value === 'quick'}
        className={`min-w-0 flex-1 rounded-full px-2 py-2 text-xs font-semibold transition sm:px-3 sm:py-1.5 lg:flex-none ${
          value === 'quick'
            ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950'
            : 'text-gray-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-950/40'
        }`}
      >
        Table view
      </button>
    </div>
  );
}
