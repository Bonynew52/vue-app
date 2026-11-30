import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { inventoryMovementType, productStatus } from "./schema";
import { requireStaff } from "./staffAuth";

function cleanText(value: string | undefined, maxLength: number) {
  return (value || "").trim().slice(0, maxLength);
}

function cleanOptionalText(value: string | undefined, maxLength: number) {
  const cleaned = cleanText(value, maxLength);
  return cleaned || undefined;
}

function normalizeMoneyCents(value: number | undefined) {
  if (value == null) {
    return undefined;
  }
  return Math.max(0, Math.round(value));
}

function normalizeQuantity(value: number) {
  return Math.round(value * 1000) / 1000;
}

export const createCategory = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    sortIndex: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const name = cleanText(args.name, 80);
    const slug = cleanText(args.slug, 80).toLowerCase();
    if (!name || !slug) {
      throw new Error("La categoria necesita nombre y slug.");
    }

    const now = Date.now();
    return await ctx.db.insert("productCategories", {
      name,
      slug,
      description: cleanOptionalText(args.description, 240),
      sortIndex: Math.floor(args.sortIndex || 0),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const listCategories = query({
  args: { activeOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    if (args.activeOnly === false) {
      return await ctx.db.query("productCategories").take(100);
    }

    return await ctx.db
      .query("productCategories")
      .withIndex("by_isActive_and_sortIndex", (q) => q.eq("isActive", true))
      .take(100);
  },
});

export const createProduct = mutation({
  args: {
    sku: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    categoryId: v.optional(v.id("productCategories")),
    priceCents: v.number(),
    costCents: v.optional(v.number()),
    stockQuantity: v.optional(v.number()),
    lowStockThreshold: v.optional(v.number()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const sku = cleanText(args.sku, 64).toUpperCase();
    const name = cleanText(args.name, 120);
    if (!sku || !name) {
      throw new Error("El producto necesita SKU y nombre.");
    }

    const now = Date.now();
    return await ctx.db.insert("products", {
      sku,
      name,
      description: cleanOptionalText(args.description, 400),
      categoryId: args.categoryId,
      status: "active",
      priceCents: Math.max(0, Math.round(args.priceCents)),
      costCents: normalizeMoneyCents(args.costCents),
      stockQuantity: normalizeQuantity(args.stockQuantity || 0),
      lowStockThreshold: args.lowStockThreshold == null ? undefined : Math.max(0, args.lowStockThreshold),
      imageUrl: cleanOptionalText(args.imageUrl, 600),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const listProducts = query({
  args: {
    status: v.optional(productStatus),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit || 100), 1), 200);
    const status = args.status;
    if (status) {
      return await ctx.db
        .query("products")
        .withIndex("by_status_and_name", (q) => q.eq("status", status))
        .take(limit);
    }

    return await ctx.db.query("products").take(limit);
  },
});

export const createCustomer = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const name = cleanText(args.name, 100);
    if (!name) {
      throw new Error("El cliente necesita nombre.");
    }

    const now = Date.now();
    return await ctx.db.insert("customers", {
      name,
      phone: cleanOptionalText(args.phone, 32),
      email: cleanOptionalText(args.email, 120)?.toLowerCase(),
      notes: cleanOptionalText(args.notes, 500),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const listCustomers = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit || 100), 1), 200);
    return await ctx.db.query("customers").withIndex("by_createdAt").order("desc").take(limit);
  },
});

export const createInventoryMovement = mutation({
  args: {
    productId: v.id("products"),
    type: inventoryMovementType,
    quantity: v.number(),
    unitCostCents: v.optional(v.number()),
    reason: v.optional(v.string()),
    reference: v.optional(v.string()),
    createdBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const product = await ctx.db.get(args.productId);
    if (!product) {
      throw new Error("Producto no encontrado.");
    }

    const quantity = normalizeQuantity(args.quantity);
    const now = Date.now();
    const movementId = await ctx.db.insert("inventoryMovements", {
      productId: args.productId,
      type: args.type,
      quantity,
      unitCostCents: normalizeMoneyCents(args.unitCostCents),
      reason: cleanText(args.reason, 240),
      reference: cleanOptionalText(args.reference, 120),
      createdBy: cleanOptionalText(args.createdBy, 120),
      createdAt: now,
    });

    await ctx.db.patch(args.productId, {
      stockQuantity: normalizeQuantity(product.stockQuantity + quantity),
      updatedAt: now,
    });

    return movementId;
  },
});

export const listInventoryMovements = query({
  args: {
    productId: v.id("products"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireStaff(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit || 50), 1), 200);
    return await ctx.db
      .query("inventoryMovements")
      .withIndex("by_productId_and_createdAt", (q) => q.eq("productId", args.productId))
      .order("desc")
      .take(limit);
  },
});
