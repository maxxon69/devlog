"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { listTasksQuerySchema, type ListTasksQuery } from "../schemas";

const DEFAULTS = listTasksQuerySchema.parse({});

/** List filters stored in the URL query string; defaults are left out of the URL. */
export function useTaskFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo<ListTasksQuery>(() => {
    const raw = Object.fromEntries(searchParams);
    const parsed = listTasksQuerySchema.safeParse(raw);
    return parsed.success ? parsed.data : DEFAULTS; // ignore hand-edited garbage in the URL
  }, [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<ListTasksQuery>) => {
      const next = { ...filters, ...patch };
      const params = new URLSearchParams();
      if (next.status) params.set("status", next.status);
      if (next.sort !== DEFAULTS.sort) params.set("sort", next.sort);
      if (next.order !== DEFAULTS.order) params.set("order", next.order);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [filters, pathname, router],
  );

  return { filters, setFilters };
}
