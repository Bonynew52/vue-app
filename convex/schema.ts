import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const orderStatus = v.union(
  v.literal("new"),
  v.literal("capturing"),
  v.literal("preparing"),
  v.literal("ready"),
  v.literal("served"),
  v.literal("cancelled"),
);

export const fulfillmentType = v.union(v.literal("table"), v.literal("counter"));
export const pickupStatus = v.union(v.literal("pending"), v.literal("ready"));
export const printJobStatus = v.union(
  v.literal("pending"),
  v.literal("printing"),
  v.literal("printed"),
  v.literal("failed"),
  v.literal("cancelled"),
);
export const printJobDestination = v.union(v.literal("kitchen"), v.literal("counter"));
export const productStatus = v.union(v.literal("active"), v.literal("inactive"), v.literal("archived"));
export const inventoryMovementType = v.union(
  v.literal("initial"),
  v.literal("purchase"),
  v.literal("sale"),
  v.literal("adjustment"),
  v.literal("waste"),
);
const orderItemModifier = v.object({
  groupId: v.string(),
  groupName: v.string(),
  optionId: v.string(),
  optionName: v.string(),
  priceDeltaCents: v.number(),
  sortIndex: v.number(),
});

export default defineSchema({
  orders: defineTable({
    legacyId: v.optional(v.string()),
    shortCode: v.string(),
    tableId: v.optional(v.string()),
    orderType: v.optional(v.union(v.literal("table"), v.literal("pickup"))),
    customerName: v.optional(v.string()),
    customerUserId: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    status: orderStatus,
    customerNote: v.string(),
    subtotalCents: v.number(),
    hasUnpriced: v.boolean(),
    itemCount: v.number(),
    source: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    closedAt: v.union(v.number(), v.null()),
  })
    .index("by_legacyId", ["legacyId"])
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_createdAt", ["createdAt"])
    .index("by_customerUserId_and_createdAt", ["customerUserId", "createdAt"]),

  orderItems: defineTable({
    legacyId: v.optional(v.string()),
    orderId: v.id("orders"),
    menuItemId: v.string(),
    name: v.string(),
    sourceName: v.string(),
    categoryName: v.string(),
    quantity: v.number(),
    unitPriceCents: v.union(v.number(), v.null()),
    lineTotalCents: v.union(v.number(), v.null()),
    modifiers: v.optional(v.array(orderItemModifier)),
    note: v.string(),
    imageUrl: v.string(),
    fulfillmentType: v.optional(fulfillmentType),
    pickupStatus: v.optional(v.union(pickupStatus, v.null())),
    pickupReadyAt: v.optional(v.union(v.number(), v.null())),
    sortIndex: v.number(),
  })
    .index("by_legacyId", ["legacyId"])
    .index("by_orderId_and_sortIndex", ["orderId", "sortIndex"]),

  orderEvents: defineTable({
    legacyId: v.optional(v.string()),
    orderId: v.id("orders"),
    eventType: v.string(),
    actor: v.string(),
    detail: v.any(),
    createdAt: v.number(),
  })
    .index("by_legacyId", ["legacyId"])
    .index("by_orderId_and_createdAt", ["orderId", "createdAt"]),

  legacyMigrations: defineTable({
    source: v.string(),
    model: v.string(),
    sourceId: v.string(),
    targetId: v.string(),
    migratedAt: v.number(),
  }).index("by_source_model_sourceId", ["source", "model", "sourceId"]),

  printJobs: defineTable({
    orderId: v.id("orders"),
    shortCode: v.string(),
    tableId: v.string(),
    customerName: v.optional(v.string()),
    destination: printJobDestination,
    destinationLabel: v.string(),
    status: printJobStatus,
    attemptCount: v.number(),
    lockedBy: v.union(v.string(), v.null()),
    lockedAt: v.union(v.number(), v.null()),
    claimToken: v.union(v.string(), v.null()),
    printedBy: v.union(v.string(), v.null()),
    printedAt: v.union(v.number(), v.null()),
    failedAt: v.union(v.number(), v.null()),
    lastError: v.union(v.string(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_status_and_lockedAt", ["status", "lockedAt"])
    .index("by_orderId_and_createdAt", ["orderId", "createdAt"]),

  printJobItems: defineTable({
    printJobId: v.id("printJobs"),
    orderId: v.id("orders"),
    orderItemId: v.id("orderItems"),
    name: v.string(),
    quantity: v.number(),
    modifiers: v.optional(v.array(orderItemModifier)),
    note: v.string(),
    fulfillmentType: fulfillmentType,
    sortIndex: v.number(),
  }).index("by_printJobId_and_sortIndex", ["printJobId", "sortIndex"]),

  textPrintJobs: defineTable({
    code: v.string(),
    label: v.string(),
    text: v.string(),
    status: printJobStatus,
    attemptCount: v.number(),
    lockedBy: v.union(v.string(), v.null()),
    lockedAt: v.union(v.number(), v.null()),
    claimToken: v.union(v.string(), v.null()),
    printedBy: v.union(v.string(), v.null()),
    printedAt: v.union(v.number(), v.null()),
    failedAt: v.union(v.number(), v.null()),
    lastError: v.union(v.string(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_status_and_lockedAt", ["status", "lockedAt"]),

  menuCatalogSnapshots: defineTable({
    key: v.string(),
    catalog: v.any(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  productCategories: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    sortIndex: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_isActive_and_sortIndex", ["isActive", "sortIndex"]),

  products: defineTable({
    sku: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    categoryId: v.optional(v.id("productCategories")),
    status: productStatus,
    priceCents: v.number(),
    costCents: v.optional(v.number()),
    stockQuantity: v.number(),
    lowStockThreshold: v.optional(v.number()),
    imageUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_sku", ["sku"])
    .index("by_status_and_name", ["status", "name"])
    .index("by_categoryId_and_name", ["categoryId", "name"]),

  customers: defineTable({
    name: v.string(),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_phone", ["phone"])
    .index("by_email", ["email"])
    .index("by_createdAt", ["createdAt"]),

  inventoryMovements: defineTable({
    productId: v.id("products"),
    type: inventoryMovementType,
    quantity: v.number(),
    unitCostCents: v.optional(v.number()),
    reason: v.string(),
    reference: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_productId_and_createdAt", ["productId", "createdAt"])
    .index("by_type_and_createdAt", ["type", "createdAt"]),
});
