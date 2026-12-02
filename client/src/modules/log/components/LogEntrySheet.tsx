import {
  jalaliDateOfInstant,
  jalaliStartOfDay,
  jalaliToInstant,
  wallClockOf,
  type InstantRange,
  type LogEntry,
  type Space,
  type TimelineGap,
} from '@friend/shared';
import { Clock, Save, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { JalaliDatePicker } from '../../../components/jalali/JalaliDatePicker';
import { useApp } from '../../../app/providers/AppProvider';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { Sheet } from '../../../components/ui/Sheet';
import { TagPicker } from '../../../components/TagPicker';
import { useFormatter } from '../../../lib/use-formatter';
import { useTasks } from '../../tasks/hooks';
import { useCreateLog, useDeleteLog, useUpdateLog } from '../hooks';

const SPACE_OPTIONS: SegmentOption<Space>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

type Target = 'start' | 'end';

function minutesOfDay(instant: number): number {
  const wall = wallClockOf(instant);
  return wall.hour * 60 + wall.minute;
}

/** `HH:MM` for a `<input type="time">`, always on the 24-hour clock. */
function timeValue(instant: number): string {
  const minutes = minutesOfDay(instant);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function combine(dayStart: number, minutes: number): number {
  return jalaliToInstant(jalaliDateOfInstant(dayStart), { hour: Math.floor(minutes / 60), minute: minutes % 60 });
}

export function LogEntrySheet({
  range,
  entry,
  presetGap,
  onClose,
}: {
  range: InstantRange;
  entry: LogEntry | null;
  presetGap?: TimelineGap | null;
  onClose: () => void;
}) {
  const format = useFormatter();
  const { space: activeSpace, settings } = useApp();
  const create = useCreateLog({ from: range.start, to: range.end });
  const update = useUpdateLog({ from: range.start, to: range.end });
  const remove = useDeleteLog({ from: range.start, to: range.end });
  const tasks = useTasks({ view: 'all', includeDone: false, limit: 60 });

  const initial = entry ?? null;
  const [text, setText] = useState(initial?.text ?? '');
  const [space, setSpace] = useState<Space>(
    initial?.space ?? (activeSpace === 'all' ? settings.lastUsedSpace ?? settings.defaultSpace : activeSpace),
  );
  const [defaultTimes] = useState(() => {
    const now = Date.now();
    if (now >= range.start && now < range.end) {
      return { start: Math.max(range.start, now - 30 * 60_000), end: now };
    }
    return { start: combine(range.start, 9 * 60), end: combine(range.start, 9 * 60 + 30) };
  });
  const [startAt, setStartAt] = useState(initial?.startAt ?? presetGap?.start ?? defaultTimes.start);
  const [ongoing, setOngoing] = useState(initial ? initial.endAt === null : false);
  const [endAt, setEndAt] = useState(initial ? initial.endAt ?? Date.now() : presetGap?.end ?? defaultTimes.end);
  const [tags, setTags] = useState(initial?.tags ?? []);
  const [taskIds, setTaskIds] = useState<number[]>(initial?.taskIds ?? []);
  const [target, setTarget] = useState<Target>('start');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const busy = create.isPending || update.isPending;
  const shownInstant = target === 'start' ? startAt : endAt;
  const openTasks = useMemo(() => tasks.data?.items ?? [], [tasks.data]);

  const onPickDay = (dayStart: number) => {
    if (target === 'start') setStartAt(combine(dayStart, minutesOfDay(startAt)));
    else setEndAt(combine(dayStart, minutesOfDay(endAt)));
  };

  const onPickTime = (minutes: number) => {
    if (target === 'start') setStartAt(combine(jalaliStartOfDay(jalaliDateOfInstant(startAt)), minutes));
    else setEndAt(combine(jalaliStartOfDay(jalaliDateOfInstant(endAt)), minutes));
  };

  const save = () => {
    const value = text.trim();
    if (!value) return;
    const payload = {
      text: value,
      startAt,
      endAt: ongoing ? null : Math.max(startAt, endAt),
      space,
      tagIds: tags.map((tag) => tag.id),
      taskIds,
    };
    const done = () => onClose();
    if (initial) update.mutate({ id: initial.id, patch: { ...payload, clearEnd: ongoing } }, { onSuccess: done });
    else create.mutate(payload, { onSuccess: done });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'ویرایش گزارش' : 'ثبت زمان'}
      footer={
        <div className="flex items-center gap-2">
          {initial ? (
            confirmDelete ? (
              <button
                type="button"
                onClick={() => remove.mutate(initial.id, { onSuccess: onClose })}
                className="rounded-xl bg-urgent px-3 py-2 text-xs font-bold text-white"
              >
                بله، حذف کن
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-urgent transition hover:bg-urgent/10"
              >
                <Trash2 size={14} aria-hidden /> حذف
              </button>
            )
          ) : null}
          <button
            type="button"
            onClick={save}
            disabled={!text.trim() || busy}
            className="ms-auto inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition enabled:hover:opacity-90 enabled:active:scale-95 disabled:opacity-40"
          >
            <Save size={15} aria-hidden />
            {busy ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <input
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="چه کاری؟"
          aria-label="شرح گزارش"
          className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base font-semibold outline-none transition focus:border-brand placeholder:text-ink-faint"
        />

        <div className="flex items-center justify-between gap-2">
          <SegmentedControl options={SPACE_OPTIONS} value={space} onChange={setSpace} ariaLabel="فضا" size="sm" />
          <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
            <input
              type="checkbox"
              checked={ongoing}
              onChange={(event) => setOngoing(event.target.checked)}
              className="size-4 accent-[var(--color-brand)]"
            />
            هنوز تمام نشده
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <SegmentedControl
            options={[
              { value: 'start', label: 'شروع' },
              { value: 'end', label: 'پایان' },
            ]}
            value={target}
            onChange={setTarget}
            ariaLabel="ویرایش زمان"
            size="sm"
          />

          <div className="num flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-sm">
            <span className="inline-flex items-center gap-2 text-ink-soft">
              <Clock size={14} aria-hidden />
              {target === 'start' ? 'از' : 'تا'}
            </span>
            <span className="font-bold">{format.dateTime(shownInstant)}</span>
            <input
              type="time"
              value={timeValue(shownInstant)}
              onChange={(event) => {
                const [hour, minute] = event.target.value.split(':').map(Number);
                if (Number.isFinite(hour)) onPickTime((hour || 0) * 60 + (minute || 0));
              }}
              className="num rounded-lg border border-line bg-surface-2 px-2 py-1 text-xs font-bold"
              aria-label="ساعت"
            />
          </div>

          <JalaliDatePicker value={shownInstant} onChange={(instant) => instant !== null && onPickDay(jalaliStartOfDay(jalaliDateOfInstant(instant)))} />
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-ink-faint">برچسب‌ها</h3>
          <TagPicker kind="log" value={tags} onChange={setTags} space={space} />
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-ink-faint">ارتباط با تسک</h3>
          <div className="flex flex-wrap gap-1.5">
            {openTasks.length === 0 ? <p className="text-xs text-ink-faint">تسک بازی وجود ندارد.</p> : null}
            {openTasks.map((task) => {
              const active = taskIds.includes(task.id);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setTaskIds(active ? taskIds.filter((id) => id !== task.id) : [...taskIds, task.id])}
                  aria-pressed={active}
                  className={`max-w-full truncate rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:text-ink'
                  }`}
                >
                  {task.title}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
