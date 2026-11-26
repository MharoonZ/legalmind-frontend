"use client";
import {
  createContext,
  useContext,
  useId,
  useCallback,
  useEffect,
  useSyncExternalStore,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ApiError } from "@/lib/platform";
const FieldErrors = createContext<Record<string, string>>({});
import { useSession } from "./session";
import * as cache from "@/lib/platform-cache";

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
    reload,
    loadMore,
    hasMore: loaded.hasMore,
  };
}
export function More({
  hasMore,
  loadMore,
}: {
  hasMore: boolean;
  loadMore: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!hasMore) return null;
  return (
    <div>
      {error && (
        <p className="lm-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="lm-link"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void loadMore()
            .catch((e) => setError(e.message))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? "Loading…" : "Load more"}
      </button>
    </div>
  );
}
export function Heading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="lm-page-heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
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
    <p role="alert" className="lm-error">
      {error}
    </p>
  ) : loading ? (
    <p role="status" className="lm-loading">
      Loading…
    </p>
  ) : empty ? (
    <p className="lm-empty">{empty}</p>
  ) : null;
}
export function Field({
  label,
  name,
  type = "text",
  value,
  required = true,
  rows,
  maxLength,
  minLength,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  rows?: number;
  maxLength?: number;
  minLength?: number;
}) {
  const errors = useContext(FieldErrors),
    id = useId();
  return (
    <label className="lm-field">
      {label}
      {rows ? (
        <textarea
          name={name}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? id : undefined}
          defaultValue={value}
          required={required}
          rows={rows}
          minLength={minLength}
          maxLength={maxLength || 8000}
        />
      ) : (
        <input
          name={name}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? id : undefined}
          type={type}
          defaultValue={value}
          required={required}
          maxLength={maxLength || 255}
          minLength={minLength}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
        />
      )}
      {errors[name] && (
        <small id={id} className="lm-error">
          {errors[name]}
        </small>
      )}
    </label>
  );
}
export function Form({
  children,
  onSubmit,
  submit = "Save",
  className = "",
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  submit?: string;
  className?: string;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [fields, setFields] = useState<Record<string, string>>({});
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const invalid: Record<string, string> = {};
    let first:
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | undefined;
    for (const element of Array.from(form.elements)) {
      if (
        (element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement) &&
        !element.validity.valid
      ) {
        invalid[element.name] = element.validationMessage;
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
      await onSubmit(new FormData(e.currentTarget));
    } catch (e) {
      if (e instanceof ApiError) setFields(e.fields);
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <FieldErrors.Provider value={fields}>
      <form noValidate className={"lm-form " + className} onSubmit={send}>
        {children}
        {error && (
          <p role="alert" className="lm-error">
            {error}
          </p>
        )}
        <button className="lm-button" disabled={busy}>
          {busy ? "Working…" : submit}
        </button>
      </form>
    </FieldErrors.Provider>
  );
}
export const text = (form: FormData, name: string) =>
  String(form.get(name) || "").trim();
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
    <Link className="lm-card lm-card-link" href={href}>
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {status && (
        <span className="lm-badge">{status.replaceAll("_", " ")}</span>
      )}
      <span aria-hidden="true">↗</span>
    </Link>
  );
}
