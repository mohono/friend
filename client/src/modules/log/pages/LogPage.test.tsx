import { addJalaliDays, dayRange, todayJalali } from '@friend/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/render';
import { LogPage } from './LogPage';

it('opens the dated form for a past day and saves both times within that day', async () => {
  const yesterday = addJalaliDays(todayJalali(), -1);
  const range = dayRange(yesterday);
  const save = vi.fn();
  renderWithProviders(<LogPage />, {
    route: `/log?day=${yesterday.jy}-${yesterday.jm}-${yesterday.jd}`,
    apiResponse: (url, init) => {
      if (url.startsWith('/api/log/day?')) {
        return Response.json({
          range, entries: [], gaps: [],
          summary: { split: { workMs: 0, personalMs: 0 }, trackedMs: 0, entryCount: 0, ongoingCount: 0 },
        });
      }
      if (url.startsWith('/api/tasks?')) return Response.json({ items: [] });
      if (url.startsWith('/api/tags')) return Response.json([]);
      if (url === '/api/log' && init?.method === 'POST') {
        save(JSON.parse(String(init.body)));
        return Response.json({ overlaps: [] }, { status: 201 });
      }
    },
  });

  expect(screen.queryByRole('textbox', { name: 'ثبت گزارش روزانه' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^ثبت برای / }));
  fireEvent.change(screen.getByRole('textbox', { name: 'شرح گزارش' }), { target: { value: 'مطالعه' } });
  fireEvent.click(screen.getByRole('button', { name: 'ذخیره' }));

  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  const [{ startAt, endAt }] = save.mock.calls[0]!;
  expect(startAt).toBeGreaterThanOrEqual(range.start);
  expect(endAt).toBeLessThan(range.end);
  expect(endAt).toBeGreaterThan(startAt);
});
