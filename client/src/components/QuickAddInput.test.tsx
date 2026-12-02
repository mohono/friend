import { dayRange, todayJalali } from '@friend/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/render';
import { QuickAddInput } from './QuickAddInput';

function mockTaskSave(...statuses: number[]) {
  const save = vi.fn();
  const apiResponse = (url: string, init?: RequestInit) => {
    if (url !== '/api/tasks' || init?.method !== 'POST') return;
    save(JSON.parse(String(init.body)));
    const status = statuses.shift() ?? 201;
    return Response.json({ id: 1, title: 'تماس', error: { message: 'ذخیره نشد' } }, { status });
  };
  return { save, apiResponse };
}

describe('quick add', () => {
  it('uses the selected space, defaults a bare task to today, and waits for a successful save', async () => {
    const onDone = vi.fn();
    const { save, apiResponse } = mockTaskSave(500, 201);
    renderWithProviders(<QuickAddInput onDone={onDone} />, { apiResponse });
    const input = screen.getByRole('textbox', { name: 'ثبت سریع' });
    const submit = screen.getByRole('button', { name: 'ثبت' });

    const text = 'تماس ۳۰ دقیقه #غیرکاری';
    fireEvent.change(input, { target: { value: text } });
    expect(screen.getByText('گزارش ۳۰ دقیقه‌ای · امروز · غیرکاری')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'تسک' }));
    fireEvent.click(screen.getByRole('button', { name: 'کاری' }));
    expect(screen.getByText('تسک · امروز · کاری')).toBeInTheDocument();

    fireEvent.click(submit);
    await screen.findByText('ذخیره نشد');
    expect(input).toHaveValue(text);
    expect(onDone).not.toHaveBeenCalled();

    fireEvent.click(submit);
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(save).toHaveBeenLastCalledWith({
      title: 'تماس 30 دقیقه', space: 'work', priority: 0, tagIds: [],
      dueAt: dayRange(todayJalali()).end - 60_000, hasDueTime: false,
    });
  });

  it('honors an explicit Jalali date over the Inbox default, then returns to no date', async () => {
    const { save, apiResponse } = mockTaskSave();
    renderWithProviders(<QuickAddInput taskOnly defaultTaskDate="none" />, { apiResponse });
    const input = screen.getByRole('textbox', { name: 'تسک جدید' });
    const submit = screen.getByRole('button', { name: 'افزودن' });
    expect(screen.getByRole('button', { name: 'بدون تاریخ' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(input, { target: { value: 'تماس ۱۴۰۶/۱/۱۰' } });
    fireEvent.click(submit);
    await waitFor(() => expect(input).toHaveValue(''));
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
      title: 'تماس', dueAt: dayRange({ jy: 1406, jm: 1, jd: 10 }).end - 60_000,
    }));

    fireEvent.change(input, { target: { value: 'تماس' } });
    fireEvent.click(submit);
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ dueAt: null })));
  });
});
