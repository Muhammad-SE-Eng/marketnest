import { useState } from "react";
import { price, totals } from "@/lib/common";
import {
  Photo,
  Title,
  Cards,
  Amount,
  Save,
  Back,
  fields,
  type Context,
  request,
} from "./ui";
import { Truck, ShoppingBag, Minus, Plus, Trash2 } from "lucide-react";
type Props = { c: Context };
export function Gate({ c }: Props) {
  return (
    <div className="empty">
      <h2>Sign in to continue</h2>
      <p>Your shopping bag will be waiting for you.</p>
      <button className="btn" onClick={() => c.open("Sign in")}>
        Sign in
      </button>
    </div>
  );
}
export function ProductPage({ id, c }: Props & { id: string }) {
  const p = c.data.products.find((x) => x.id === id);
  const [selected, set] = useState(p?.variants.find((v) => v.stock > 0)?.id);
  if (!p)
    return (
      <>
        <Back /> This product is unavailable.
      </>
    );
  const variant = p.variants.find((v) => v.id === selected);
  return (
    <>
      <Back />
      <div className="split">
        <div className="tile detail">
          <Photo src={p.image} alt={p.title} />
          <Save c={c} p={p} />
        </div>
        <div className="stack summary">
          <a className="action" href={"#store/" + p.shopId}>
            {p.shop.name} →
          </a>
          <h1>{p.title}</h1>
          <Amount p={p} />
          <p>{p.description}</p>
          <b>Choose an option</b>
          <div className="row">
            {p.variants.map((v) => (
              <button
                className={"outline " + (v.id === selected ? "chosen" : "")}
                key={v.id}
                onClick={() => set(v.id)}
                disabled={!v.stock}
              >
                {v.label}
              </button>
            ))}
          </div>
          <small>{variant?.stock || 0} available</small>
          <button
            className="btn"
            disabled={!variant}
            onClick={() => {
              if (variant)
                c.change(
                  variant.id,
                  (c.cart.find((x) => x.id === variant.id)?.qty || 0) + 1,
                );
            }}
          >
            <ShoppingBag size={18} />
            Add to bag
          </button>
          <span className="inline">
            <Truck size={18} />
            Free standard delivery
          </span>
          <h3>Customer reviews ({p.reviews.length})</h3>
          {p.reviews.map((r) => (
            <p key={r.id}>
              {r.rating}/5 · {r.user.name} — {r.body}
            </p>
          ))}
          {!p.reviews.length && (
            <small>Buyers can review this item after delivery.</small>
          )}
        </div>
      </div>
      <Title text="You might also like" />
      <Cards
        list={c.data.products
          .filter((x) => x.category === p.category && x.id !== id)
          .slice(0, 5)}
        c={c}
      />
    </>
  );
}
type Coupon = { code: string; shopId: string; percent: number };
export function Cart({ c, checkout }: Props & { checkout: boolean }) {
  const [coupon, set] = useState<Coupon>(),
    [error, fail] = useState(""),
    [key] = useState(() => crypto.randomUUID());
  const user = c.data.user;
  const rows = c.cart.map((x) => {
    const p = c.data.products.find((t) =>
      t.variants.some((v) => v.id === x.id),
    );
    return { ...x, p, v: p?.variants.find((v) => v.id === x.id) };
  });
  const sum = rows.reduce((n, r) => n + (r.p?.price || 0) * r.qty, 0);
  const eligible = rows.reduce(
    (n, r) =>
      n + (r.p && r.p.shopId === coupon?.shopId ? r.p.price * r.qty : 0),
    0,
  );
  const discount = eligible - totals(eligible, coupon?.percent || 0, 0).amount;
  if (!rows.length)
    return (
      <div className="empty">
        <h2>Your bag is empty</h2>
        <a className="btn" href="#shop">
          Browse products
        </a>
      </div>
    );
  if (checkout && !user) return <Gate c={c} />;
  return (
    <>
      <Back />
      <h2>{checkout ? "Checkout" : "Shopping bag"}</h2>
      <div className="split mt-6">
        <div>
          {rows.map(({ id, p, qty, v }) => (
            <div key={id} className="line row">
              {p && (
                <div className="thumb">
                  <Photo src={p.image} alt={p.title} />
                </div>
              )}
              <div className="grow">
                <small>{p?.shop.name}</small>
                <h3>{p?.title || "Unavailable item"}</h3>
                <small>{v?.label}</small>
                <div className="row mt-2">
                  <button
                    aria-label="Decrease"
                    onClick={() => c.change(id, qty - 1)}
                  >
                    <Minus size={16} />
                  </button>
                  {qty}
                  <button
                    aria-label="Increase"
                    onClick={() => c.change(id, qty + 1)}
                  >
                    <Plus size={16} />
                  </button>
                  <button aria-label="Remove" onClick={() => c.change(id, 0)}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <b>{p && price(qty * p.price)}</b>
            </div>
          ))}
          {checkout && (
            <form
              id="shipping"
              className="stack mt-6"
              onSubmit={(e) => {
                e.preventDefault();
                const { address, method } = fields(e.currentTarget);
                c.run(
                  "checkout",
                  {
                    key,
                    address,
                    method,
                    coupon: coupon?.code || "",
                    items: c.cart,
                  },
                  (v) => {
                    if (v.url) {
                      try {
                        sessionStorage.setItem(
                          "mn-checkout",
                          JSON.stringify(c.cart),
                        );
                      } catch {}
                      location.assign(v.url);
                      return;
                    }
                    c.change("", 0);
                    location.hash = "orders";
                  },
                );
              }}
            >
              <h3>Delivery address</h3>
              <small>Test store only. Enter fictional delivery details.</small>
              <label>
                Street, city, postal code and country
                <input
                  list="addresses"
                  name="address"
                  required
                  minLength={8}
                  defaultValue={user?.addresses[0]?.line}
                />
              </label>
              <datalist id="addresses">
                {user?.addresses.map((a) => (
                  <option key={a.id} value={a.line} />
                ))}
              </datalist>
              <label>
                Payment
                <select name="method">
                  <option value="Practice">Practice order · no charge</option>
                  {c.data.stripe && (
                    <option value="Stripe">Stripe test card</option>
                  )}
                </select>
              </label>
            </form>
          )}
        </div>
        <section className="box stack">
          <h3>Order summary</h3>
          {checkout && (
            <>
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  fail("");
                  try {
                    const v = await request<Coupon>(
                      "?action=quote",
                      fields(e.currentTarget),
                    );
                    if (!rows.some((x) => x.p?.shopId === v.shopId))
                      throw Error("Different store");
                    set(v);
                  } catch (e) {
                    set(undefined);
                    fail((e as Error).message);
                  }
                }}
              >
                <input
                  className="grow"
                  name="code"
                  placeholder="Store coupon"
                  aria-label="Coupon"
                  required
                />
                <button className="outline">Apply</button>
              </form>
              {error && <p role="alert">{error}</p>}
            </>
          )}
          <div className="between">
            Subtotal <b>{price(sum)}</b>
          </div>
          {coupon && (
            <div className="between">
              <button onClick={() => set(undefined)}>{coupon.code} ×</button>−
              {price(discount)}
            </div>
          )}
          <div className="between">
            Delivery <span>Free</span>
          </div>
          <h3 className="between">
            Total <span>{price(sum - discount)}</span>
          </h3>
          {checkout ? (
            <button
              form="shipping"
              disabled={c.busy || rows.some((r) => !r.v || r.v.stock < r.qty)}
              className="btn"
            >
              Place order
            </button>
          ) : (
            <a className="btn" href="#checkout">
              Checkout
            </a>
          )}
          {checkout && <a href="#bag">Return to bag</a>}
          <small>Test orders only. No items will be shipped.</small>
        </section>
      </div>
    </>
  );
}
export function Account({ c }: Props) {
  const u = c.data.user;
  if (!u) return <Gate c={c} />;
  return (
    <section className="stack box">
      <h2>{u.name}</h2>
      <p>{u.email}</p>
      <a className="action" href="#orders">
        My orders →
      </a>
      <h3>Saved addresses</h3>
      {u.addresses.map((a) => (
        <div key={a.id} className="between">
          {a.line}
          <button onClick={() => c.run("forget", { id: a.id })}>Remove</button>
        </div>
      ))}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          c.run("address", fields(f), () => f.reset());
        }}
      >
        <label>
          Test address
          <input
            placeholder="Street, city, postal code, country"
            name="line"
            required
            minLength={8}
          />
        </label>
        <button className="btn">Save address</button>
      </form>
    </section>
  );
}
