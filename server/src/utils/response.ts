import type { Response } from "express";

export type Meta = Record<string, unknown>;

/** Success envelope from CLAUDE.md: { success: true, data, meta? }. `data` is always present. */
export function sendSuccess(res: Response, data: unknown, options: { status?: number; meta?: Meta } = {}): void {
  const body: { success: true; data: unknown; meta?: Meta } = { success: true, data: data ?? null };
  if (options.meta) body.meta = options.meta;
  res.status(options.status ?? 200).json(body);
}

/** The meta object for every paginated list. */
export function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total };
}
