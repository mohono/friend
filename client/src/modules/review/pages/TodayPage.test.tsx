import { dayRange, todayJalali, type Task } from '@friend/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/render';
import { TodayPage } from './TodayPage';

it('opens task details from the title and restores the previous status when completion is undone', async () => {
  const range = dayRange(todayJalali());
  const task: Task = {
    id: 1, title: 'مرور پیش‌نویس', description: '', status: 'doing', space: 'personal', priority: 0,
    projectId: null, projectName: null, dueAt: range.end - 60_000, hasDueTime: false,
    recurrence: null, estimatedMinutes: null, parentId: null, completedAt: null, position: 0,
    tags: [], subtasks: [], subtaskCount: 0, subtaskDoneCount: 0, createdAt: range.start, updatedAt: range.start,
  };
  const write = vi.fn();
  renderWithProviders(<TodayPage />, {
    apiResponse: (url, init) => {
      if (url.startsWith('/api/tasks?')) {
        const items = url.includes('view=today') && task.status !== 'done' ? [task] : [];
        return Response.json({ items, total: items.length });
      }
      if (url === '/api/tasks/1') return Response.json(task);
      if (url.startsWith('/api/log/day?')) return Response.json({ entries: [] });
      if (url.startsWith('/api/review/day?')) return Response.json({ log: { trackedMs: 0 } });
      if (url.startsWith('/api/projects') || url.startsWith('/api/tags')) return Response.json([]);
      if (url === '/api/tasks/1/done' || url === '/api/tasks/1/status') {
        write(url, JSON.parse(String(init?.body)));
        task.status = url.endsWith('/done') ? 'done' : 'doing';
        return Response.json(task);
      }
    },
  });

  fireEvent.click(await screen.findByRole('button', { name: task.title }));
  const detail = await screen.findByRole('dialog');
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(within(detail).getByRole('button', { name: 'بستن' }));

  fireEvent.click(screen.getByRole('button', { name: `انجام شد: ${task.title}` }));
  fireEvent.click(await screen.findByRole('button', { name: 'واگرد' }));
  await waitFor(() => expect(write.mock.calls).toEqual([
    ['/api/tasks/1/done', { done: true }],
    ['/api/tasks/1/status', { status: 'doing' }],
  ]));
});
