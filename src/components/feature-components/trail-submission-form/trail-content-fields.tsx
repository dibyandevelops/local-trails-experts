import type { TrailContentField } from '@/lib/trail-content';

export type TrailContentValues = Record<TrailContentField, string> & {
  last_verified_at: string;
};

type Props = {
  idPrefix: string;
  values: TrailContentValues;
  onChange: (field: keyof TrailContentValues, value: string) => void;
};

const textFields: Array<{
  key: TrailContentField;
  label: string;
  help: string;
  maxLength: number;
}> = [
  {
    key: 'how_to_get_there',
    label: 'How to get there',
    help: 'Starting point, access road, transport, or meeting location.',
    maxLength: 2000,
  },
  {
    key: 'water_stops',
    label: 'Water stops',
    help: 'Known refill points or places to buy water.',
    maxLength: 1000,
  },
  {
    key: 'repair_stops',
    label: 'Repair stops',
    help: 'Known bike shops or repair support along the route.',
    maxLength: 1000,
  },
  {
    key: 'best_season',
    label: 'Best season',
    help: 'Seasons or months you have personally checked or can confirm.',
    maxLength: 500,
  },
];

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-transparent focus:ring-2 focus:ring-green-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400';

export default function TrailContentFields({ idPrefix, values, onChange }: Props) {
  return (
    <section className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
      <div>
        <h4 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          Rider planning details
        </h4>
        <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-slate-400">
          Add details you can confirm. Leave unknown items blank; you can update them later. Only filled fields appear on the public trail page.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {textFields.map((field) => {
          const id = `${idPrefix}-${field.key}`;
          return (
            <div key={field.key}>
              <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700 dark:text-slate-200">
                {field.label} <span className="font-normal text-gray-500">(optional)</span>
              </label>
              <textarea
                id={id}
                value={values[field.key]}
                onChange={(event) => onChange(field.key, event.target.value)}
                rows={2}
                maxLength={field.maxLength}
                className={inputClass}
                placeholder={field.help}
              />
            </div>
          );
        })}
        <div>
          <label htmlFor={`${idPrefix}-last-verified`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-slate-200">
            Last verified <span className="font-normal text-gray-500">(optional)</span>
          </label>
          <input
            id={`${idPrefix}-last-verified`}
            type="date"
            value={values.last_verified_at}
            onChange={(event) => onChange('last_verified_at', event.target.value)}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Use the date a verified guide or admin last checked these details.
          </p>
        </div>
      </div>
    </section>
  );
}
