import {
  dayRange,
  rangeQuerySchema,
  todayJalali,
  weekRange,
  type InstantRange,
  type RangeReview,
} from '@friend/shared';
import type { FastifyInstance } from 'fastify';
import { parseOr } from '../../http/validate.js';
import type { ModuleContext } from '../types.js';
import { dayBuckets, dayReview } from './queries.js';

function resolveRange(query: { from?: number; to?: number }, fallback: InstantRange): InstantRange {
  return { start: query.from ?? fallback.start, end: query.to ?? fallback.end };
}

/** Read-only aggregates over tasks, log and notes. The module owns no tables. */
export function registerReviewRoutes(app: FastifyInstance, ctx: ModuleContext): void {
  app.get('/api/review/day', (request) => {
    const query = parseOr(rangeQuerySchema, request.query);
    return dayReview(ctx.db, resolveRange(query, dayRange(todayJalali())));
  });

  app.get('/api/review/range', (request) => {
    const query = parseOr(rangeQuerySchema, request.query);
    const range = resolveRange(query, weekRange(todayJalali()));
    const buckets = dayBuckets(ctx.db, range);
    const totals = buckets.reduce<RangeReview['totals']>(
      (sum, bucket) => ({
        tasksCompleted: sum.tasksCompleted + bucket.tasksCompleted,
        tasksCreated: sum.tasksCreated + bucket.tasksCreated,
        trackedMs: sum.trackedMs + bucket.trackedMs,
        workMs: sum.workMs + bucket.workMs,
        personalMs: sum.personalMs + bucket.personalMs,
        noteCount: sum.noteCount + bucket.noteCount,
      }),
      { tasksCompleted: 0, tasksCreated: 0, trackedMs: 0, workMs: 0, personalMs: 0, noteCount: 0 },
    );
    return { range, buckets, totals } satisfies RangeReview;
  });
}
