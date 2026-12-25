import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import type { Product, Desk as Data } from "@/lib/data";
import { stages, price, categories, covers, type View } from "@/lib/common";
import { type Context, Photo, Back, fields, request } from "./ui";
import { Gate } from "./Shopping";
function ProductForm({
  p,
  c,
  close,
}: {
  p?: Product;
  c: Context;
  close: () => void;
}) {
  const [image, set] = useState(p?.image || "/images/04.jpg");
  return (
    <form
      className="stack box"
      onSubmit={(e) => {
        e.preventDefault();
        const v = fields(e.currentTarget);
        const variants = v.options.split(",").map((x) => {
          const [label, stock] = x.split(":");
          return { label: label.trim(), stock: Number(stock) };
        });
        c.run(
          "product",
          {
            id: p?.id,
            title: v.title,
            description: v.description,
            image,
            category: v.category,
            price: Math.round(+v.price * 100),
            original: v.original ? Math.round(+v.original * 100) : null,
            variants,
          },
          close,
        );
      }}
    >
      <h2>{p ? "Edit listing" : "New listing"}</h2>
      <label>
        Product title
        <input required name="title" defaultValue={p?.title} />
      </label>
      <label>
        Description
        <textarea required name="description" defaultValue={p?.description} />
      </label>
      <label>
        Category
        <select name="category" defaultValue={p?.category}>
          {categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          Price ($)
          <input
            name="price"
            type="number"
            min="2"
            step=".01"
            required
            defaultValue={p && p.price / 100}
          />
        </label>
        <label>
          Compare-at price ($)
          <input
            name="original"
            type="number"
            step=".01"
            defaultValue={p?.original ? p.original / 100 : ""}
          />
        </label>
      </div>
      <label>
        Option and stock, separated by commas
        <input
          required
          name="options"
          defaultValue={
            p
              ? p.variants.map((v) => v.label + ":" + v.stock).join(", ")
              : "Standard:10"
          }
        />
      </label>
      <small>
        Example S:8, M:12, L:5. Omitted options will be marked out of stock.
      </small>
      <div className="row">
        {Array.from(
          new Set([...covers.map((x) => "/images/" + x + ".jpg"), image]),
        ).map((x) => (
          <button
            key={x}
            type="button"
            className={"thumb " + (x === image ? "chosen" : "")}
            onClick={() => set(x)}
          >
            <Photo src={x} alt={"Select " + x.split("/").pop()} />
          </button>
        ))}
      </div>
      <label>
        Upload a photo (requires Cloudinary)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              const body = new FormData();
              body.append("photo", file);
              c.run("upload", body, (v) => set((v as { image: string }).image));
            }
          }}
        />
      </label>
      <button disabled={c.busy} className="btn">
        Save product
      </button>
      <button type="button" onClick={close}>
        Cancel
      </button>
    </form>
  );
}
function Analytics({ d }: { d: Data }) {
  const gross = d.shipments.reduce((v, s) => v + s.amount, 0),
    fees = d.shipments.reduce((v, s) => v + s.fee, 0);
  const chart = Object.entries(
    d.shipments.reduce<Record<string, number>>((a, s) => {
      const day = String(s.purchase.created).slice(0, 10);
      a[day] = (a[day] || 0) + s.amount / 100;
      return a;
    }, {}),
  )
    .sort()
    .map(([day, sales]) => ({ day: day.slice(5), sales }));
  return (
    <section className="box stack">
      <h3>Recent sales</h3>
      <small>Up to 250 shipments · practice and paid test orders</small>
      <div className="between">
        {[
          ["Gross sales", price(gross)],
          ["Commission", price(fees)],
          ["Seller earnings", price(gross - fees)],
          ["Shipments", d.shipments.length],
        ].map(([text, n]) => (
          <div key={text}>
            <small>{text}</small>
            <h2>{n}</h2>
          </div>
        ))}
      </div>
      {!!chart.length && (
        <div style={{ height: 210 }}>
          <ResponsiveContainer>
            <BarChart data={chart}>
              <XAxis dataKey="day" fontSize={11} />
              <YAxis width={45} fontSize={11} />
              <Tooltip />
              <Bar
                name="Sales ($)"
                dataKey="sales"
                fill="#246954"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
function csv(d: Data) {
  const rows = [
    ["Date", "Order", "Store", "Status", "Total USD", "Commission USD"],
    ...d.shipments.map((s) => [
      String(s.purchase.created).slice(0, 10),
      s.purchaseId,
      s.shop.name,
      s.status,
      (s.amount / 100).toFixed(2),
      (s.fee / 100).toFixed(2),
    ]),
  ];
  const blob = new Blob(
    [
      rows
        .map((r) =>
          r
            .map(
              (x) =>
                '"' +
                (/^[\s]*[+@=-]/.test(x) ? "'" : "") +
                x.replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n"),
    ],
    { type: "text/csv" },
  );
  const a = document.createElement("a");
  a.download = "sales.csv";
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function Desk({
  view,
  demo,
  c,
}: {
  view: View;
  demo: boolean;
  c: Context;
}) {
  const [panel, tab] = useState(view === "buyer" ? "Orders" : "Overview"),
    [d, set] = useState<Data>(),
    [error, fail] = useState(""),
    [edit, choose] = useState<Product | null>();
  const u = c.data.user,
    admin = view === "admin",
    buyer = view === "buyer",
    seller = view === "seller";
  const permitted =
    demo ||
    (u &&
      (buyer ||
        (admin && u.admin) ||
        (seller && u.shop?.status === "Approved")));
  useEffect(() => {
    if (!permitted) return;
    let active = true;
    request<Data>("?view=" + view + (demo ? "&demo=yes" : ""))
      .then((v) => {
        if (active) set(v);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [view, demo, c.data, permitted]);
  if (!demo && !u) return <Gate c={c} />;
  if (!demo && seller && !u?.shop)
    return (
      <form
        className="box stack"
        onSubmit={(e) => {
          e.preventDefault();
          c.run("apply", fields(e.currentTarget));
        }}
      >
        <h2>Open a store</h2>
        <p>Submit your store name for administrator approval.</p>
        <label>
          Store name
          <input name="name" required />
        </label>
        <button className="btn" disabled={c.busy}>
          Apply to sell
        </button>
      </form>
    );
  if (!permitted)
    return (
      <div className="empty">
        <Back />
        <h2>
          {seller
            ? "Store status · " + u?.shop?.status
            : "Admin access required"}
        </h2>
      </div>
    );
  if (!d) return <p role="status">{error || "Loading workspace…"}</p>;
  const shop = d.shops[0];
  const tabs = buyer
    ? []
    : [
        "Overview",
        "Products",
        "Orders",
        ...(admin ? ["Stores", "Customers"] : ["Coupons"]),
      ];
  const locked = demo || c.busy;
  return (
    <div className="stack desk">
      <Back />
      {demo && (
        <div className="between banner">
          Read-only demo · Sample data <a href="#home">Exit demo →</a>
        </div>
      )}
      <div className="between">
        <h2>
          {buyer
            ? "My orders"
            : admin
              ? "Marketplace admin"
              : shop.name + " · Seller center"}
        </h2>
        {!buyer && (
          <button className="outline" onClick={() => csv(d)}>
            Export sales CSV
          </button>
        )}
      </div>
      {!buyer && (
        <div className="row">
          {tabs.map((t) => (
            <button
              key={t}
              className={t === panel ? "btn" : "outline"}
              onClick={() => {
                tab(t);
                choose(undefined);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {panel === "Overview" && <Analytics d={d} />}
      {panel === "Products" && (
        <>
          {seller && !demo && edit === undefined && (
            <button className="btn" onClick={() => choose(null)}>
              New product
            </button>
          )}
          {edit !== undefined ? (
            <ProductForm
              p={edit || undefined}
              c={c}
              close={() => choose(undefined)}
            />
          ) : (
            d.products.map((p) => (
              <div key={p.id} className="row line">
                <div className="thumb">
                  <Photo src={p.image} alt={p.title} />
                </div>
                <div className="grow">
                  <b>{p.title}</b>
                  <br />
                  <small>
                    {p.shop.name} · {p.visible ? "Listed" : "Hidden"} ·{" "}
                    {p.variants.reduce((n, x) => n + x.stock, 0)} in stock
                  </small>
                </div>
                {price(p.price)}
                {!demo && (
                  <button
                    className="outline"
                    disabled={locked}
                    onClick={() =>
                      admin
                        ? c.run("moderate", { id: p.id, visible: !p.visible })
                        : choose(p)
                    }
                  >
                    {admin ? (p.visible ? "Hide" : "Restore") : "Edit"}
                  </button>
                )}
              </div>
            ))
          )}
        </>
      )}
      {panel === "Coupons" && (
        <section className="box stack">
          <h3>Store coupons</h3>
          {shop.coupons.map((x) => (
            <div key={x.code} className="between">
              {x.code} · {x.percent}% · {x.active ? "Active" : "Inactive"}
              {!demo && (
                <button
                  onClick={() =>
                    c.run("coupon", {
                      code: x.code,
                      percent: x.percent,
                      active: !x.active,
                    })
                  }
                >
                  Toggle
                </button>
              )}
            </div>
          ))}
          {!demo && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const v = fields(e.currentTarget);
                c.run("coupon", {
                  code: v.code,
                  percent: +v.percent,
                  active: true,
                });
              }}
            >
              <label>
                Code
                <input name="code" minLength={4} required />
              </label>
              <label>
                Discount %
                <input type="number" name="percent" min={1} max={70} required />
              </label>
              <button className="btn">Activate</button>
            </form>
          )}
        </section>
      )}
      {panel === "Stores" &&
        d.shops.map((s) => (
          <form
            className="line row"
            key={s.id}
            onSubmit={(e) => {
              e.preventDefault();
              const v = fields(e.currentTarget);
              c.run("shop", {
                id: s.id,
                status: v.status,
                commission: +v.commission,
              });
            }}
          >
            <b className="grow">{s.name}</b>
            <label>
              Commission %
              <input
                name="commission"
                type="number"
                min={0}
                max={50}
                defaultValue={s.commission}
                disabled={locked}
              />
            </label>
            <label>
              Status
              <select name="status" defaultValue={s.status} disabled={locked}>
                {["Approved", "Pending", "Suspended"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {!demo && <button className="btn">Update</button>}
          </form>
        ))}
      {panel === "Customers" &&
        d.people.map((p) => (
          <div className="line between" key={p.id}>
            {p.name} · {p.admin ? "Admin" : p.disabled ? "Suspended" : "Active"}
            {!p.admin && !demo && (
              <button
                disabled={locked}
                onClick={() =>
                  c.run("access", { id: p.id, disabled: !p.disabled })
                }
              >
                {p.disabled ? "Restore" : "Suspend"}
              </button>
            )}
          </div>
        ))}
      {panel === "Orders" && (
        <>
          {!(buyer ? d.orders : d.shipments).length && (
            <div className="empty">No orders yet.</div>
          )}
          {buyer
            ? d.orders.map((o) => (
                <section className="stack box" key={o.id}>
                  <div className="between">
                    <b>
                      Order #{o.id.slice(-7)} · {o.payment}
                    </b>
                    <b>{price(o.total)}</b>
                  </div>
                  <small>
                    {String(o.created).slice(0, 10)} · {o.address}
                  </small>
                  {o.shipments.map((s) => (
                    <div key={s.id}>
                      <h3>
                        {s.shop.name} ·{" "}
                        {o.payment === "Cancelled"
                          ? "Cancelled"
                          : o.payment === "Pending"
                            ? "Awaiting payment"
                            : s.status}{" "}
                        · {price(s.amount)}
                      </h3>
                      {s.lines.map((l) => (
                        <div key={l.id} className="line">
                          <div className="row">
                            <div className="thumb">
                              <Photo src={l.image} alt={l.title} />
                            </div>
                            {l.qty} × {l.title} · {l.variant.label}
                          </div>
                          {s.status === "Delivered" && !demo && (
                            <form
                              className="row mt-3"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const v = fields(e.currentTarget);
                                c.run("review", {
                                  productId: l.variant.productId,
                                  rating: +v.rating,
                                  body: v.body,
                                });
                              }}
                            >
                              <select name="rating" aria-label="Stars">
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    {n} stars
                                  </option>
                                ))}
                              </select>
                              <input
                                placeholder="Your review"
                                name="body"
                                required
                              />
                              <button className="outline">Save review</button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              ))
            : d.shipments.map((s) => (
                <section className="box stack" key={s.id}>
                  <div className="between">
                    <b>
                      {s.shop.name} · #{s.purchaseId.slice(-7)} · {s.status}
                    </b>
                    {price(s.amount)} · Fee {price(s.fee)}
                  </div>
                  <small>
                    {String(s.purchase.created).slice(0, 10)} ·{" "}
                    {s.purchase.payment} · {s.purchase.address}
                  </small>
                  {s.lines.map((l) => (
                    <p key={l.id}>
                      {l.qty} × {l.title} · {l.variant.label}
                    </p>
                  ))}
                  {seller && !demo && s.status !== "Delivered" && (
                    <button
                      className="outline"
                      disabled={locked}
                      onClick={() =>
                        c.run("advance", { id: s.id, status: s.status })
                      }
                    >
                      Mark {stages[stages.indexOf(s.status) + 1]}
                    </button>
                  )}
                </section>
              ))}
        </>
      )}
    </div>
  );
}
