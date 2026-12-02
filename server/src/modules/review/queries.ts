import {
  addJalaliDays,
  jalaliDateOfInstant,
  jalaliStartOfDay,
  jalaliToEpochDay,
  type DayBucket,
  type DayReview,
  type InstantRange,
  type Space,
} from '@friend/shared';
import type { Db } from '../../db/client.js';

/**
 * Aggregates that span tasks, log and notes. This module is deliberately read-only: it queries the
 * tables other modules own, but never writes to them, which is what keeps the modules separable.
 * Grouping into Jalali days happens in JS, because the calendar lives in `shared`, not in SQL.
 */
export function dayReview(db: Db, range: InstantRange, now = Date.now()): DayReview {
  const tasks = db
    .prepare(
      `select
        coalesce(sum(case when due_at >= @from and due_at < @to then 1 else 0 end), 0) as due,
        coalesce(sum(case when status != 'done' and due_at >= @from and due_at < @to then 1 else 0 end), 0) as openDue,
        coalesce(sum(case when status != 'done' then 1 else 0 end), 0) as open,
        coalesce(sum(case when status = 'done' and completed_at >= @from and completed_at < @to then 1 else 0 end), 0) as completed,
        coalesce(sum(case when status != 'done' and due_at is not null and due_at < @from then 1 else 0 end), 0) as overdue,
        coalesce(sum(case when status != 'done' and due_at >= @from and due_at < @to then coalesce(estimated_minutes, 0) else 0 end), 0) as estimatedMinutes
       from tasks`,
    )
    .get({ from: range.start, to: range.end }) as Record<
    'due' | 'openDue' | 'open' | 'completed' | 'overdue' | 'estimatedMinutes',
    number
  >;

  const bySpaceRows = db
    .prepare(
      `select space, count(*) as total from tasks
       where status != 'done' and (due_at is null or (due_at >= @from and due_at < @to))
       group by space`,
    )
    .all({ from: range.start, to: range.end }) as { space: Space; total: number }[];
  const bySpace: Record<Space, number> = { work: 0, personal: 0 };
  for (const row of bySpaceRows) bySpace[row.space] = row.total;

  const log = db
    .prepare(
      `select
         count(*) as entries,
         coalesce(sum(max(min(coalesce(end_at, @now), @to), @from) - max(start_at, @from)), 0) as trackedMs,
         coalesce(sum(case when end_at is null then 1 else 0 end), 0) as ongoing,
         coalesce(sum(case when space = 'work' then max(min(coalesce(end_at, @now), @to) - max(start_at, @from), 0) else 0 end), 0) as workMs,
         coalesce(sum(case when space = 'personal' then max(min(coalesce(end_at, @now), @to) - max(start_at, @from), 0) else 0 end), 0) as personalMs
       from log_entries
       where start_at < @to and (end_at is null or end_at > @from)`,
    )
    .get({ from: range.start, to: range.end, now }) as Record<'entries' | 'trackedMs' | 'ongoing' | 'workMs' | 'personalMs', number>;

  const notes = db
    .prepare('select count(*) as created from notes where created_at >= @from and created_at < @to')
    .get({ from: range.start, to: range.end }) as { created: number };

  return {
    range,
    tasks: { ...tasks, bySpace },
    log: { entries: log.entries, trackedMs: log.trackedMs, ongoing: log.ongoing, split: { workMs: log.workMs, personalMs: log.personalMs } },
    notes,
  };
}

export function dayBuckets(db: Db, range: InstantRange, now = Date.now()): DayBucket[] {
  const tasks = db
    .prepare(
      `select completed_at as at, 1 as completed, 0 as created from tasks where status = 'done' and completed_at >= @from and completed_at < @to
       union all
       select created_at as at, 0 as completed, 1 as created from tasks where created_at >= @from and created_at < @to`,
    )
    .all({ from: range.start, to: range.end }) as { at: number; completed: number; created: number }[];

  const logRows = db
    .prepare(
      `select start_at as at, space, coalesce(end_at, @now) as endedAt from log_entries
       where start_at < @to and (end_at is null or end_at > @from)`,
    )
    .all({ from: range.start, to: range.end, now }) as { at: number; space: Space; endedAt: number }[];

  const noteRows = db
    .prepare('select created_at as at from notes where created_at >= @from and created_at < @to')
    .all({ from: range.start, to: range.end }) as { at: number }[];

  const buckets = new Map<string, DayBucket>();

  // Seed one bucket per day in the range, so a day with nothing logged still shows on the chart.
  let cursor = jalaliDateOfInstant(range.start);
  const lastDay = jalaliDateOfInstant(Math.max(range.start, range.end - 1));
  for (let guard = 0; guard < 400; guard += 1) {
    const dayStart = jalaliStartOfDay(cursor);
    const dayEnd = jalaliStartOfDay(addJalaliDays(cursor, 1));
    buckets.set(`${cursor.jy}-${cursor.jm}-${cursor.jd}`, {
      from: dayStart,
      to: dayEnd,
      dayKey: `${cursor.jy}-${cursor.jm}-${cursor.jd}`,
      tasksCompleted: 0,
      tasksCreated: 0,
      trackedMs: 0,
      workMs: 0,
      personalMs: 0,
      noteCount: 0,
    });
    if (jalaliToEpochDay(cursor.jy, cursor.jm, cursor.jd) >= jalaliToEpochDay(lastDay.jy, lastDay.jm, lastDay.jd)) break;
    cursor = addJalaliDays(cursor, 1);
  }

  const bucketFor = (instant: number): DayBucket | undefined => {
    const day = jalaliDateOfInstant(instant);
    return buckets.get(`${day.jy}-${day.jm}-${day.jd}`);
  };

  for (const row of tasks) {
    const bucket = bucketFor(row.at);
    if (!bucket) continue;
    bucket.tasksCompleted += row.completed;
    bucket.tasksCreated += row.created;
  }
  for (const row of logRows) {
    // Split the block across the days it touches: work from 23:00 to 01:00 belongs to both days.
    for (const bucket of buckets.values()) {
      const withinRange = Math.min(row.endedAt, bucket.to, range.end) - Math.max(row.at, bucket.from, range.start);
      if (withinRange <= 0) continue;
      bucket.trackedMs += withinRange;
      if (row.space === 'work') bucket.workMs += withinRange;
      else bucket.personalMs += withinRange;
    }
  }
  for (const row of noteRows) {
    const bucket = bucketFor(row.at);
    if (bucket) bucket.noteCount += 1;
  }

  return [...buckets.values()].sort((a, b) => a.from - b.from);
}
