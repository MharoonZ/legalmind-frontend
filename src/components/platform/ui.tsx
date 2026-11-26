"use client";
import {
  useCallback,
  useEffect,
  useSyncExternalStore,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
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
  return (
    <label className="lm-field">
      {label}
      {rows ? (
        <textarea
          name={name}
          defaultValue={value}
          required={required}
          rows={rows}
          maxLength={maxLength || 8000}
        />
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={value}
          required={required}
          maxLength={maxLength || 255}
          minLength={minLength}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
        />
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
    [busy, setBusy] = useState(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(new FormData(e.currentTarget));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={"lm-form " + className} onSubmit={send}>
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
