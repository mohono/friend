import { useQuery } from '@tanstack/react-query';
import { reviewApi } from './api';

export function useDayReview(range: { from?: number; to?: number }) {
  return useQuery({
    queryKey: ['review', 'day', range],
    queryFn: () => reviewApi.day(range),
    staleTime: 15_000,
  });
}

export function useRangeReview(range: { from: number; to: number }) {
  return useQuery({
    queryKey: ['review', 'range', range],
    queryFn: () => reviewApi.range(range),
    staleTime: 15_000,
  });
}
