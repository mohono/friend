import { Check, Play } from 'lucide-react';
import { useState } from 'react';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { useApp } from '../../../app/providers/AppProvider';
import { useFormatter } from '../../../lib/use-formatter';
import { useFinishedLog, useQuickLog, useSuggestions, type DayRange } from '../hooks';

const SPACE_OPTIONS: SegmentOption<'work' | 'personal'>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

const DURATIONS = [15, 30, 45, 60, 90, 120];

/**
 * The two fast entry modes live in one bar: press Enter to start a block now, or type how long it
 * took and press «تمام شد» to log something that just finished.
 */
export function LogQuickAdd({ range }: { range: DayRange }) {
  const { settings, space: activeSpace } = useApp();
  const format = useFormatter();
  const quick = useQuickLog(range);
  const finished = useFinishedLog(range);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'start' | 'finished'>('start');
  const [minutes, setMinutes] = useState(30);
  const [selectedSpace, setSelectedSpace] = useState<'work' | 'personal'>();
  const space = selectedSpace ?? (activeSpace === 'all' ? settings.lastUsedSpace ?? settings.defaultSpace : activeSpace);
  const suggestions = useSuggestions(text);
  const saving = quick.isPending || finished.isPending;

  const submit = () => {
    const value = text.trim();
    if (!value || saving) return;
    const done = () => {
      setText('');
      void suggestions.refetch();
    };
    if (mode === 'start') quick.mutate({ text: value, space }, { onSuccess: done });
    else finished.mutate({ text: value, durationMinutes: minutes, space }, { onSuccess: done });
  };

  const matches = (suggestions.data ?? []).filter((item) => item.text !== text.trim()).slice(0, 5);

  return (
    <div className="card flex flex-col gap-2 p-2.5">
      <div className="flex items-center gap-2">
        <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${mode === 'start' ? 'bg-brand-soft text-brand' : 'bg-personal-soft text-personal'}`} aria-hidden>
          {mode === 'start' ? <Play size={15} /> : <Check size={15} />}
        </span>
        <input
          value={text}
          readOnly={saving}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={mode === 'start' ? 'الان روی چه کاری هستی؟… Enter' : 'چه کاری تازه تمام شد؟… Enter'}
          aria-label="ثبت گزارش روزانه"
          className="min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none placeholder:text-ink-faint"
        />
        <SegmentedControl options={SPACE_OPTIONS} value={space} onChange={setSelectedSpace} ariaLabel="فضای گزارش" size="sm" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          options={[
            { value: 'start', label: 'شروع کردم', icon: Play },
            { value: 'finished', label: 'تمام شد', icon: Check },
          ]}
          value={mode}
          onChange={setMode}
          ariaLabel="نحوه‌ی ثبت"
          size="sm"
        />

        {mode === 'finished' ? (
          <div className="flex flex-wrap items-center gap-1">
            {DURATIONS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setMinutes(value)}
                aria-pressed={minutes === value}
                className={`num rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  minutes === value ? 'bg-brand text-white' : 'bg-surface-2 text-ink-soft hover:text-ink'
                }`}
              >
                {format.number(value)}′
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={1440}
              value={minutes}
              onChange={(event) => setMinutes(Math.min(1440, Math.max(1, Number(event.target.value) || 1)))}
              aria-label="مدت به دقیقه"
              className="num w-16 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold"
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || saving}
          className="ms-auto rounded-xl bg-brand px-3.5 py-2 text-sm font-bold text-white transition enabled:hover:opacity-90 enabled:active:scale-95 disabled:opacity-40"
        >
          {saving ? 'در حال ثبت…' : mode === 'start' ? 'شروع' : 'ثبت'}
        </button>
      </div>

      {text.trim().length > 1 && matches.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 border-t border-line pt-2">
          <li className="text-[11px] text-ink-faint">قبلاً:</li>
          {matches.map((item) => (
            <li key={item.text}>
              <button
                type="button"
                disabled={saving}
                onClick={() => setText(item.text)}
                className="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-soft transition hover:border-brand hover:text-brand"
              >
                {item.text} <span className="num text-ink-faint">×{format.number(item.uses)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
