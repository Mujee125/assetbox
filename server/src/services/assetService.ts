import { randomUUID } from "node:crypto";
import { Prisma, type AssetStatus, type Role } from "@prisma/client";
import { prisma } from "../db/prisma";
import type { CreateAssetInput, UpdateAssetInput } from "../schemas/asset";
import { AppError } from "../utils/appError";
import { formatDateOnly, isFutureDateOnly } from "../utils/dates";
import type { ListAssetsQuery } from "../schemas/assetList";
import { toSkipTake } from "../schemas/common";
import { escapeLike } from "../utils/escapeLike";

const SERIAL_MESSAGE = "An asset with this serial number already exists.";
const CATEGORY_GONE_MESSAGE = "The category was deleted while the asset was being saved. Please choose a category again.";
const CHECKED_OUT_MESSAGE = "This asset is checked out, so it cannot be deleted.";
// The foreign key name seen in a real Prisma error (P2003 meta.constraint).
const CATEGORY_FK = "Asset_categoryId_fkey";

const categorySelect = { select: { id: true, name: true } } as const;

const adminSelect = {
  id: true,
  assetTag: true,
  name: true,
  serialNumber: true,
  purchaseDate: true,
  purchasePrice: true,
  status: true,
  condition: true,
  category: categorySelect,
} as const satisfies Prisma.AssetSelect;

const employeeSelect = {
  id: true,
  assetTag: true,
  name: true,
  status: true,
  condition: true,
  category: categorySelect,
} as const satisfies Prisma.AssetSelect;

type AdminRow = Prisma.AssetGetPayload<{ select: typeof adminSelect }>;
type EmployeeRow = Prisma.AssetGetPayload<{ select: typeof employeeSelect }>;

export function formatAssetTag(id: number): string {
  return `AB-${String(id).padStart(4, "0")}`;
}

function toAdmin(row: AdminRow) {
  return {
    id: row.id,
    assetTag: row.assetTag,
    name: row.name,
    serialNumber: row.serialNumber,
    category: row.category,
    purchaseDate: row.purchaseDate === null ? null : formatDateOnly(row.purchaseDate),
    purchasePrice: row.purchasePrice === null ? null : row.purchasePrice.toFixed(2),
    status: row.status,
    condition: row.condition,
  };
}

function toEmployee(row: EmployeeRow) {
  return {
    id: row.id,
    name: row.name,
    assetTag: row.assetTag,
    category: row.category,
    status: row.status,
    condition: row.condition,
  };
}

// Same shape as the validator, so the client shows the message under the right input.
function fieldError(path: string, message: string): AppError {
  return new AppError("VALIDATION_ERROR", "Invalid request.", [{ path, message }]);
}

function targetMentions(target: unknown, word: string): boolean {
  const list = Array.isArray(target) ? target : [target];
  return list.some((item) => typeof item === "string" && item.includes(word));
}

// Only two database errors are translated. Everything else goes to the generic error handler.
function failWrite(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" && targetMentions(error.meta?.target, "serialNumber")) {
      throw new AppError("CONFLICT", SERIAL_MESSAGE);
    }
    if (error.code === "P2003" && error.meta?.constraint === CATEGORY_FK) {
      throw new AppError("CONFLICT", CATEGORY_GONE_MESSAGE);
    }
  }
  throw error;
}

async function assertCategoryExists(categoryId: number): Promise<void> {
  const found = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!found) throw fieldError("categoryId", "This category does not exist.");
}

function assertNotFuture(date: Date | null | undefined, now: Date): void {
  if (date && isFutureDateOnly(date, now)) throw fieldError("purchaseDate", "Cannot be in the future.");
}

// The list shows less than the detail page: no purchase date and no price.
// An employee list item uses employeeSelect, so it never reads the serial number.
const adminListSelect = {
  id: true,
  assetTag: true,
  name: true,
  serialNumber: true,
  status: true,
  condition: true,
  category: categorySelect,
} as const satisfies Prisma.AssetSelect;

type AdminListRow = Prisma.AssetGetPayload<{ select: typeof adminListSelect }>;

function toAdminListItem(row: AdminListRow) {
  return {
    id: row.id,
    assetTag: row.assetTag,
    name: row.name,
    serialNumber: row.serialNumber,
    category: row.category,
    status: row.status,
    condition: row.condition,
  };
}

// Stable order: two assets with the same name always keep the same order (id breaks the tie).
const LIST_ORDER: Prisma.AssetOrderByWithRelationInput[] = [{ name: "asc" }, { id: "asc" }];

export function createAssetService() {
  return {
    async create(input: CreateAssetInput, adminId: number, now: Date = new Date()) {
      assertNotFuture(input.purchaseDate, now);
      await assertCategoryExists(input.categoryId);

      const condition = input.condition ?? "GOOD";
      const status: AssetStatus = condition === "GOOD" || condition === "FAIR" ? "AVAILABLE" : "UNDER_REPAIR";

      try {
        const row = await prisma.$transaction(async (tx) => {
          // The real tag needs the id, so the row starts with a temporary tag.
          const created = await tx.asset.create({
            data: {
              assetTag: `TMP-${randomUUID()}`,
              name: input.name,
              categoryId: input.categoryId,
              serialNumber: input.serialNumber ?? null,
              purchaseDate: input.purchaseDate ?? null,
              purchasePrice: input.purchasePrice ?? null,
              status,
              condition,
            },
            select: { id: true },
          });
          const asset = await tx.asset.update({
            where: { id: created.id },
            data: { assetTag: formatAssetTag(created.id) },
            select: adminSelect,
          });
          await tx.conditionLog.create({
            data: {
              assetId: created.id,
              checkoutId: null,
              condition,
              notes: input.notes ?? null,
              recordedById: adminId,
            },
          });
          return asset;
        });
        return toAdmin(row);
      } catch (error) {
        return failWrite(error);
      }
    },

    // Admin sees every non-deleted asset. An employee never sees deleted or RETIRED assets (the rule is inside the query).
    async getById(id: number, role: Role) {
      if (role === "ADMIN") {
        const row = await prisma.asset.findFirst({ where: { id, isDeleted: false }, select: adminSelect });
        if (!row) throw new AppError("NOT_FOUND", "Asset not found.");
        return toAdmin(row);
      }
      const row = await prisma.asset.findFirst({
        where: { id, isDeleted: false, status: { not: "RETIRED" } },
        select: employeeSelect,
      });
      if (!row) throw new AppError("NOT_FOUND", "Asset not found.");
      return toEmployee(row);
    },

    // Admin: non-deleted assets of any status. Employee: non-deleted and not RETIRED.
    // The role scope is its own entry of the AND list and the user's filters are separate entries,
    // so a filter can never widen the scope (an employee filtering RETIRED gets an empty list).
    async list(query: ListAssetsQuery, role: Role) {
      const isAdmin = role === "ADMIN";
      const and: Prisma.AssetWhereInput[] = [
        isAdmin ? { isDeleted: false } : { isDeleted: false, status: { not: "RETIRED" } },
      ];
      if (query.status !== undefined) and.push({ status: query.status });
      if (query.condition !== undefined) and.push({ condition: query.condition });
      if (query.categoryId !== undefined) and.push({ categoryId: query.categoryId });
      // q is already trimmed by the schema. Blank means no search.
      const term = query.q ?? "";
      if (term !== "") {
        const match = { contains: escapeLike(term), mode: "insensitive" } as const;
        const or: Prisma.AssetWhereInput[] = [{ name: match }, { assetTag: match }];
        // Only the admin searches serial numbers.
        if (isAdmin) or.push({ serialNumber: match });
        and.push({ OR: or });
      }
      const where: Prisma.AssetWhereInput = { AND: and };
      const { skip, take } = toSkipTake(query);
      if (isAdmin) {
        const [rows, total] = await Promise.all([
          prisma.asset.findMany({ where, select: adminListSelect, orderBy: LIST_ORDER, skip, take }),
          prisma.asset.count({ where }),
        ]);
        return { items: rows.map(toAdminListItem), total };
      }
      const [rows, total] = await Promise.all([
        prisma.asset.findMany({ where, select: employeeSelect, orderBy: LIST_ORDER, skip, take }),
        prisma.asset.count({ where }),
      ]);
      return { items: rows.map(toEmployee), total };
    },

    async update(id: number, input: UpdateAssetInput, now: Date = new Date()) {
      assertNotFuture(input.purchaseDate, now);
      if (input.categoryId !== undefined) await assertCategoryExists(input.categoryId);

      // Only the fields that were sent are written. null clears an optional field.
      const data: Prisma.AssetUncheckedUpdateManyInput = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.categoryId !== undefined) data.categoryId = input.categoryId;
      if (input.serialNumber !== undefined) data.serialNumber = input.serialNumber;
      if (input.purchaseDate !== undefined) data.purchaseDate = input.purchaseDate;
      if (input.purchasePrice !== undefined) data.purchasePrice = input.purchasePrice;

      try {
        const row = await prisma.$transaction(async (tx) => {
          const { count } = await tx.asset.updateMany({ where: { id, isDeleted: false }, data });
          if (count === 0) throw new AppError("NOT_FOUND", "Asset not found.");
          return tx.asset.findUniqueOrThrow({ where: { id }, select: adminSelect });
        });
        return toAdmin(row);
      } catch (error) {
        return failWrite(error);
      }
    },

    // Check and write are one SQL statement, so a checkout cannot slip in between.
    async remove(id: number) {
      const { count } = await prisma.asset.updateMany({
        where: { id, isDeleted: false, status: { not: "CHECKED_OUT" } },
        data: { isDeleted: true },
      });
      if (count === 1) return { id };

      // Nothing was changed. Read again only to give the right answer.
      const asset = await prisma.asset.findUnique({ where: { id }, select: { isDeleted: true, status: true } });
      if (!asset || asset.isDeleted) throw new AppError("NOT_FOUND", "Asset not found.");
      if (asset.status === "CHECKED_OUT") throw new AppError("CONFLICT", CHECKED_OUT_MESSAGE);
      throw new AppError("CONFLICT", "The asset changed at the same time. Please try again.");
    },
  };
}

export type AssetService = ReturnType<typeof createAssetService>;
