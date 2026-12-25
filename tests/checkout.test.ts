import { test, expect } from "vitest";
import { db } from "../src/lib/server";
import { checkout } from "../src/lib/orders";
test("only one customer can reserve the final item", async () => {
  const id = crypto.randomUUID();
  const users = await Promise.all(
    [0, 1, 2].map((i) =>
      db.user.create({
        data: {
          name: "Fixture",
          email: id + i + "@example.org",
          hash: "disabled",
        },
      }),
    ),
  );
  const shop = await db.shop.create({
    data: { ownerId: users[0].id, name: id, status: "Approved" },
  });
  const item = await db.product.create({
    data: {
      title: id,
      description: id,
      image: "/sample.jpg",
      price: 2500,
      category: "Bags",
      shopId: shop.id,
      variants: { create: { label: "Small", stock: 1, id } },
    },
  });
  try {
    const responses = await Promise.allSettled(
      users.slice(1).map((u) =>
        checkout(u.id, {
          key: crypto.randomUUID(),
          address: "12 Test Road",
          coupon: "",
          items: [{ id, qty: 1 }],
          method: "Practice",
        }),
      ),
    );
    expect(responses.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await db.variant.findUniqueOrThrow({ where: { id } })).stock).toBe(
      0,
    );
  } finally {
    await db.product.update({
      where: { id: item.id },
      data: { visible: false },
    });
  }
});
