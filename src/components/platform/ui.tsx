"use client";
/**
 * LegalMind UI kit. Pages compose these primitives instead of writing their own
 * markup for buttons, dialogs, states, forms and feedback, so the product stays
 * visually and behaviourally consistent.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ApiError,
  errorMessage,
  fileProblem,
  FILE_ACCEPT,
  initials,
  title as titleCase,
} from "@/lib/platform";
import * as cache from "@/lib/platform-cache";
import { useSession } from "./session";
import { Icon, type IconName } from "./icons";

/* ------------------------------------------------------------------ data */
export function useData<T>(path: string | null) {
  const { user } = useSession();
  const key = (user?.id || "guest") + ":" + path;
  const listen = useCallback(
    (listener: () => void) =>
      path ? cache.subscribe(key, path, listener) : () => {},
    [key, path],
  );
  const read = useCallback(
    () => (path ? cache.snapshot(key, path) : cache.EMPTY),
    [key, path],
  );
  const loaded = useSyncExternalStore(listen, read, () => cache.EMPTY);
  useEffect(() => {
    if (path) void cache.load(key, path);
  }, [key, path]);
  const reload = useCallback(async () => {
    if (path) await cache.load(key, path, true);
  }, [key, path]);
  const loadMore = useCallback(async () => {
    if (path) await cache.loadMore(key, path);
  }, [key, path]);
  return {
    data: loaded.data as T | null,
    error: loaded.error,
    /** True until the first response (or error) for this path arrives. */
    loading: Boolean(path) && loaded.data === null && !loaded.error,
    reload,
    loadMore,
    hasMore: loaded.hasMore,
  };
}

/* ---------------------------------------------------------------- toasts */
type Toast = { id: number; tone: "success" | "danger" | "info"; text: string };
const ToastContext = createContext<{
  success: (text: string) => void;
  error: (error: unknown, fallback?: string) => void;
  info: (text: string) => void;
} | null>(null);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = next.current++;
    // Identical consecutive messages are not stacked.
    setItems((all) =>
      all.some((t) => t.text === text) ? all : [...all.slice(-3), { id, tone, text }],
    );
    setTimeout(
      () => setItems((all) => all.filter((t) => t.id !== id)),
      tone === "danger" ? 8000 : 4500,
    );
  }, []);
  const value = useMemo(
    () => ({
      success: (text: string) => push("success", text),
      info: (text: string) => push("info", text),
      error: (error: unknown, fallback?: string) =>
        push("danger", typeof error === "string" ? error : errorMessage(error, fallback)),
    }),
    [push],
  );
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="lm-toasts" role="region" aria-label="Notifications">
        {items.map((item) => (
          <div
            key={item.id}
            className="lm-toast"
            data-tone={item.tone}
            role={item.tone === "danger" ? "alert" : "status"}
          >
            <Icon
              name={
                item.tone === "success"
                  ? "checkCircle"
                  : item.tone === "danger"
                    ? "alert"
                    : "info"
              }
            />
            <p>{item.text}</p>
            <button
              aria-label="Dismiss"
              onClick={() => setItems((all) => all.filter((t) => t.id !== item.id))}
            >
              <Icon name="x" size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
/** `toast.success("Saved")`, `toast.error(error)` — errors are normalised to safe text. */
export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("ToastProvider missing");
  return value;
}

/* --------------------------------------------------------------- actions */
/**
 * Run an async mutation once: tracks `busy`, blocks double submits, shows a
 * toast on failure (and on success when `success` is given).
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(
    async <T,>(
      name: string,
      task: () => Promise<T>,
      success?: string,
    ): Promise<T | undefined> => {
      if (running.current) return undefined;
      running.current = true;
      setBusy(name);
      try {
        const result = await task();
        if (success) toast.success(success);
        return result;
      } catch (error) {
        toast.error(error);
        return undefined;
      } finally {
        running.current = false;
        setBusy(null);
      }
    },
    [toast],
  );
  return { busy, run };
}

type ButtonProps = {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
  size?: "small" | "medium" | "large";
  icon?: IconName;
  iconRight?: IconName;
  busy?: boolean;
  block?: boolean;
  href?: string;
  children?: ReactNode;
  /** Required for icon-only buttons. */
  label?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;
export function Button({
  variant = "primary",
  size = "medium",
  icon,
  iconRight,
  busy,
  block,
  href,
  children,
  label,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = [
    "lm-button",
    variant === "primary" ? "" : variant === "danger-solid" ? "danger solid" : variant,
    size === "medium" ? "" : size,
    block ? "block" : "",
    !children ? "icon" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const content = (
    <>
      {icon && <Icon name={icon} size={size === "small" ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === "small" ? 15 : 17} />}
    </>
  );
  if (href)
    return (
      <Link className={classes} href={href} aria-label={label} title={label}>
        {content}
      </Link>
    );
  return (
    <button
      type={type}
      className={classes}
      aria-busy={busy || undefined}
      aria-label={label}
      title={label}
      {...rest}
      disabled={rest.disabled || busy}
    >
      {content}
    </button>
  );
}

/* ---------------------------------------------------------------- status */
export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "primary";
const TONES: Record<string, Tone> = {
  ACTIVE: "success",
  ACCEPTED: "success",
  APPROVED: "success",
  COMPLETED: "success",
  CONFIRMED: "success",
  FULLY_SIGNED: "success",
  PAID: "success",
  RESOLVED: "success",
  VERIFIED: "success",
  SENT: "info",
  SUBMITTED: "info",
  IN_PROGRESS: "info",
  UNDER_REVIEW: "info",
  UNDER_DISCUSSION: "info",
  NEGOTIATING: "info",
  OPEN: "info",
  ASSIGNED: "info",
  PROPOSED: "info",
  PARTIAL: "info",
  PARTIALLY_SIGNED: "info",
  HEARING_COMPLETED: "info",
  PENDING: "warning",
  SIGNING_PENDING: "warning",
  CHANGES_REQUESTED: "warning",
  REVISION_REQUESTED: "warning",
  AMENDMENT_PENDING: "warning",
  CLOSURE_REQUESTED: "warning",
  COMPLETION_REQUESTED: "warning",
  TERMINATION_REQUESTED: "warning",
  TERMINATION_PENDING: "warning",
  AWAITING_CLIENT_INFORMATION: "warning",
  AWAITING_WAKEEL_ACTION: "warning",
  AWAITING_HEARING: "warning",
  AWAITING_DECISION: "warning",
  ON_HOLD: "warning",
  UNPAID: "warning",
  HIGH: "warning",
  URGENT: "danger",
  REJECTED: "danger",
  DECLINED: "danger",
  DISPUTED: "danger",
  DISMISSED: "danger",
  TERMINATED: "danger",
  SUSPENDED: "danger",
};
const LABELS: Record<string, string> = {
  SENT: "Sent for review",
  SIGNING_PENDING: "Awaiting signatures",
  REVISION_REQUESTED: "Changes requested",
  CLOSURE_REQUESTED: "Completion requested",
  TERMINATION_PENDING: "Termination pending",
};
export function statusTone(status: string): Tone {
  return TONES[status.toUpperCase()] || "neutral";
}
export function statusLabel(status: string) {
  return LABELS[status.toUpperCase()] || titleCase(status);
}
export function Badge({
  tone = "neutral",
  children,
  plain,
}: {
  tone?: Tone;
  children: ReactNode;
  plain?: boolean;
}) {
  return (
    <span className={"lm-badge" + (plain ? " plain" : "")} data-tone={tone}>
      {children}
    </span>
  );
}
/** Status pill with the product-wide colour and wording for that status. */
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>;
}
export function Alert({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: Exclude<Tone, "neutral" | "primary"> | "neutral";
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className="lm-alert"
      data-tone={tone}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon
        name={
          tone === "success"
            ? "checkCircle"
            : tone === "danger" || tone === "warning"
              ? "alert"
              : "info"
        }
      />
      <div>
        {title && <strong>{title}</strong>}
        {children}
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------------------------------------- layout */
export type Crumb = { label: string; href?: string };
export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumbs,
  badge,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: Crumb[];
  badge?: ReactNode;
}) {
  return (
    <>
      {breadcrumbs && (
        <nav className="lm-breadcrumbs" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, index) => (
            <span key={index} className="lm-row nowrap" style={{ gap: 6 }}>
              {index > 0 && <Icon name="chevronRight" size={13} />}
              {crumb.href ? (
                <Link href={crumb.href}>{crumb.label}</Link>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <header className="lm-page-header">
        <div>
          <div className="lm-row" style={{ gap: 10 }}>
            <h1>{title}</h1>
            {badge}
          </div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="lm-page-actions">{actions}</div>}
      </header>
    </>
  );
}
/** Kept for older call sites; prefer PageHeader. */
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <PageHeader title={title} subtitle={children} />;
}
export function Card({
  title,
  actions,
  children,
  footer,
  flush,
  className = "",
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Remove body padding (lists and tables). */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={"lm-card " + className}>
      {(title || actions) && (
        <div className="lm-card-header">
          {typeof title === "string" ? <h2>{title}</h2> : title}
          {actions && <div className="lm-row">{actions}</div>}
        </div>
      )}
      <div className={"lm-card-body" + (flush ? " flush" : "")}>{children}</div>
      {footer && <div className="lm-card-footer">{footer}</div>}
    </section>
  );
}
export function Stat({
  label,
  value,
  hint,
  href,
  icon,
  attention,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
  icon?: IconName;
  attention?: boolean;
}) {
  const body = (
    <>
      <span>
        {icon && <Icon name={icon} size={15} />}
        {label}
      </span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </>
  );
  return href ? (
    <Link className="lm-stat" href={href} data-attention={attention || undefined}>
      {body}
    </Link>
  ) : (
    <div className="lm-stat" data-attention={attention || undefined}>
      {body}
    </div>
  );
}
export function Avatar({
  name,
  size,
}: {
  name: string;
  size?: "small" | "large";
}) {
  return (
    <span className={"lm-avatar " + (size || "")} aria-hidden="true">
      {initials(name) || "?"}
    </span>
  );
}
export function KeyValue({
  items,
}: {
  items: [string, ReactNode | null | undefined | false][];
}) {
  const rows = items.filter(([, value]) => value !== null && value !== undefined && value !== false && value !== "");
  if (!rows.length) return null;
  return (
    <dl className="lm-kv">
      {rows.map(([key, value]) => (
        <div key={key} style={{ display: "contents" }}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Stars({
  value,
  onChange,
  label = "Rating",
  size = 18,
}: {
  value: number;
  onChange?: (value: number) => void;
  label?: string;
  size?: number;
}) {
  if (!onChange)
    return (
      <span className="lm-stars" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} data-on={n <= Math.round(value)} style={{ display: "grid" }}>
            <Icon name="star" size={size - 3} />
          </span>
        ))}
      </span>
    );
  return (
    <span className="lm-stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          data-on={n <= value}
          onClick={() => onChange(n)}
        >
          <Icon name="star" size={size} />
        </button>
      ))}
    </span>
  );
}
export type TimelineEntry = {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  body?: ReactNode;
  tone?: Tone;
  icon?: IconName;
};
export function Timeline({ items }: { items: TimelineEntry[] }) {
  return (
    <ol className="lm-timeline">
      {items.map((item) => (
        <li className="lm-timeline-item" key={item.id}>
          <span className="lm-timeline-dot" data-tone={item.tone}>
            <Icon name={item.icon || "check"} size={11} />
          </span>
          <div className="lm-stack tight" style={{ gap: 2 }}>
            <p>{item.title}</p>
            {item.body && <div className="lm-small lm-muted">{item.body}</div>}
            {item.meta && <small>{item.meta}</small>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- states */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="lm-stack" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="lm-skeleton row" />
      ))}
    </div>
  );
}
export function PageSkeleton() {
  return (
    <div className="lm-stack loose" role="status" aria-label="Loading">
      <span className="lm-skeleton title" />
      <div className="lm-stats">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="lm-skeleton block" />
        ))}
      </div>
      <span className="lm-skeleton block" style={{ height: 220 }} />
    </div>
  );
}
export function EmptyState({
  icon = "inbox",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="lm-empty">
      <span className="lm-empty-icon">
        <Icon name={icon} size={20} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="lm-empty" role="alert">
      <span className="lm-empty-icon" style={{ color: "var(--danger)" }}>
        <Icon name="alert" size={20} />
      </span>
      <h3>We couldn’t load this</h3>
      <p>{message}</p>
      {onRetry && (
        <Button
          variant="secondary"
          icon="refresh"
          busy={busy}
          onClick={() => {
            setBusy(true);
            void Promise.resolve(onRetry()).finally(() => setBusy(false));
          }}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
/**
 * Standard loading / error / empty handling for a `useData` result.
 * Stale data stays visible while a background refresh fails.
 */
export function DataState<T>({
  result,
  children,
  empty,
  skeleton,
}: {
  result: { data: T | null; error: string; reload: () => Promise<void> };
  children: (data: T) => ReactNode;
  /** Rendered when the data is an empty array. */
  empty?: ReactNode;
  skeleton?: ReactNode;
}) {
  if (result.data === null)
    return result.error ? (
      <ErrorState message={result.error} onRetry={result.reload} />
    ) : (
      <>{skeleton || <Skeleton />}</>
    );
  if (empty && Array.isArray(result.data) && result.data.length === 0)
    return <>{empty}</>;
  return (
    <>
      {result.error && (
        <Alert tone="warning" title="Showing saved data">
          {result.error}
        </Alert>
      )}
      {children(result.data)}
    </>
  );
}
/** Kept for older call sites; prefer DataState. */
export function State({
  error,
  loading,
  empty,
}: {
  error?: string;
  loading?: boolean;
  empty?: string;
}) {
  return error ? (
    <Alert tone="danger">{error}</Alert>
  ) : loading ? (
    <Skeleton rows={3} />
  ) : empty ? (
    <EmptyState title={empty} />
  ) : null;
}
export function More({
  hasMore,
  loadMore,
}: {
  hasMore: boolean;
  loadMore: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  if (!hasMore) return null;
  return (
    <div className="lm-row" style={{ justifyContent: "center", padding: 14 }}>
      <Button
        variant="secondary"
        size="small"
        busy={busy === "more"}
        onClick={() => void run("more", loadMore)}
      >
        Load more
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ tabs */
export type TabItem = { id: string; label: string; count?: number };
export function Tabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div
      className="lm-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        const index = tabs.findIndex((t) => t.id === value);
        const next =
          tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
        onChange(next.id);
        (event.currentTarget.querySelector(`[data-tab="${next.id}"]`) as HTMLElement)?.focus();
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          data-tab={tab.id}
          className="lm-tab"
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count ? <span className="lm-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
/** Tab state mirrored in the URL hash, so reloads and links keep the tab. */
export function useTab(tabs: string[], fallback = tabs[0]) {
  const [tab, setTab] = useState(fallback);
  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1);
      if (tabs.includes(hash)) setTab(hash);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs.join("|")]);
  const change = useCallback((id: string) => {
    setTab(id);
    history.replaceState(null, "", "#" + id);
  }, []);
  return [tab, change] as const;
}
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="lm-steps" aria-label="Progress">
      {steps.map((step, index) => (
        <li
          key={step}
          className="lm-step"
          data-state={index < current ? "done" : index === current ? "current" : "todo"}
          aria-current={index === current ? "step" : undefined}
        >
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

/* --------------------------------------------------------------- overlays */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (open && !node.open) {
      delete node.dataset.closing;
      node.showModal();
    } else if (!open && node.open) {
      // Play the exit animation, then close.
      node.dataset.closing = "true";
      const done = () => {
        delete node.dataset.closing;
        node.close();
      };
      const timer = setTimeout(done, 170);
      return () => {
        clearTimeout(timer);
        if (node.open) done();
      };
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={"lm-dialog" + (wide ? " wide" : "")}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      {open && (
        <>
          <div className="lm-dialog-header">
            <div>
              <h2 id={id}>{title}</h2>
              {description && <p>{description}</p>}
            </div>
            <Button variant="ghost" size="small" icon="x" label="Close" onClick={onClose} />
          </div>
          <div className="lm-dialog-body">{children}</div>
          {footer && <div className="lm-dialog-footer">{footer}</div>}
        </>
      )}
    </dialog>
  );
}
/**
 * Confirmation for destructive or consequential actions. With `reason`, the
 * person must explain (minimum length enforced here and again by the API).
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel = "Confirm",
  danger,
  reason,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<unknown>;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  reason?: { label: string; required?: boolean; minLength?: number; placeholder?: string };
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setText("");
      setError("");
    }
  }, [open]);
  const minimum = reason?.required ? reason.minLength || 5 : 0;
  async function confirm() {
    if (busy) return;
    if (text.trim().length < minimum) {
      setError(`Please enter at least ${minimum} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onConfirm(text.trim());
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? "danger-solid" : "primary"} busy={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children && <div className="lm-muted">{children}</div>}
      {reason && (
        <label className="lm-field">
          <span>
            {reason.label}
            {!reason.required && <span className="lm-optional">(optional)</span>}
          </span>
          <textarea
            value={text}
            rows={3}
            maxLength={2000}
            placeholder={reason.placeholder}
            aria-invalid={Boolean(error) && text.trim().length < minimum}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
    </Dialog>
  );
}
export function Menu({
  trigger,
  children,
  align = "right",
  label,
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: "left" | "right" | "up";
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node))
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="lm-menu" ref={ref}>
      <button
        type="button"
        className="lm-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div
          className={"lm-menu-list " + (align === "right" ? "" : align)}
          role="menu"
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- forms */
const FieldErrors = createContext<Record<string, string>>({});
export function Field({
  label,
  name,
  type = "text",
  value,
  required = true,
  rows,
  maxLength,
  minLength,
  hint,
  placeholder,
  options,
  autoComplete,
  min,
  max,
  full,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number | null;
  required?: boolean;
  rows?: number;
  maxLength?: number;
  minLength?: number;
  hint?: string;
  placeholder?: string;
  /** Renders a select. Strings, or [value, label] pairs. */
  options?: readonly (string | readonly [string, string])[];
  autoComplete?: string;
  min?: string | number;
  max?: string | number;
  /** Span both columns of an `lm-form-grid`. */
  full?: boolean;
}) {
  const errors = useContext(FieldErrors),
    id = useId();
  const shared = {
    name,
    required,
    "aria-invalid": Boolean(errors[name]) || undefined,
    "aria-describedby": errors[name] ? id : undefined,
    defaultValue: value ?? "",
  };
  return (
    <label className={"lm-field" + (full ? " full" : "")}>
      <span>
        {label}
        {!required && <span className="lm-optional">(optional)</span>}
      </span>
      {options ? (
        <select {...shared}>
          {!required || value === undefined || value === "" ? (
            <option value="">{required ? "Select…" : "—"}</option>
          ) : null}
          {options.map((option) => {
            const [optionValue, optionLabel] =
              typeof option === "string" ? [option, option] : option;
            return (
              <option key={optionValue} value={optionValue}>
                {optionLabel}
              </option>
            );
          })}
        </select>
      ) : rows ? (
        <textarea
          {...shared}
          rows={rows}
          minLength={minLength}
          maxLength={maxLength || 8000}
          placeholder={placeholder}
        />
      ) : (
        <input
          {...shared}
          type={type}
          maxLength={maxLength || 255}
          minLength={minLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          min={min ?? (type === "number" ? 0 : undefined)}
          max={max}
          step={type === "number" ? "any" : undefined}
          inputMode={type === "number" ? "decimal" : undefined}
        />
      )}
      {hint && !errors[name] && <span className="lm-hint">{hint}</span>}
      {errors[name] && (
        <span id={id} className="lm-error" role="alert">
          {errors[name]}
        </span>
      )}
    </label>
  );
}
/** Friendlier wording than the browser's built-in validation messages. */
function validity(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) {
  const state = element.validity;
  if (state.valueMissing) return "This field is required.";
  if (state.typeMismatch && element.type === "email")
    return "Please enter a valid email address.";
  if (state.tooShort)
    return `Please enter at least ${(element as HTMLInputElement).minLength} characters.`;
  if (state.rangeUnderflow) return `Enter a value of ${(element as HTMLInputElement).min} or more.`;
  if (state.rangeOverflow) return `Enter a value of ${(element as HTMLInputElement).max} or less.`;
  if (state.patternMismatch) return element.title || "Please match the requested format.";
  return element.validationMessage || "Please check this value.";
}
/**
 * Form with client validation, field-level API errors, a form-level error
 * banner and double-submit protection. `onSubmit` should throw on failure.
 */
export function Form({
  children,
  onSubmit,
  submit = "Save",
  className = "",
  onCancel,
  cancelLabel = "Cancel",
  secondary,
  block,
  id,
  hideSubmit,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  submit?: string;
  className?: string;
  onCancel?: () => void;
  cancelLabel?: string;
  /** Extra action rendered beside the submit button. */
  secondary?: ReactNode;
  /** Full-width submit button (auth screens). */
  block?: boolean;
  id?: string;
  /** When the submit button lives elsewhere (e.g. a dialog footer using `form={id}`). */
  hideSubmit?: boolean;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [fields, setFields] = useState<Record<string, string>>({});
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const invalid: Record<string, string> = {};
    let first: HTMLElement | undefined;
    for (const element of Array.from(form.elements)) {
      if (
        (element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement) &&
        !element.validity.valid
      ) {
        if (element.name) invalid[element.name] = validity(element);
        first ||= element;
      }
    }
    setFields(invalid);
    if (first) {
      first.focus();
      setError("Please check the highlighted fields.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(new FormData(form));
    } catch (e) {
      if (e instanceof ApiError) setFields(e.fields);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FieldErrors.Provider value={fields}>
      <form
        id={id}
        noValidate
        className={"lm-form " + className}
        onSubmit={send}
        aria-busy={busy}
      >
        {children}
        {error && <Alert tone="danger">{error}</Alert>}
        {!hideSubmit && (
          <div className="lm-form-actions">
            {secondary}
            {onCancel && (
              <Button variant="secondary" onClick={onCancel} disabled={busy}>
                {cancelLabel}
              </Button>
            )}
            <Button type="submit" busy={busy} block={block}>
              {submit}
            </Button>
          </div>
        )}
      </form>
    </FieldErrors.Provider>
  );
}
export const text = (form: FormData, name: string) =>
  String(form.get(name) || "").trim();
/** Empty input -> null, for optional API fields. */
export const optional = (form: FormData, name: string) => text(form, name) || null;

/** 0–4 score with a short label; mirrors (not replaces) the server policy. */
export function passwordStrength(value: string) {
  if (!value) return { score: 0, label: "" };
  let score = 0;
  if (value.length >= 6) score++;
  if (value.length >= 10) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  else if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 0.5;
  if (new Set(value).size < 4) score = Math.min(score, 1);
  const rounded = Math.max(1, Math.min(4, Math.floor(score)));
  return { score: rounded, label: ["", "Weak", "Fair", "Good", "Strong"][rounded] };
}
export function PasswordField({
  label,
  name,
  autoComplete,
  strength,
  minLength,
  hint,
}: {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  /** Show the strength meter (new passwords). */
  strength?: boolean;
  minLength?: number;
  hint?: string;
}) {
  const errors = useContext(FieldErrors);
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  const id = useId();
  const meter = passwordStrength(value);
  return (
    <label className="lm-field">
      <span>{label}</span>
      <span className="lm-input-wrap">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          maxLength={128}
          value={value}
          aria-invalid={Boolean(errors[name]) || undefined}
          aria-describedby={id}
          onChange={(event) => setValue(event.target.value)}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={17} />
        </button>
      </span>
      {strength && (
        <>
          <span className="lm-strength" data-score={meter.score} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="lm-hint" aria-live="polite">
            {meter.label ? `Password strength: ${meter.label}` : hint}
          </span>
        </>
      )}
      <span id={id}>
        {errors[name] ? (
          <span className="lm-error" role="alert">
            {errors[name]}
          </span>
        ) : !strength && hint ? (
          <span className="lm-hint">{hint}</span>
        ) : null}
      </span>
    </label>
  );
}
/** Six single-digit boxes with paste and arrow-key support. */
export function OtpInput({
  value,
  onChange,
  invalid,
  disabled,
  length = 6,
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  length?: number;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] || "");
  const focus = (index: number) => refs.current[Math.max(0, Math.min(length - 1, index))]?.focus();
  return (
    <div className="lm-otp" data-invalid={invalid || undefined} role="group" aria-label="Verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          value={digit}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1} of ${length}`}
          maxLength={length}
          autoFocus={index === 0}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, "");
            if (!typed) {
              onChange(value.slice(0, index) + value.slice(index + 1));
              return;
            }
            // Typing one digit or pasting the whole code both work.
            const next = (value.slice(0, index) + typed + value.slice(index + typed.length)).slice(0, length);
            onChange(next);
            focus(index + typed.length);
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !digit) {
              onChange(value.slice(0, Math.max(0, index - 1)) + value.slice(index));
              focus(index - 1);
            } else if (event.key === "ArrowLeft") focus(index - 1);
            else if (event.key === "ArrowRight") focus(index + 1);
          }}
        />
      ))}
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="lm-search">
      <Icon name="search" size={16} />
      <input
        className="lm-input"
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={120}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
/** Debounce fast-changing input (search boxes) before it reaches the API. */
export function useDebounced<T>(value: T, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
/**
 * File picker with drag-and-drop and client-side type/size checks. `onUpload`
 * receives one validated file and should throw if the server rejects it.
 */
export function FileDrop({
  onUpload,
  hint = "PDF, Word, PNG or JPEG · up to 5 MB",
  disabled,
}: {
  onUpload: (file: File) => Promise<void>;
  hint?: string;
  disabled?: boolean;
}) {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function accept(file?: File | null) {
    if (!file || busy || disabled) return;
    const problem = fileProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onUpload(file);
    } catch (e) {
      setError(errorMessage(e, "Your document could not be uploaded. Please retry."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lm-stack tight">
      <label
        className="lm-dropzone"
        data-active={active}
        onDragOver={(event) => {
          event.preventDefault();
          setActive(true);
        }}
        onDragLeave={() => setActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setActive(false);
          void accept(event.dataTransfer.files[0]);
        }}
      >
        {busy ? <span className="lm-spinner" /> : <Icon name="upload" size={20} />}
        <span className="lm-strong">
          {busy ? "Uploading…" : "Choose a file or drop it here"}
        </span>
        <span className="lm-tiny">{hint}</span>
        <input
          type="file"
          accept={FILE_ACCEPT}
          disabled={busy || disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void accept(file);
          }}
        />
      </label>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
/** Kept for the dashboard shortcuts in older call sites. */
export function CardLink({
  href,
  title,
  description,
  status,
}: {
  href: string;
  title: string;
  description?: string;
  status?: string;
}) {
  return (
    <Link className="lm-list-item" href={href}>
      <span className="lm-list-main">
        <span className="lm-list-title">{title}</span>
        {description && <span className="lm-list-meta">{description}</span>}
      </span>
      {status && <StatusBadge status={status} />}
      <Icon name="chevronRight" size={16} />
    </Link>
  );
}
