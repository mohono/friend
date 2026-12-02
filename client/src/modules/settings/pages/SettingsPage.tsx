import {
  DatabaseBackup,
  Download,
  MonitorSmartphone,
  FileDown,
  FileUp,
  Gauge,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { importEnvelopeSchema, type ImportEnvelope, type ThemeSetting } from '@friend/shared';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { useApp } from '../../../app/providers/AppProvider';
import { useToast } from '../../../app/providers/ToastProvider';
import { errorMessage } from '../../../lib/errors';
import { useFormatter } from '../../../lib/use-formatter';
import { dataApi } from '../api';

const THEME_OPTIONS: SegmentOption<ThemeSetting>[] = [
  { value: 'system', label: 'سام', icon: MonitorSmartphone },
  { value: 'light', label: 'روشن', icon: Sun },
  { value: 'dark', label: 'تاریک', icon: Moon },
];

const DIGIT_OPTIONS: SegmentOption<'fa' | 'en'>[] = [
  { value: 'fa', label: '۱۲۳ فارسی' },
  { value: 'en', label: '123 لاتین' },
];

const SPACE_OPTIONS: SegmentOption<'work' | 'personal'>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

const PRIORITY_OPTIONS: SegmentOption<'0' | '1' | '2' | '3'>[] = [
  { value: '0', label: 'بی‌اولویت' },
  { value: '1', label: 'کم' },
  { value: '2', label: 'متوسط' },
  { value: '3', label: 'فوری' },
];

export function SettingsPage() {
  const { settings, save } = useApp();
  const format = useFormatter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<ImportEnvelope | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(label);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const pickFile = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const envelope = importEnvelopeSchema.parse(parsed);
      setPendingFile(envelope);
    } catch {
      toast.error('این فایل، پشتیبان این برنامه نیست.');
    }
  };

  const applyImport = () =>
    run('import', async () => {
      if (!pendingFile) return;
      await dataApi.importJson(pendingFile);
      setPendingFile(null);
      if (fileInput.current) fileInput.current.value = '';
      await queryClient.invalidateQueries();
      toast.success('داده‌ها جایگزین شد.');
    });

  return (
    <div className="flex flex-col gap-4">
      <Section icon={Palette} title="نمایش" description="تقویم همیشه شمسی و ساعت همیشه ۲۴ ساعته است.">
        <Row label="پوسته">
          <SegmentedControl options={THEME_OPTIONS} value={settings.theme} onChange={(theme) => void save({ theme })} ariaLabel="پوسته" size="sm" />
        </Row>
        <Row label="رقم‌ها">
          <SegmentedControl options={DIGIT_OPTIONS} value={settings.digits} onChange={(digits) => void save({ digits })} ariaLabel="سبک ارقام" size="sm" />
        </Row>
      </Section>

      <Section icon={Sparkles} title="پیش‌فرض‌ها" description="چیزهایی که هر روز لازم ندارید دوباره انتخاب کنید.">
        <Row label="فضای پیش‌فرض">
          <SegmentedControl
            options={SPACE_OPTIONS}
            value={settings.defaultSpace}
            onChange={(defaultSpace) => void save({ defaultSpace })}
            ariaLabel="فضای پیش‌فرض"
            size="sm"
          />
        </Row>
        <Row label="اولویت پیش‌فرض تسک">
          <SegmentedControl
            options={PRIORITY_OPTIONS}
            value={String(settings.defaultTaskPriority) as '0' | '1' | '2' | '3'}
            onChange={(priority) => void save({ defaultTaskPriority: Number(priority) as 0 | 1 | 2 | 3 })}
            ariaLabel="اولویت پیش‌فرض"
            size="sm"
          />
        </Row>
      </Section>

      <Section icon={Timer} title="عادت‌ها" description="این برنامه یادآوری نمی‌فرستد؛ فقط ثبت را بی‌زحمت نگه می‌دارد.">
        <Row label="ثبت خودکار در گزارش روز" hint="وقتی تسکی را تیک می‌زنید، یک بازه‌ی زمانی هم برایتان نوشته شود.">
          <Toggle checked={settings.autoLogOnTaskDone} onChange={(autoLogOnTaskDone) => void save({ autoLogOnTaskDone })} label="ثبت خودکار" />
        </Row>
        <NumberRow
          label="طول پیش‌فرض آن بازه"
          value={settings.taskDoneLogMinutes}
          min={1}
          max={600}
          suffix="دقیقه"
          onChange={(taskDoneLogMinutes) => void save({ taskDoneLogMinutes })}
        />
        <NumberRow
          label="نمایش فاصله‌های خالیِ بیشتر از"
          value={settings.gapHighlightMinutes}
          min={0}
          max={480}
          suffix="دقیقه"
          onChange={(gapHighlightMinutes) => void save({ gapHighlightMinutes })}
        />
      </Section>

      <Section icon={DatabaseBackup} title="داده‌ها" description="همه‌چیز در یک فایل SQLite روی همین ماشین است.">
        <div className="flex flex-wrap gap-2">
          <ActionButton
            icon={Download}
            label="پشتیبان JSON"
            busy={busy === 'json'}
            onClick={() => run('json', dataApi.exportJson)}
          />
          <ActionButton
            icon={FileDown}
            label="تسک‌ها (CSV)"
            busy={busy === 'tasks'}
            onClick={() => run('tasks', dataApi.exportTasks)}
          />
          <ActionButton icon={FileDown} label="گزارش روز (CSV)" busy={busy === 'log'} onClick={() => run('log', dataApi.exportLog)} />
          <ActionButton
            icon={DatabaseBackup}
            label="کپی از دیتابیس"
            hint="یک نسخه‌ی آماده‌ی بازگردانی، با SQLite backup API"
            busy={busy === 'backup'}
            onClick={() => run('backup', dataApi.backup)}
          />
          <ActionButton icon={FileUp} label="بازیابی از فایل JSON" busy={busy === 'import'} onClick={() => fileInput.current?.click()} />
        </div>

        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void pickFile(file);
          }}
        />

        {pendingFile ? (
          <div className="mt-3 rounded-2xl border border-warn/40 bg-warn/10 p-3 text-xs">
            <p className="font-bold text-warn">جایگزینی کامل؟</p>
            <p className="mt-1 leading-relaxed text-ink-soft">
              این فایل {format.number(pendingFile.data.tasks?.length ?? 0)} تسک،{' '}
              {format.number(pendingFile.data.log_entries?.length ?? 0)} گزارش و{' '}
              {format.number(pendingFile.data.notes?.length ?? 0)} یادداشت دارد. داده‌های فعلی حذف می‌شوند — پیشنهاد می‌کنیم
              اول یک پشتیبان بگیرید.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={applyImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-urgent px-3 py-1.5 font-bold text-white transition hover:opacity-90"
              >
                <Upload size={13} aria-hidden /> جایگزین کن
              </button>
              <button
                type="button"
                onClick={() => setPendingFile(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 font-semibold text-ink-soft"
              >
                <RotateCcw size={13} aria-hidden /> لغو
              </button>
            </div>
          </div>
        ) : null}
      </Section>

      <Section icon={Gauge} title="درباره" description="یک‌نفره، بدون حساب کاربری و بدون اینترنت.">
        <ul className="flex flex-col gap-1 text-xs text-ink-soft">
          <li className="flex items-center gap-2">
            <Trash2 size={13} className="text-ink-faint" aria-hidden />
            حذف کامل: پوشه‌ی <code className="num rounded bg-surface-2 px-1">data/</code> را ببندید و پاک کنید.
          </li>
          <li>برای باز کردن با گوشی، هنگام اجرا <code className="num rounded bg-surface-2 px-1">HOST=0.0.0.0</code> را تنظیم کنید.</li>
        </ul>
      </Section>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Palette;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <header className="mb-3 flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand" aria-hidden>
          <Icon size={16} />
        </span>
        <div>
          <h2 className="text-sm font-bold">{title}</h2>
          {description ? <p className="mt-0.5 text-[11px] leading-relaxed text-ink-faint">{description}</p> : null}
        </div>
      </header>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {hint ? <p className="mt-0.5 text-[11px] leading-relaxed text-ink-faint">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function NumberRow({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  const format = useFormatter();
  return (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={5}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="w-28 accent-[var(--color-brand)]"
          aria-label={label}
        />
        <span className="num w-20 text-end text-xs font-bold text-ink-soft">
          {format.number(value)} {suffix}
        </span>
      </div>
    </Row>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 rounded-full transition-colors duration-200 ${checked ? 'bg-brand' : 'bg-surface-2 ring-1 ring-line'}`}
    >
      <span
        className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all duration-200 ${
          checked ? 'start-6' : 'start-1'
        }`}
      />
    </button>
  );
}

function ActionButton({
  icon: Icon,
  label,
  hint,
  busy,
  onClick,
}: {
  icon: typeof Download;
  label: string;
  hint?: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      disabled={busy}
      className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink-soft transition enabled:hover:border-brand enabled:hover:text-brand enabled:active:scale-95 disabled:opacity-50"
    >
      <Icon size={14} aria-hidden />
      {label}
    </button>
  );
}
