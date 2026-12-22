import { useEffect, useRef, useState, type SetStateAction } from "react";
import type { ErrorResponse, SuccessResponse } from "@/src/services/api/core/response";

type Result<T> = SuccessResponse<T> | (ErrorResponse & { statusCode?: number });

export type ChartRecordApi<T> = {
  load: (signal: AbortSignal) => Promise<Result<{ items: T[]; revision: number }>>;
  save: (items: T[], revision: number) => Promise<Result<{ revision: number }>>;
};

export function chartRecordItems<K extends string, T>(
  result: Result<Record<K, T[]> & { revision: number }>, key: K,
): Result<{ items: T[]; revision: number }> {
  return result.success
    ? { ...result, data: { items: result.data[key], revision: result.data.revision } }
    : result;
}

const writes = new Map<string, Promise<void>>();
const SAVE_DELAY = 300;
const EMPTY_ITEMS: never[] = [];

export function useChartRecord<T>(scope: string | undefined, api: ChartRecordApi<T>, initial: T[]) {
  const [record, setRecord] = useState<{ scope?: string; items: T[] }>({ items: initial });
  const [error, setError] = useState("");
  const session = useRef<{ queue: (items: T[]) => void; retry: () => void } | null>(null);
  const fallback = useRef(initial);
  const ready = !scope || record.scope === scope;
  const items = ready ? record.items : EMPTY_ITEMS;

  useEffect(() => {
    fallback.current = initial;
  }, [initial]);

  useEffect(() => {
    if (!scope) return;

    const key = scope;
    const controller = new AbortController();
    const isActive = () => !controller.signal.aborted;
    let revision: number | undefined;
    let queued: T[] | undefined;
    let latest: T[] | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<void> | undefined;
    let canImportLocal = true;
    let loading = false;

    async function load() {
      if (loading) return;
      loading = true;
      try {
        await writes.get(key);
        if (!isActive()) return;

        const result = await api.load(controller.signal);
        if (!isActive()) return;
        if (!result.success) {
          setError(result.message);
          return;
        }

        revision = result.data.revision;
        latest = result.data.items;
        const local = fallback.current;
        setRecord({ scope: key, items: canImportLocal && revision === 0 && local.length ? local : latest });
        canImportLocal = false;
        setError("");
      } finally {
        loading = false;
      }
    }

    function flush() {
      clearTimeout(timer);
      if (revision === undefined || !queued || running) return;

      const task = (async () => {
        while (queued && revision !== undefined) {
          const pending = queued;
          queued = undefined;
          const result = await api.save(pending, revision);
          if (result.success) {
            revision = result.data.revision;
            if (isActive()) setError("");
            continue;
          }

          if (result.statusCode === 409) {
            queued = undefined;
            revision = undefined;
            if (isActive()) {
              setRecord({ items: [] });
              setError("Chart data changed in another session. Reload to continue.");
            }
          } else {
            queued ??= pending;
            if (isActive()) setError(result.message);
          }
          break;
        }
      })().finally(() => {
        running = undefined;
        if (writes.get(key) === task) writes.delete(key);
      });

      running = task;
      writes.set(key, task);
    }

    session.current = {
      queue(next) {
        if (next === latest) return;
        latest = next;
        queued = next;
        clearTimeout(timer);
        timer = setTimeout(flush, SAVE_DELAY);
      },
      retry() {
        if (revision === undefined) void load();
        else flush();
      },
    };
    void load();

    return () => {
      controller.abort();
      session.current = null;
      flush();
    };
  }, [api, scope]);

  useEffect(() => {
    if (scope && record.scope === scope) session.current?.queue(record.items);
  }, [record, scope]);

  function setItems(update: SetStateAction<T[]>) {
    setRecord((current) => {
      if (scope && current.scope !== scope) return current;
      const next = typeof update === "function" ? update(current.items) : update;
      return next === current.items ? current : { scope, items: next };
    });
  }

  return { items, setItems, ready, error, retry: () => session.current?.retry() };
}
