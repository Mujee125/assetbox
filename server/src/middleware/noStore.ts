import type { RequestHandler } from "express";

// API answers can contain private data, so browsers and proxies must not keep them.
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};
