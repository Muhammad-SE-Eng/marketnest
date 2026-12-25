import { db, identity, ensure } from "./server";
import type { View } from "./common";
export const active = {
  visible: true,
  shop: { status: "Approved" as const, owner: { disabled: false } },
};
const productJoin = {
  variants: { orderBy: { label: "asc" as const } },
  shop: { select: { id: true, name: true } },
  reviews: {
    include: { user: { select: { name: true } } },
    orderBy: { created: "desc" as const },
    take: 30,
  },
};
const items = {
  lines: { include: { variant: { select: { label: true, productId: true } } } },
  shop: { select: { name: true } },
};
export async function storefront() {
  const [user, products] = await Promise.all([
    identity(),
    db.product.findMany({
      where: active,
      include: productJoin,
      orderBy: [{ created: "desc" }, { id: "asc" }],
      take: 300,
    }),
  ]);
  return {
    user,
    products,
    stripe:
      !!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") &&
      !!process.env.STRIPE_WEBHOOK_SECRET,
  };
}
export async function workspace(view: View, demo: boolean) {
  const u = demo ? null : await identity();
  ensure(demo || u, "Sign in to continue", 401);
  const admin = view === "admin",
    seller = view === "seller";
  const shopId = demo ? "s0" : u?.shop?.id;
  if (admin) ensure(demo || u?.admin);
  if (seller) ensure(shopId);
  const [shops, products, orders, shipments, people] = await Promise.all([
    view === "buyer"
      ? []
      : db.shop.findMany({
          where: {
            ...(seller ? { id: shopId } : {}),
            ...(demo ? { owner: { demo: true } } : {}),
          },
          include: { coupons: true },
          orderBy: { name: "asc" },
        }),
    view === "buyer"
      ? []
      : db.product.findMany({
          where: {
            ...(seller ? { shopId } : {}),
            ...(demo ? { shop: { owner: { demo: true } } } : {}),
          },
          include: productJoin,
          orderBy: { created: "desc" },
          take: 300,
        }),
    view !== "buyer"
      ? []
      : db.purchase.findMany({
          where: { buyerId: demo ? "u4" : u!.id },
          include: { shipments: { include: items } },
          orderBy: { created: "desc" },
          take: 100,
        }),
    view === "buyer"
      ? []
      : db.shipment.findMany({
          where: {
            ...(seller ? { shopId } : {}),
            purchase: {
              buyer: { demo },
              payment: { in: ["Paid", "Practice"] },
            },
          },
          include: {
            ...items,
            purchase: {
              select: { id: true, address: true, created: true, payment: true },
            },
          },
          orderBy: { purchase: { created: "desc" } },
          take: 250,
        }),
    !admin
      ? []
      : db.user.findMany({
          where: { demo },
          select: { id: true, name: true, disabled: true, admin: true },
          take: 200,
        }),
  ]);
  return { shops, products, orders, shipments, people, demo, view };
}
export type Store = Awaited<ReturnType<typeof storefront>>;
export type Product = Store["products"][number];
export type Desk = Awaited<ReturnType<typeof workspace>>;
