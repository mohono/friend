import type { EpochMs, Id, Space } from '@friend/shared';

export interface DomainEvents {
  'task.completed': {
    taskId: Id;
    title: string;
    space: Space;
    completedAt: EpochMs;
    estimatedMinutes: number | null;
    /** True when the task repeats, so listeners know another occurrence is coming. */
    recurring: boolean;
    /** Per-check override of the auto-log setting; null means use the stored preference. */
    autoLog?: boolean | null;
  };
  'task.reopened': { taskId: Id; status: 'todo' | 'doing' };
  'task.deleted': { taskId: Id };
  'log.created': { logId: Id; source: string | null; space: Space; startAt: EpochMs; endAt: EpochMs | null };
  'log.deleted': { logId: Id };
  'note.created': { noteId: Id; space: Space };
  'note.deleted': { noteId: Id };
}

export type EventName = keyof DomainEvents;
type Handler<K extends EventName> = (payload: DomainEvents[K]) => void;

/**
 * Modules talk to each other only through these events, which is what keeps the tasks module from
 * importing the log module when a checked-off task needs an automatic timeline entry.
 */
export class EventBus {
  private readonly handlers = new Map<EventName, Set<Handler<EventName>>>();

  constructor(private readonly onError: (error: unknown, event: EventName) => void = () => {}) {}

  on<K extends EventName>(event: K, handler: Handler<K>): () => void {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as Handler<EventName>);
    this.handlers.set(event, set);
    return () => set.delete(handler as Handler<EventName>);
  }

  emit<K extends EventName>(event: K, payload: DomainEvents[K]): void {
    for (const handler of this.handlers.get(event) ?? []) {
      try {
        handler(payload);
      } catch (error) {
        // A listener failure must never lose the write the user just made.
        this.onError(error, event);
      }
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
