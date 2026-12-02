import { Clock3, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { dayRange, jalaliDateOfInstant, todayJalali, type JalaliDate, type LogEntry, type TimelineGap } from '@friend/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { errorMessage } from '../../../lib/errors';
import { useFormatter } from '../../../lib/use-formatter';
import { useNow } from '../../../lib/use-now';
import { DayNavigator } from '../components/DayNavigator';
import { DaySummaryCard } from '../components/DaySummaryCard';
import { LogEntrySheet } from '../components/LogEntrySheet';
import { LogQuickAdd } from '../components/LogQuickAdd';
import { LogTimeline } from '../components/LogTimeline';
import { useDayTimeline, useFinishOngoing } from '../hooks';

function parseDay(raw: string | null, today: JalaliDate): JalaliDate {
  const parts = raw?.split('-').map(Number);
  const [jy, jm, jd] = parts ?? [];
  if (jy && jm && jd) return { jy, jm, jd };
  return today;
}

export function LogPage() {
  const [params, setParams] = useSearchParams();
  const format = useFormatter();
  const today = todayJalali(useNow(30_000));
  const day = parseDay(params.get('day'), today);
  const range = dayRange(day);
  const isToday = day.jy === today.jy && day.jm === today.jm && day.jd === today.jd;
  const dayLabel = isToday ? 'امروز' : format.day(day, { withYear: true });
  const key = { from: range.start, to: range.end };

  const timeline = useDayTimeline(key);
  const finish = useFinishOngoing(key);
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [fillingGap, setFillingGap] = useState<TimelineGap | null>(null);
  const [creating, setCreating] = useState(false);

  const goDay = (next: JalaliDate) => {
    setEditing(null);
    setFillingGap(null);
    setCreating(false);
    const stamp = jalaliDateOfInstant(dayRange(next).start);
    setParams((current) => {
      if (stamp.jy === today.jy && stamp.jm === today.jm && stamp.jd === today.jd) current.delete('day');
      else current.set('day', `${stamp.jy}-${stamp.jm}-${stamp.jd}`);
      return current;
    }, { replace: true });
  };

  const data = timeline.data;
  const finishEntry = (id: number) => {
    if (id > 0 && !finish.isPending) finish.mutate(id);
  };

  return (
    <div className="flex flex-col gap-3">
      <DayNavigator day={day} onChange={goDay} />
      {isToday && <LogQuickAdd range={key} />}
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="self-start inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-brand hover:border-brand"
      >
        <Plus size={15} aria-hidden /> ثبت برای {dayLabel}
      </button>

      {(timeline.isLoading && !data) || timeline.isPlaceholderData ? (
        <SkeletonList rows={4} />
      ) : timeline.isError ? (
        <ErrorState message={errorMessage(timeline.error)} onRetry={() => void timeline.refetch()} />
      ) : data ? (
        <>
          <DaySummaryCard timeline={data} onFinish={finishEntry} finishing={finish.isPending} />
          {data.entries.length === 0 ? (
            <EmptyState
              icon={Clock3}
              title={isToday ? 'هنوز گزارشی برای امروز ثبت نشده' : `هنوز گزارشی برای ${dayLabel} ثبت نشده`}
              description={isToday ? 'برای ثبت سریع، یک خط در کادر بالا بنویسید.' : 'از دکمهٔ بالا برای ثبت گزارش در این تاریخ استفاده کنید.'}
            />
          ) : (
            <LogTimeline
              entries={data.entries}
              gaps={data.gaps}
              onEdit={setEditing}
              onFinish={finishEntry}
              onFillGap={setFillingGap}
            />
          )}
        </>
      ) : null}

      {(editing || fillingGap || creating) && (
        <LogEntrySheet
          key={range.start}
          range={range}
          entry={editing}
          presetGap={fillingGap}
          onClose={() => {
            setEditing(null);
            setFillingGap(null);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}
