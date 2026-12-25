import { z } from "zod";
import Stripe from "stripe";
import { db, ensure, name, origin } from "./server";
import { active } from "./data";
import { totals } from "./common";
const schema = z.strictObject({
  key: z.uuid(),
  address: z.string().trim().min(8).max(350),
  coupon: z.string().trim().max(30).toUpperCase(),
  items: z
    .array(z.strictObject({ id: name, qty: z.number().int().min(1).max(20) }))
    .min(1)
    .max(30),
  method: z.enum(["Practice", "Stripe"]),
});
export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  ensure(
    key?.startsWith("sk_test_") && process.env.STRIPE_WEBHOOK_SECRET,
    "Stripe test checkout unavailable",
    400,
  );
  return new Stripe(key!, { timeout: 10000, maxNetworkRetries: 1 });
}
export async function checkout(buyerId: string, input: unknown) {
  const { key, address, coupon, items, method } = schema.parse(input);
  const client = method === "Stripe" ? stripe() : null;
  const order = await db.$transaction(
    async (tx) => {
      const variants = await tx.variant.findMany({
        where: { id: { in: items.map((i) => i.id) }, product: active },
        include: { product: { include: { shop: true } } },
        orderBy: { id: "asc" },
      });
      ensure(
        variants.length === items.length,
        "Refresh your bag. An item is unavailable.",
        409,
      );
      const promo = coupon
        ? await tx.coupon.findUnique({ where: { code: coupon, active: true } })
        : null;
      ensure(
        !coupon ||
          (promo && variants.some((v) => v.product.shopId === promo.shopId)),
        "Coupon does not apply to this bag",
        400,
      );
      const groups = new Map<
        string,
        {
          commission: number;
          subtotal: number;
          lines: {
            title: string;
            image: string;
            price: number;
            qty: number;
            variantId: string;
          }[];
        }
      >();
      for (const v of variants) {
        const p = v.product,
          qty = items.find((i) => i.id === v.id)!.qty;
        const update = await tx.variant.updateMany({
          where: { id: v.id, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        });
        ensure(update.count === 1, "Insufficient stock for " + p.title, 409);
        const group = groups.get(p.shopId) ?? {
          commission: p.shop.commission,
          subtotal: 0,
          lines: [],
        };
        group.subtotal += p.price * qty;
        group.lines.push({
          title: p.title,
          image: p.image,
          price: p.price,
          qty,
          variantId: v.id,
        });
        groups.set(p.shopId, group);
      }
      const shipments = [...groups].map(([shopId, g]) => ({
        shopId,
        ...totals(
          g.subtotal,
          promo?.shopId === shopId ? promo.percent : 0,
          g.commission,
        ),
        lines: { create: g.lines },
      }));
      const total = shipments.reduce((a, s) => a + s.amount, 0);
      ensure(
        total <= 99999999 && total >= 50,
        "Order total outside permitted range",
        400,
      );
      return tx.purchase.create({
        data: {
          key,
          buyerId,
          address,
          payment: client ? "Pending" : "Practice",
          total,
          shipments: { create: shipments },
        },
      });
    },
    { isolationLevel: "Serializable", timeout: 15000 },
  );
  if (!client) return { id: order.id };
  try {
    const s = await client.checkout.sessions.create(
      {
        mode: "payment",
        payment_method_types: ["card"],
        metadata: { orderId: order.id },
        expires_at: Math.floor(Date.now() / 1000) + 1900,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: order.total,
              product_data: { name: "MarketNest • " + order.id },
            },
          },
        ],
        success_url: origin() + "/?success=1#orders",
        cancel_url: origin() + "/#orders",
      },
      { idempotencyKey: key },
    );
    return { url: s.url };
  } catch (e) {
    if (
      e instanceof Stripe.errors.StripeInvalidRequestError ||
      e instanceof Stripe.errors.StripeAuthenticationError
    )
      await settle(order.id, false);
    throw e;
  }
}
export async function settle(id: string, paid: boolean, amount?: number) {
  return db.$transaction(
    async (tx) => {
      const result = await tx.purchase.updateMany({
        where: { id, payment: "Pending", ...(paid ? { total: amount } : {}) },
        data: { payment: paid ? "Paid" : "Cancelled" },
      });
      if (!paid && result.count) {
        const lines = await tx.line.findMany({
          where: { shipment: { purchaseId: id } },
        });
        for (const l of lines)
          await tx.variant.update({
            where: { id: l.variantId },
            data: { stock: { increment: l.qty } },
          });
      }
    },
    { timeout: 15000 },
  );
}
