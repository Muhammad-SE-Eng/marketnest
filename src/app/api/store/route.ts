import { z } from "zod";
import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { v2 as cloud } from "cloudinary";
import {
  db,
  ensure,
  credentials,
  identity,
  name,
  origin,
  Problem,
  throttle,
} from "@/lib/server";
import { storefront, workspace } from "@/lib/data";
import { categories, stages } from "@/lib/common";
import { checkout } from "@/lib/orders";
export const dynamic = "force-dynamic";
async function handle(req: Request) {
  const params = new URL(req.url).searchParams;
  if (req.method === "GET") {
    const view = params.get("view");
    return view
      ? workspace(
          z.enum(["admin", "seller", "buyer"]).parse(view),
          params.get("demo") === "yes",
        )
      : storefront();
  }
  ensure(req.headers.get("origin") === origin());
  const type = params.get("action");
  const ip = req.headers.get("x-real-ip") || "local";
  await throttle("post:" + ip, 200);
  if (type === "upload") {
    const u = await identity();
    ensure(u?.shop?.status === "Approved");
    await throttle("image:" + u.id, 12);
    ensure(
      process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET,
      "Cloudinary is not configured. Select a catalog photo instead.",
      400,
    );
    ensure(
      Number(req.headers.get("content-length") || Infinity) < 3200000,
      "3 MB limit",
      400,
    );
    const file = (await req.formData()).get("photo");
    ensure(
      file instanceof File &&
        ["image/png", "image/jpeg", "image/webp"].includes(file.type) &&
        file.size <= 3000000,
      "Use JPG, PNG or WebP under 3 MB",
      400,
    );
    cloud.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    const out = await cloud.uploader.upload(
      "data:" +
        file.type +
        ";base64," +
        Buffer.from(await file.arrayBuffer()).toString("base64"),
      {
        folder: "marketnest/" + u.shop.id,
        allowed_formats: ["jpg", "png", "webp"],
        resource_type: "image",
      },
    );
    return { image: out.secure_url };
  }
  ensure(
    req.headers.get("content-type")?.startsWith("application/json") &&
      Number(req.headers.get("content-length")) <= 32000,
    "Invalid request",
    400,
  );
  const input = await req.json();
  if (type === "register") {
    await throttle("signup:" + ip, 20);
    const v = credentials.extend({ name }).parse(input);
    await db.user.create({
      data: { email: v.email, name: v.name, hash: await hash(v.password, 12) },
    });
    return {};
  }
  const u = await identity();
  ensure(u, "Sign in to continue", 401);
  if (type === "quote") {
    const code = name.parse(input.code).toUpperCase();
    const v = await db.coupon.findUnique({ where: { code, active: true } });
    ensure(v, "Invalid coupon", 400);
    return v;
  }
  if (type === "checkout") return checkout(u.id, input);
  if (type === "address") {
    const { line } = z
      .strictObject({ line: z.string().trim().min(8).max(350) })
      .parse(input);
    return db.address.create({ data: { userId: u.id, line } });
  }
  if (type === "forget") {
    const { id } = z.strictObject({ id: name }).parse(input);
    return db.address.delete({ where: { id, userId: u.id } });
  }
  if (type === "review") {
    const v = z
      .strictObject({
        productId: name,
        rating: z.number().int().min(1).max(5),
        body: z.string().trim().min(2).max(500),
      })
      .parse(input);
    ensure(
      await db.line.findFirst({
        where: {
          variant: { productId: v.productId },
          shipment: {
            status: "Delivered",
            purchase: { buyerId: u.id, payment: { in: ["Paid", "Practice"] } },
          },
        },
      }),
      "Only delivered orders can be reviewed",
    );
    return db.review.upsert({
      where: { userId_productId: { userId: u.id, productId: v.productId } },
      create: { userId: u.id, ...v },
      update: v,
    });
  }
  if (type === "apply") {
    const v = z.strictObject({ name }).parse(input);
    return db.shop.create({ data: { name: v.name, ownerId: u.id } });
  }
  if (type === "moderate" || type === "access" || type === "shop") {
    ensure(u.admin);
    if (type === "moderate") {
      const { id, visible } = z
        .strictObject({ id: name, visible: z.boolean() })
        .parse(input);
      return db.product.update({ where: { id }, data: { visible } });
    }
    if (type === "access") {
      const { id, disabled } = z
        .strictObject({ id: name, disabled: z.boolean() })
        .parse(input);
      return db.user.update({
        where: { id, admin: false, demo: false },
        data: { disabled },
        select: { id: true },
      });
    }
    const { id, ...data } = z
      .strictObject({
        id: name,
        status: z.enum(["Approved", "Pending", "Suspended"]),
        commission: z.number().int().min(0).max(50),
      })
      .parse(input);
    return db.shop.update({ where: { id }, data });
  }
  const shop = u.shop;
  ensure(shop?.status === "Approved", "Your store must be approved first");
  const shopId = shop.id;
  if (type === "advance") {
    const { id, status } = z
      .strictObject({ id: name, status: z.enum(stages) })
      .parse(input);
    const next = stages[stages.indexOf(status) + 1];
    ensure(next, "Already delivered", 400);
    return db.shipment.update({
      where: {
        id,
        shopId,
        status,
        purchase: { payment: { in: ["Paid", "Practice"] } },
      },
      data: { status: next },
    });
  }
  if (type === "coupon") {
    const v = z
      .strictObject({
        code: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9]{4,18}$/),
        percent: z.number().int().min(1).max(70),
        active: z.boolean(),
      })
      .parse(input);
    const old = await db.coupon.findUnique({ where: { code: v.code } });
    return old
      ? db.coupon.update({ where: { code: v.code, shopId }, data: v })
      : db.coupon.create({ data: { shopId, ...v } });
  }
  if (type === "product") {
    const { id, variants, ...data } = z
      .strictObject({
        id: name.optional(),
        title: name,
        description: z.string().trim().min(4).max(1500),
        category: z.enum(categories),
        image: z.string().max(500),
        price: z.number().int().min(200).max(10000000),
        original: z.number().int().max(15000000).nullable(),
        variants: z
          .array(
            z.strictObject({
              label: name,
              stock: z.number().int().min(0).max(10000),
            }),
          )
          .min(1)
          .max(10),
      })
      .parse(input);
    ensure(
      data.original === null || data.original > data.price,
      "Compare-at price must exceed the selling price",
      400,
    );
    ensure(
      new Set(variants.map((x) => x.label)).size === variants.length,
      "Duplicate options",
      400,
    );
    ensure(
      /^\/images\/(04|05|06|07|08|09|10|12|13|14|15|16|19|22|23|27|30|31|32|33|34|36|38|39)\.jpg$/.test(
        data.image,
      ) ||
        (!!process.env.CLOUDINARY_CLOUD_NAME &&
          data.image.startsWith(
            "https://res.cloudinary.com/" +
              process.env.CLOUDINARY_CLOUD_NAME +
              "/image/upload/",
          )),
      "Select a catalog photo or upload one",
      400,
    );
    if (!id)
      return db.product.create({
        data: { shopId, ...data, variants: { create: variants } },
      });
    return db.$transaction(
      async (tx) => {
        const product = await tx.product.update({
          where: { id, shopId },
          data,
        });
        await tx.variant.updateMany({
          where: {
            productId: id,
            label: { notIn: variants.map((v) => v.label) },
          },
          data: { stock: 0 },
        });
        for (const v of variants)
          await tx.variant.upsert({
            where: { productId_label: { productId: id, label: v.label } },
            create: { productId: id, ...v },
            update: { stock: v.stock },
          });
        return product;
      },
      { isolationLevel: "Serializable" },
    );
  }
  throw new Problem(404, "Unknown action");
}
async function handler(req: Request) {
  try {
    return Response.json(await handle(req), {
      headers: { "Cache-Control": "private,no-store" },
    });
  } catch (e) {
    let err = new Problem(500, "Request failed. Please try again.");
    if (e instanceof Problem) err = e;
    else if (e instanceof z.ZodError)
      err = new Problem(
        400,
        e.issues[0].path.join(".") + " — " + e.issues[0].message,
      );
    else if (e instanceof SyntaxError) err = new Problem(400, "Invalid JSON");
    else if (e instanceof Prisma.PrismaClientKnownRequestError)
      err = new Problem(
        409,
        e.code === "P2002"
          ? "Already exists. Check your account or orders."
          : "Record changed or unavailable. Refresh and retry.",
      );
    return Response.json({ error: err.message }, { status: err.status });
  }
}
export { handler as GET, handler as POST };
