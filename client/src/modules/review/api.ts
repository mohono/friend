import { api, queryString } from '../../lib/api';
import type { DayReview, RangeReview } from '@friend/shared';

export const reviewApi = {
  day: (range?: { from?: number; to?: number }) =>
    api.get<DayReview>(`/api/review/day${queryString(range ?? {})}`),
  range: (range: { from: number; to: number }) =>
    api.get<RangeReview>(`/api/review/range${queryString(range)}`),
};
