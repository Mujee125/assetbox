import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma";
import { resetDb } from "./helpers/db";

// These tests prove the rules that live in the database itself (the raw SQL
// indexes, the CHECK and the foreign keys), even if a service forgets to check.

let counter = 0;
function next(): number {
  counter += 1;
  return counter;
}

async function makeUser() {
  const n = next();
  return prisma.user.create({
    data: { name: `User ${n}`, email: `user${n}@test.local`, passwordHash: "not-a-real-hash" },
  });
}

async function makeCategory(name?: string) {
  return prisma.category.create({ data: { name: name ?? `Category ${next()}` } });
}

async function makeAsset(
  categoryId: number,
  extra: { serialNumber?: string | null; isDeleted?: boolean; purchasePrice?: string | null } = {},
) {
  const n = next();
  return prisma.asset.create({
    data: { assetTag: `AB-T${n}`, name: `Asset ${n}`, categoryId, ...extra },
  });
}

async function makeCheckout(assetId: number, userId: number, returnedDate: Date | null = null) {
  return prisma.checkout.create({
    data: {
      assetId,
      userId,
      processedById: userId,
      dueDate: new Date("2027-01-10T18:59:59.000Z"),
      returnedDate,
    },
  });
}

describe("database rules", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await resetDb();
  });

  describe("serial numbers", () => {
    it("refuses a duplicate that differs only by case (P2002)", async () => {
      const category = await makeCategory();
      await makeAsset(category.id, { serialNumber: "SN-Abc-1" });

      await expect(makeAsset(category.id, { serialNumber: "sn-ABC-1" })).rejects.toMatchObject({ code: "P2002" });
      expect(await prisma.asset.count()).toBe(1);
    });

    it("allows the same serial again after the first asset is soft-deleted", async () => {
      const category = await makeCategory();
      const first = await makeAsset(category.id, { serialNumber: "SN-1" });
      await prisma.asset.update({ where: { id: first.id }, data: { isDeleted: true } });

      const second = await makeAsset(category.id, { serialNumber: "sn-1" });
      expect(second.isDeleted).toBe(false);
      expect(await prisma.asset.count()).toBe(2);
    });

    it("allows many assets without a serial number", async () => {
      const category = await makeCategory();
      await makeAsset(category.id, { serialNumber: null });
      await makeAsset(category.id);
      await makeAsset(category.id, { serialNumber: null });

      expect(await prisma.asset.count()).toBe(3);
    });
  });

  describe("categories", () => {
    it("refuses a duplicate name that differs only by case, allows other names", async () => {
      await makeCategory("Laptops");
      await makeCategory("Monitors");

      await expect(makeCategory("LAPTOPS")).rejects.toMatchObject({ code: "P2002" });
      expect(await prisma.category.count()).toBe(2);
    });
  });

  describe("purchase price", () => {
    it("refuses a negative price (CHECK) and saves nothing", async () => {
      const category = await makeCategory();

      await expect(makeAsset(category.id, { purchasePrice: "-1" })).rejects.toThrow();
      expect(await prisma.asset.count()).toBe(0);
    });

    it("accepts 0, no price, and 99999999.99, and returns two decimals", async () => {
      const category = await makeCategory();
      const zero = await makeAsset(category.id, { purchasePrice: "0" });
      const none = await makeAsset(category.id, { purchasePrice: null });
      const max = await makeAsset(category.id, { purchasePrice: "99999999.99" });

      expect(zero.purchasePrice?.toFixed(2)).toBe("0.00");
      expect(none.purchasePrice).toBeNull();
      expect(max.purchasePrice?.toFixed(2)).toBe("99999999.99");
    });

    it("refuses 100000000 (too big for the column)", async () => {
      const category = await makeCategory();

      await expect(makeAsset(category.id, { purchasePrice: "100000000" })).rejects.toThrow();
      expect(await prisma.asset.count()).toBe(0);
    });
  });

  describe("checkouts", () => {
    it("refuses a second open checkout for the same asset (P2002)", async () => {
      const user = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);
      await makeCheckout(asset.id, user.id);

      await expect(makeCheckout(asset.id, user.id)).rejects.toMatchObject({ code: "P2002" });
      expect(await prisma.checkout.count()).toBe(1);
    });

    it("allows a new open checkout after the first one was returned", async () => {
      const user = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);
      await makeCheckout(asset.id, user.id, new Date("2026-12-30T10:00:00.000Z"));

      await makeCheckout(asset.id, user.id);
      expect(await prisma.checkout.count()).toBe(2);
    });

    it("lets exactly one of two simultaneous checkouts succeed", async () => {
      const first = await makeUser();
      const second = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);

      const results = await Promise.allSettled([makeCheckout(asset.id, first.id), makeCheckout(asset.id, second.id)]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "P2002" } });
      expect(await prisma.checkout.count()).toBe(1);
    });
  });

  describe("foreign keys (no delete while referenced)", () => {
    it("does not delete a category that still has assets (P2003)", async () => {
      const category = await makeCategory();
      await makeAsset(category.id);

      await expect(prisma.category.delete({ where: { id: category.id } })).rejects.toMatchObject({ code: "P2003" });
      expect(await prisma.category.count()).toBe(1);
    });

    it("does not delete a user that has checkouts (P2003)", async () => {
      const user = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);
      await makeCheckout(asset.id, user.id);

      await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toMatchObject({ code: "P2003" });
      expect(await prisma.user.count()).toBe(1);
    });
  });

  describe("defaults", () => {
    it("gives safe defaults to a new user and a new asset", async () => {
      const user = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);

      expect(user.role).toBe("EMPLOYEE");
      expect(user.isActive).toBe(true);
      expect(user.mustChangePassword).toBe(false);
      expect(user.passwordChangedAt).toBeInstanceOf(Date);
      expect(asset.status).toBe("AVAILABLE");
      expect(asset.condition).toBe("GOOD");
      expect(asset.isDeleted).toBe(false);
    });
  });

  describe("resetDb", () => {
    it("empties every table in foreign-key order", async () => {
      const user = await makeUser();
      const category = await makeCategory();
      const asset = await makeAsset(category.id);
      const checkout = await makeCheckout(asset.id, user.id);
      await prisma.conditionLog.create({
        data: { assetId: asset.id, checkoutId: checkout.id, condition: "GOOD", recordedById: user.id },
      });
      await prisma.notification.create({
        data: { userId: user.id, type: "OVERDUE", message: "test", checkoutId: checkout.id },
      });

      await resetDb();

      const counts = await Promise.all([
        prisma.notification.count(),
        prisma.conditionLog.count(),
        prisma.checkout.count(),
        prisma.asset.count(),
        prisma.category.count(),
        prisma.user.count(),
      ]);
      expect(counts).toEqual([0, 0, 0, 0, 0, 0]);
    });
  });
});
