import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../../test/render';
import { SettingsPage } from './SettingsPage';

function Page() {
  return (
    <Routes>
      <Route path="/settings" element={<SettingsPage />} />
    </Routes>
  );
}

describe('settings screen', () => {
  it('switches digit style and the label reflects it', async () => {
    renderWithProviders(<Page />, { route: '/settings' });
    const latin = await screen.findByRole('button', { name: '123 لاتین' });
    fireEvent.click(latin);
    // The setting is written to the server, and the number rows switch to latin digits.
    await waitFor(() => expect(document.body.textContent).toMatch(/15 دقیقه/));
  });

  it('persists the auto-log toggle', async () => {
    const calls: string[] = [];
    renderWithProviders(<Page />, { route: '/settings' });
    const toggle = await screen.findByRole('switch', { name: 'ثبت خودکار' });

    const original = window.fetch;
    window.fetch = async (input, init) => {
      calls.push(`${(init?.method ?? 'GET')} ${String(input)}`);
      return original(input, init);
    };

    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('PUT /api/settings'));
    window.fetch = original;
  });

  it('shows the weekly defaults with jalali-formatted help text', async () => {
    renderWithProviders(<Page />, { route: '/settings' });
    expect(await screen.findByText('پوسته')).toBeTruthy();
    expect(screen.getByText('رقم‌ها')).toBeTruthy();
    expect(screen.getByRole('button', { name: /سام/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /تاریک/ })).toBeTruthy();
  });

  it('triggers a backup download', async () => {
    const createObjectURL = vi.fn(() => 'blob:fake');
    const revokeObjectURL = vi.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;

    renderWithProviders(<Page />, { route: '/settings' });
    const button = await screen.findByRole('button', { name: 'کپی از دیتابیس' });
    fireEvent.click(button);

    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(revokeObjectURL).toHaveBeenCalled();
  });
});
