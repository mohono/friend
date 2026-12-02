import { screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './AppShell';
import { renderWithProviders } from '../../test/render';

function Shell() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<h2>امروز</h2>} />
        <Route path="/tasks" element={<h2>تسک‌ها</h2>} />
      </Route>
    </Routes>
  );
}

describe('app shell', () => {
  it('renders every registered module as a navigation link', async () => {
    renderWithProviders(<Shell />, { route: '/' });
    for (const label of ['امروز', 'تسک‌ها', 'گزارش روز', 'یادداشت‌ها', 'مرور', 'تنظیمات']) {
      const links = await screen.findAllByRole('link', { name: new RegExp(label) });
      expect(links.length, label).toBeGreaterThan(0);
    }
  });

  it('marks the active section for both nav styles', () => {
    renderWithProviders(<Shell />, { route: '/tasks' });
    const active = screen.getAllByRole('link', { name: /تسک‌ها/ });
    expect(active.some((link) => link.getAttribute('aria-current') === 'page')).toBe(true);
  });

  it('shows the Jalali date and 24-hour clock in the top bar', async () => {
    renderWithProviders(<Shell />, { route: '/' });
    const header = await screen.findByRole('banner');
    // Day number, Persian month name, then a 24-hour time — all in Persian digits.
    expect(header.textContent).toMatch(/[؀-ۿ]+ [۰-۹]{1,2} [؀-ۿ]+ · [۰-۹]{2}:[۰-۹]{2}/);
    expect(header.textContent).not.toMatch(/Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/i);
    expect(header.textContent).not.toMatch(/[APap][Mm]/);
  });

  it('switches the global space and remembers it', async () => {
    renderWithProviders(<Shell />, { route: '/' });
    const work = await screen.findByRole('button', { name: 'کاری' });
    fireEvent.click(work);
    expect(work.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('yar.space')).toBe('work');
  });

  it('toggles the theme, writing it to the document root', async () => {
    renderWithProviders(<Shell />, { route: '/' });
    const toggle = await screen.findByRole('button', { name: /حالت تاریک/ });
    fireEvent.click(toggle);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
  });

  it('keeps the shell usable and warns when the api is unreachable', async () => {
    renderWithProviders(<Shell />, { route: '/', settingsFails: true });
    // A failed settings call must not blank the screen: the shell still renders, with a warning.
    expect(await screen.findAllByRole('link', { name: /تسک‌ها/ }).then((items) => items.length)).toBeGreaterThan(0);
    expect(await screen.findByRole('alert')).toHaveTextContent('سرور در دسترس نیست');
  });
});
