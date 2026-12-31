import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { AppError } from "../utils/appError";

export const MAX_CATEGORIES = 200;

const DUPLICATE_MESSAGE = "A category with this name already exists.";
const IN_USE_MESSAGE = "This category is used by assets (including deleted ones), so it cannot be deleted.";

const publicSelect = { id: true, name: true } as const satisfies Prisma.CategorySelect;
// assetCount counts soft-deleted assets too, because they also block a delete.
const adminSelect = {
  id: true,
  name: true,
  _count: { select: { assets: true } },
} as const satisfies Prisma.CategorySelect;

// Sorting happens here, not in the database, so the order is the same on every
// Postgres (the database collation can differ). Letters are compared ignoring
// case and accents; ties fall back to the plain name, then the id.
const collator = new Intl.Collator("en", { sensitivity: "base" });
type Named = { id: number; name: string };
function byName(a: Named, b: Named): number {
  return collator.compare(a.name, b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || a.id - b.id;
}

function toAdmin(row: { id: number; name: string; _count: { assets: number } }) {
  return { id: row.id, name: row.name, assetCount: row._count.assets };
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

export function createCategoryService() {
  // The first 200 by id (a stable choice), then sorted by name for the answer.
  async function list(includeCount: boolean) {
    if (includeCount) {
      const rows = await prisma.category.findMany({ select: adminSelect, orderBy: { id: "asc" }, take: MAX_CATEGORIES });
      return rows.sort(byName).map(toAdmin);
    }
    const rows = await prisma.category.findMany({ select: publicSelect, orderBy: { id: "asc" }, take: MAX_CATEGORIES });
    return rows.sort(byName);
  }

  // The database decides about duplicates (unique index on lower(name)), so two
  // requests at the same time cannot both succeed.
  async function create(name: string) {
    try {
      return toAdmin(await prisma.category.create({ data: { name }, select: adminSelect }));
    } catch (error) {
      if (hasCode(error, "P2002")) throw new AppError("CONFLICT", DUPLICATE_MESSAGE);
      throw error;
    }
  }

  async function rename(id: number, name: string) {
    try {
      return toAdmin(await prisma.category.update({ where: { id }, data: { name }, select: adminSelect }));
    } catch (error) {
      if (hasCode(error, "P2002")) throw new AppError("CONFLICT", DUPLICATE_MESSAGE);
      if (hasCode(error, "P2025")) throw new AppError("NOT_FOUND", "Category not found.");
      throw error;
    }
  }

  // The foreign keys refuse the delete if any asset (deleted or not) uses the category.
  async function remove(id: number) {
    try {
      await prisma.category.delete({ where: { id }, select: { id: true } });
      return { id };
    } catch (error) {
      if (hasCode(error, "P2003")) throw new AppError("CONFLICT", IN_USE_MESSAGE);
      if (hasCode(error, "P2025")) throw new AppError("NOT_FOUND", "Category not found.");
      throw error;
    }
  }

  return { list, create, rename, remove };
}

export type CategoryService = ReturnType<typeof createCategoryService>;
