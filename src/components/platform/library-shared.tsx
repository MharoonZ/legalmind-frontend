"use client";
/** Pieces shared by the legal-library screens. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/platform";
import { STATUS_LABEL, STATUS_TONE, stageStates, type DocStatus, type LibraryDocument } from "@/lib/library";
import { Badge } from "./ui";

/**
 * Load a path and keep it fresh. With `every` (ms) it polls while the tab is
 * visible, which is how progress appears without a manual refresh; `active`
 * limits polling to the moments something is still moving.
 */
export function useLive<T>(path: string | null, every = 0, active?: (data: T | null) => boolean) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string }>({
    path,
    data: null,
    error: "",
  });
  const latest = useRef({ path, data: state.data, active });
  useEffect(() => {
    latest.current = { path, data: state.path === path ? state.data : null, active };
  });
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api<T>(path);
      if (latest.current.path === path) setState({ path, data, error: "" });
    } catch (error) {
      if (latest.current.path === path)
        setState((old) => ({ path, data: old.path === path ? old.data : null, error: errorMessage(error) }));
    }
  }, [path]);
  useEffect(() => {
    void reload();
    if (!every) return;
    const timer = window.setInterval(() => {
      const { data, active: wanted } = latest.current;
      if (document.visibilityState === "visible" && (!wanted || wanted(data))) void reload();
    }, every);
    return () => window.clearInterval(timer);
  }, [reload, every]);
  const current = state.path === path;
  return {
    data: current ? state.data : null,
    error: current ? state.error : "",
    loading: Boolean(path) && (!current || (state.data === null && !state.error)),
    reload,
  };
}

export function DocStatusBadge({ status }: { status: DocStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** Six small bars: one per stage, coloured by how far the document has come. */
export function StageDots({ doc }: { doc: Pick<LibraryDocument, "stage" | "status"> }) {
  const states = stageStates(doc);
  const current = states.find((s) => s.state !== "done" && s.state !== "todo") || states[states.length - 1];
  return (
    <span className="lib-dots" role="img" aria-label={`Stage: ${current.label}`} title={current.label}>
      {states.map((s) => (
        <i key={s.id} data-state={s.state} />
      ))}
    </span>
  );
}

export const isMoving = (status: DocStatus) => status === "queued" || status === "processing";
