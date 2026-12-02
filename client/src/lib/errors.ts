import { ApiError } from './api';

/** Short Persian copy for failures the user can actually act on. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return error.message;
    if (error.status === 404) return 'این مورد دیگر وجود ندارد.';
    if (error.status === 403) return 'این درخواست مجاز نیست.';
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'یک خطای غیرمنتظره رخ داد.';
}

