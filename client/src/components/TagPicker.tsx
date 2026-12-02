import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TagKind } from '@friend/shared';
import { useCreateTag, useTags } from '../lib/use-tags';

export interface TagValue {
  id: number;
  name: string;
}

/** Chips plus one input: pick an existing tag or type a new one, Enter adds it. */
export function TagPicker({
  kind,
  value,
  onChange,
  space = 'any',
}: {
  kind: TagKind;
  value: TagValue[];
  onChange: (tags: TagValue[]) => void;
  space?: 'work' | 'personal' | 'any';
}) {
  const tags = useTags(kind, 'all');
  const create = useCreateTag(kind);
  const [draft, setDraft] = useState('');

  const selectedIds = useMemo(() => new Set(value.map((tag) => tag.id)), [value]);
  const suggestions = useMemo(
    () => (tags.data ?? []).filter((tag) => !selectedIds.has(tag.id)).slice(0, 8),
    [tags.data, selectedIds],
  );

  const add = (tag: TagValue) => {
    if (selectedIds.has(tag.id)) return;
    onChange([...value, tag]);
  };

  const submitDraft = () => {
    const name = draft.trim().replace(/^#/, '');
    if (!name) return;
    const existing = (tags.data ?? []).find((tag) => tag.name === name);
    if (existing) {
      add({ id: existing.id, name: existing.name });
      setDraft('');
      return;
    }
    create.mutate({ name, space: space === 'any' ? null : space }, {
      onSuccess: (created) => {
        add({ id: created.id, name: created.name });
        setDraft('');
      },
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <li key={tag.id}>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-1 text-xs font-semibold text-brand">
                #{tag.name}
                <button
                  type="button"
                  onClick={() => onChange(value.filter((item) => item.id !== tag.id))}
                  aria-label={`برداشتن برچسب ${tag.name}`}
                  className="grid size-4 place-items-center rounded-full transition hover:bg-brand/20"
                >
                  <X size={11} aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-center gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submitDraft();
            }
          }}
          placeholder="برچسب… (Enter برای افزودن)"
          aria-label="افزودن برچسب"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none transition focus:border-brand placeholder:text-ink-faint"
        />
        <button
          type="button"
          onClick={submitDraft}
          disabled={!draft.trim()}
          aria-label="افزودن برچسب"
          className="grid size-9 place-items-center rounded-xl border border-line text-ink-soft transition enabled:hover:border-brand enabled:hover:text-brand disabled:opacity-40"
        >
          <Plus size={15} aria-hidden />
        </button>
      </div>

      {suggestions.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {suggestions.map((tag) => (
            <li key={tag.id}>
              <button
                type="button"
                onClick={() => add({ id: tag.id, name: tag.name })}
                className="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-soft transition hover:border-brand hover:text-brand"
              >
                #{tag.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
