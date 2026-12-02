/** The app computes every "day" boundary in this timezone, regardless of host clock settings. */
export const APP_TIME_ZONE = 'Asia/Tehran';

export interface WallClock {
  year: number;
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
  /** 0-23 */
  hour: number;
  /** 0-59 */
  minute: number;
  /** 0-59; defaults to 0 when constructing a wall clock time. */
  second?: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  formatterCache.set(timeZone, created);
  return created;
}

/** The civil date and clock time that a UTC instant shows on a wall clock in `timeZone`. */
export function wallClockOf(instantMs: number, timeZone: string = APP_TIME_ZONE): WallClock {
  const parts = partsFormatter(timeZone).formatToParts(instantMs);
  const read = (type: Intl.DateTimeFormatPartTypes, fallback = 0): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : fallback;
  };
  return {
    year: read('year', 1970),
    month: read('month', 1),
    day: read('day', 1),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };
}

/** `wall - utc` in milliseconds, truncated to whole seconds to survive sub-second instants. */
export function utcOffsetMs(instantMs: number, timeZone: string = APP_TIME_ZONE): number {
  const wall = wallClockOf(instantMs, timeZone);
  const wallAsUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second ?? 0);
  return wallAsUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Resolves a civil wall-clock time to a UTC instant by iterating on the offset, which keeps
 * results correct across historical daylight-saving changes and independent of the host timezone.
 */
export function wallToUtc(wall: WallClock, timeZone: string = APP_TIME_ZONE): number {
  const target = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second ?? 0);
  let instant = target - utcOffsetMs(target, timeZone);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const corrected = target - utcOffsetMs(instant, timeZone);
    if (corrected === instant) break;
    instant = corrected;
  }
  return instant;
}

/** Minutes from the start of the zoned calendar day, for timeline positioning. */
