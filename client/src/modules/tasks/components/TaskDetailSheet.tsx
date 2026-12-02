import {
  JALALI_WEEKDAYS_SHORT,
  TASK_STATUS_LABELS,
  jalaliDateOfInstant,
  jalaliStartOfDay,
  todayJalali,
  type RecurrenceConfig,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@friend/shared';
import { CalendarClock, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { JalaliDatePicker } from '../../../components/jalali/JalaliDatePicker';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { Sheet } from '../../../components/ui/Sheet';
import { TagPicker } from '../../../components/TagPicker';
import { useFormatter } from '../../../lib/use-formatter';
import { useCreateProject, useDeleteTask, useProjects, useSubtaskMutations, useTask, useUpdateTask } from '../hooks';

const STATUS_OPTIONS: SegmentOption<TaskStatus>[] = (Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map(
  (value) => ({ value, label: TASK_STATUS_LABELS[value] }),
);

const PRIORITY_OPTIONS: SegmentOption<'0' | '1' | '2' | '3'>[] = [
  { value: '0', label: 'بی‌اولویت' },
  { value: '1', label: 'کم' },
  { value: '2', label: 'متوسط' },
  { value: '3', label: 'فوری' },
];

type Rule = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';

const RECURRENCE_OPTIONS: SegmentOption<Rule>[] = [
  { value: 'none', label: 'بدون تکرار' },
  { value: 'daily', label: 'روزانه' },
  { value: 'weekly', label: 'هفتگی' },
  { value: 'monthly', label: 'ماهانه' },
  { value: 'custom', label: 'دلخواه' },
];

const SPACE_OPTIONS: SegmentOption<'work' | 'personal'>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

interface Draft {
  title: string;
  description: string;
  status: TaskStatus;
  space: 'work' | 'personal';
  priority: TaskPriority;
  projectId: number | null;
  dueAt: number | null;
  hasDueTime: boolean;
  estimatedMinutes: string;
  recurrence: RecurrenceConfig | null;
  tags: { id: number; name: string }[];
}

function draftOf(task: Task): Draft {
  return {
    title: task.title,
    description: task.description,
    status: task.status,
    space: task.space,
    priority: task.priority,
    projectId: task.projectId,
    dueAt: task.dueAt,
    hasDueTime: task.hasDueTime,
    estimatedMinutes: task.estimatedMinutes ? String(task.estimatedMinutes) : '',
    recurrence: task.recurrence,
    tags: task.tags,
  };
}

/** Minutes since Tehran midnight, defaulting to 09:00 for a fresh timed task. */
function minutesOfInstant(instant: number | null): number {
  if (instant === null) return 9 * 60;
  return Math.max(0, Math.round((instant - jalaliStartOfDay(jalaliDateOfInstant(instant))) / 60_000));
}

function applyMinutes(instant: number, minutes: number): number {
  return jalaliStartOfDay(jalaliDateOfInstant(instant)) + minutes * 60_000;
}

export function TaskDetailSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const format = useFormatter();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  // List rows carry no checklist, so the sheet loads the full task.
  const detail = useTask(task.id);
  const current = detail.data ?? task;
  const projects = useProjects(task.space);
  const createProject = useCreateProject();
  const subtasks = useSubtaskMutations(task.id);
  const [draft, setDraft] = useState<Draft>(() => draftOf(current));
  const [newSubtask, setNewSubtask] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDraft(draftOf(current));
    setConfirmDelete(false);
  }, [current]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(draftOf(current)), [draft, current]);
  const rule: Rule = draft.recurrence?.rule ?? 'none';
  const timeMinutes = minutesOfInstant(draft.dueAt);

  const patchRecurrence = (patch: Partial<RecurrenceConfig>) => {
    const base: RecurrenceConfig = draft.recurrence ?? { rule: 'daily', interval: 1 };
    setDraft({ ...draft, recurrence: { ...base, ...patch } });
  };

  const save = () => {
    const title = draft.title.trim();
    if (!title) return;
    update.mutate(
      {
        id: task.id,
        patch: {
          title,
          description: draft.description,
          status: draft.status,
          space: draft.space,
          priority: draft.priority,
          projectId: draft.projectId,
          dueAt: draft.dueAt,
          hasDueTime: draft.hasDueTime,
          estimatedMinutes: draft.estimatedMinutes ? Number(draft.estimatedMinutes) : null,
          recurrence: draft.recurrence,
          tagIds: draft.tags.map((tag) => tag.id),
        },
      },
      { onSuccess: () => onClose() },
    );
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="ویرایش تسک"
      footer={
        <div className="flex items-center gap-2">
          {confirmDelete ? (
            <button
              type="button"
              onClick={() => remove.mutate(task.id, { onSuccess: onClose })}
              className="rounded-xl bg-urgent px-3 py-2 text-xs font-bold text-white transition hover:opacity-90"
            >
              بله، حذف کن
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-urgent transition hover:bg-urgent/10"
            >
              <Trash2 size={14} aria-hidden />
              حذف تسک
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={!dirty || update.isPending}
            className="ms-auto rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition enabled:hover:opacity-90 enabled:active:scale-95 disabled:opacity-40"
          >
            {update.isPending ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <input
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          aria-label="عنوان تسک"
          className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base font-bold outline-none transition focus:border-brand"
        />

        <textarea
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="توضیح (اختیاری)"
          aria-label="توضیح تسک"
          rows={3}
          className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none transition focus:border-brand placeholder:text-ink-faint"
        />

        <Field label="وضعیت">
          <SegmentedControl options={STATUS_OPTIONS} value={draft.status} onChange={(status) => setDraft({ ...draft, status })} ariaLabel="وضعیت" size="sm" />
        </Field>

        <Field label="فضا">
          <SegmentedControl
            options={SPACE_OPTIONS}
            value={draft.space}
            onChange={(space) => setDraft({ ...draft, space, projectId: null })}
            ariaLabel="فضا"
            size="sm"
          />
        </Field>

        <Field label="اولویت">
          <SegmentedControl
            options={PRIORITY_OPTIONS}
            value={String(draft.priority) as '0' | '1' | '2' | '3'}
            onChange={(value) => setDraft({ ...draft, priority: Number(value) as TaskPriority })}
            ariaLabel="اولویت"
            size="sm"
          />
        </Field>

        <Field label="سررسید">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 text-sm ${draft.dueAt ? 'font-semibold' : 'text-ink-faint'}`}>
                <CalendarClock size={15} aria-hidden />
                {draft.dueAt ? (draft.hasDueTime ? `${format.date(draft.dueAt, { withYear: false })} · ${format.time(draft.dueAt)}` : format.date(draft.dueAt, { withWeekday: true, withYear: false })) : 'بدون تاریخ'}
              </span>
              {draft.dueAt ? (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, dueAt: null, hasDueTime: false })}
                  className="text-xs font-semibold text-ink-faint transition hover:text-urgent"
                >
                  پاک کردن
                </button>
              ) : null}
            </div>

            <JalaliDatePicker
              value={draft.dueAt}
              timeMinutes={timeMinutes}
              onChange={(instant) =>
                setDraft({
                  ...draft,
                  dueAt: instant === null ? null : draft.hasDueTime ? applyMinutes(instant, timeMinutes) : instant,
                  hasDueTime: instant === null ? false : draft.hasDueTime,
                })
              }
              onTimeChange={(minutes) =>
                setDraft({
                  ...draft,
                  hasDueTime: true,
                  dueAt: draft.dueAt === null ? applyMinutes(jalaliStartOfDay(todayJalali()), minutes) : applyMinutes(draft.dueAt, minutes),
                })
              }
            />

            <label className="flex items-center gap-2 text-xs text-ink-soft">
              <input
                type="checkbox"
                checked={draft.hasDueTime}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    hasDueTime: event.target.checked,
                    dueAt: draft.dueAt ?? jalaliStartOfDay(todayJalali()),
                  })
                }
                className="size-4 accent-[var(--color-brand)]"
              />
              ساعت را هم مشخص کن
            </label>
          </div>
        </Field>

        <Field label="پروژه">
          <ProjectPicker
            space={draft.space}
            value={draft.projectId}
            options={(projects.data ?? []).map((project) => ({ id: project.id, name: project.name }))}
            onChange={(projectId) => setDraft({ ...draft, projectId })}
            onCreate={(name) =>
              createProject.mutate(
                { name, space: draft.space },
                { onSuccess: (project) => setDraft({ ...draft, projectId: project.id }) },
              )
            }
          />
        </Field>

        <Field label="تخمین زمان (دقیقه)">
          <input
            type="number"
            min={1}
            max={1440}
            value={draft.estimatedMinutes}
            onChange={(event) => setDraft({ ...draft, estimatedMinutes: event.target.value })}
            placeholder="مثلاً ۴۵"
            className="num w-32 rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
          />
        </Field>

        <Field label="تکرار">
          <div className="flex flex-col gap-2">
            <SegmentedControl
              options={RECURRENCE_OPTIONS}
              value={rule}
              onChange={(next) =>
                setDraft({
                  ...draft,
                  recurrence:
                    next === 'none'
                      ? null
                      : { rule: next, interval: draft.recurrence?.interval ?? 1, unit: next === 'weekly' ? 'week' : next === 'monthly' ? 'month' : 'day' },
                })
              }
              ariaLabel="تکرار"
              size="sm"
            />
            {rule !== 'none' ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                  هر
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={draft.recurrence?.interval ?? 1}
                    onChange={(event) => patchRecurrence({ interval: Math.max(1, Number(event.target.value) || 1) })}
                    className="num w-16 rounded-lg border border-line bg-surface px-2 py-1 text-sm"
                  />
                  {rule === 'custom' ? (
                    <select
                      value={draft.recurrence?.unit ?? 'day'}
                      onChange={(event) => patchRecurrence({ unit: event.target.value as 'day' | 'week' | 'month' })}
                      className="rounded-lg border border-line bg-surface px-2 py-1 text-sm"
                    >
                      <option value="day">روز</option>
                      <option value="week">هفته</option>
                      <option value="month">ماه</option>
                    </select>
                  ) : (
                    <span>{rule === 'daily' ? 'روز' : rule === 'weekly' ? 'هفته' : 'ماه'}</span>
                  )}
                </label>
                {rule === 'weekly' ? (
                  <ul className="flex gap-1">
                    {JALALI_WEEKDAYS_SHORT.map((name, index) => {
                      const active = (draft.recurrence?.weekdays ?? []).includes(index);
                      return (
                        <li key={name}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              patchRecurrence({
                                weekdays: active
                                  ? (draft.recurrence?.weekdays ?? []).filter((day) => day !== index)
                                  : [...(draft.recurrence?.weekdays ?? []), index],
                              })
                            }
                            className={`grid size-7 place-items-center rounded-lg text-[11px] font-bold transition ${
                              active ? 'bg-brand text-white' : 'bg-surface-2 text-ink-soft hover:text-ink'
                            }`}
                          >
                            {name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </Field>

        <Field label="برچسب‌ها">
          <TagPicker kind="task" value={draft.tags} onChange={(tags) => setDraft({ ...draft, tags })} space={draft.space} />
        </Field>

        <Field label="چک‌لیست">
          <SubtaskEditor
            subtasks={current.subtasks}
            draft={newSubtask}
            setDraft={setNewSubtask}
            onAdd={() => {
              const title = newSubtask.trim();
              if (!title) return;
              subtasks.add.mutate(title, { onSuccess: () => setNewSubtask('') });
            }}
            onToggle={(id, done) => subtasks.toggle.mutate({ id, done })}
            onRemove={(id) => subtasks.remove.mutate(id)}
            busy={subtasks.add.isPending}
          />
        </Field>
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-bold text-ink-faint">{label}</h3>
      {children}
    </section>
  );
}

function ProjectPicker({
  space,
  value,
  options,
  onChange,
  onCreate,
}: {
  space: 'work' | 'personal';
  value: number | null;
  options: { id: number; name: string }[];
  onChange: (id: number | null) => void;
  onCreate: (name: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  if (creating) {
    return (
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && name.trim()) {
              onCreate(name.trim());
              setName('');
              setCreating(false);
            }
            if (event.key === 'Escape') setCreating(false);
          }}
          placeholder="نام پروژه"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <button type="button" onClick={() => setCreating(false)} className="text-xs font-semibold text-ink-faint">
          لغو
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(null)}
        className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
          value === null ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:text-ink'
        }`}
      >
        بدون پروژه
      </button>
      {options.map((project) => (
        <button
          key={project.id}
          type="button"
          onClick={() => onChange(project.id)}
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
            value === project.id ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:text-ink'
          }`}
        >
          {project.name}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="rounded-full border border-dashed border-line px-2.5 py-1 text-xs font-semibold text-ink-faint transition hover:border-brand hover:text-brand"
      >
        + پروژه‌ی {space === 'work' ? 'کاری' : 'غیرکاری'}
      </button>
    </div>
  );
}

function SubtaskEditor({
  subtasks,
  draft,
  setDraft,
  onAdd,
  onToggle,
  onRemove,
  busy,
}: {
  subtasks: Task['subtasks'];
  draft: string;
  setDraft: (value: string) => void;
  onAdd: () => void;
  onToggle: (id: number, done: boolean) => void;
  onRemove: (id: number) => void;
  busy: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {subtasks.map((subtask) => (
          <li key={subtask.id} className="flex items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => onToggle(subtask.id, !subtask.done)}
              aria-pressed={subtask.done}
              aria-label={subtask.done ? 'بازکردن زیرتسک' : 'انجام زیرتسک'}
              className={`grid size-5 shrink-0 place-items-center rounded-md border-2 text-[10px] text-white transition ${
                subtask.done ? 'border-good bg-good' : 'border-line hover:border-brand'
              }`}
            >
              {subtask.done ? '✓' : ''}
            </button>
            <span className={subtask.done ? 'text-ink-faint line-through' : ''}>{subtask.title}</span>
            <button
              type="button"
              onClick={() => onRemove(subtask.id)}
              aria-label="حذف زیرتسک"
              className="ms-auto grid size-6 place-items-center rounded-md text-ink-faint transition hover:text-urgent"
            >
              <Trash2 size={12} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onAdd();
            }
          }}
          placeholder="قدم بعدی… Enter"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand placeholder:text-ink-faint"
        />
        <button
          type="button"
          onClick={onAdd}
          disabled={!draft.trim() || busy}
          className="rounded-xl bg-surface-2 px-3 py-2 text-xs font-bold text-ink-soft transition enabled:hover:text-ink disabled:opacity-40"
        >
          افزودن
        </button>
      </div>
    </div>
  );
}
