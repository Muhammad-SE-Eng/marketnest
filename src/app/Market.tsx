"use client";
import { useState, useEffect, useSyncExternalStore } from "react";
import { signIn, signOut } from "next-auth/react";
import {
  Search,
  UserRound,
  Heart,
  ShoppingBag,
  Truck,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Menu,
  Store as StoreIcon,
  Tag,
  PlayCircle,
  Box,
  ShieldCheck,
} from "lucide-react";
import type { Store } from "@/lib/data";
import { categories, covers, type Basket } from "@/lib/common";
import {
  type Context,
  Logo,
  Photo,
  Title,
  Cards,
  Modal,
  fields,
  request,
  Back,
} from "./ui";
import { ProductPage, Cart, Account } from "./Shopping";
import dynamic from "next/dynamic";
const Desk = dynamic(() => import("./Desk"), {
  loading: () => <p>Loading workspace…</p>,
});
function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function safe(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return "";
  }
}
const category = (s: string) => "#category/" + encodeURIComponent(s);
const slides = [
  [
    "06",
    "The home edit",
    "Room to unwind.",
    "Furniture, lighting and the little details that make a space yours.",
    "Home & Living",
    "Shop home",
  ],
  [
    "07",
    "The sound edit",
    "Tune into focus.",
    "Find headphones, keyboards and cameras for your creative routine.",
    "Electronics",
    "Shop electronics",
  ],
  [
    "31",
    "Fresh arrivals",
    "Find your stride.",
    "Lightweight trainers for the long way home.",
    "Footwear",
    "Shop footwear",
  ],
];
function Home({ c }: { c: Context }) {
  const [i, set] = useState(0);
  const [img, kicker, title, copy, cat, cta] = slides[i];
  return (
    <>
      <section className={"hero h" + i} aria-label="Featured collections">
        <div className="scene">
          <Photo hero src={"/images/" + img + ".jpg"} alt={cat} />
        </div>
        <div className="copy" aria-live="polite">
          <div className="eyebrow">{kicker}</div>
          <h1>{title}</h1>
          <p>{copy}</p>
          <a className="btn sun" href={category(cat)}>
            {cta}
            <ArrowRight size={18} />
          </a>
        </div>
        <div className="dots">
          {slides.map((x, n) => (
            <button
              aria-label={"Show " + x[1]}
              aria-pressed={i === n}
              key={n}
              onClick={() => set(n)}
            />
          ))}
        </div>
        <div className="slider inline">
          <button
            className="round"
            aria-label="Previous collection"
            onClick={() => set((i + 2) % 3)}
          >
            <ArrowLeft size={19} />
          </button>
          <button
            className="round"
            aria-label="Next collection"
            onClick={() => set((i + 1) % 3)}
          >
            <ArrowRight size={19} />
          </button>
        </div>
      </section>
      <Title text="Shop by category" link="#shop" />
      <div className="categories">
        {categories.map((x, j) => (
          <a href={category(x)} key={x}>
            <div>
              <Photo src={"/images/" + covers[j] + ".jpg"} alt="" />
            </div>
            {x}
          </a>
        ))}
      </div>
      <Title text="Deals of the day" link="#deals" />
      <Cards
        c={c}
        list={c.data.products.filter((x) => x.original).slice(0, 5)}
      />
      <Title text="More to explore" link="#shop" />
      <Cards
        c={c}
        list={c.data.products.filter((x) => !x.original).slice(0, 10)}
      />
    </>
  );
}
function Listing({
  route,
  arg,
  c,
}: {
  route: string;
  arg: string;
  c: Context;
}) {
  const [sort, order] = useState("Featured"),
    [filter, set] = useState(""),
    [max, limit] = useState(""),
    [stock, only] = useState(false);
  const products = c.data.products;
  const heading =
    route === "saved"
      ? "Wishlist"
      : route === "store"
        ? products.find((p) => p.shopId === arg)?.shop.name || "Store"
        : route === "search"
          ? "Results for “" + arg + "”"
          : route === "deals"
            ? "All deals"
            : route === "category"
              ? arg
              : "All products";
  const rows = products.filter(
    (p) =>
      (!stock || p.variants.some((v) => v.stock)) &&
      (!filter || filter === p.category) &&
      (!max || p.price <= +max * 100) &&
      (route === "store"
        ? p.shopId === arg
        : route === "category"
          ? p.category === arg
          : route === "search"
            ? arg
                .toLowerCase()
                .split(/\s+/)
                .every((w) =>
                  [p.title, p.description, p.shop.name, p.category]
                    .join(" ")
                    .toLowerCase()
                    .includes(w),
                )
            : route === "saved"
              ? c.saved.includes(p.id)
              : route === "deals"
                ? p.original
                : true),
  );
  if (sort !== "Featured")
    rows.sort((a, b) =>
      sort === "Price low to high" ? a.price - b.price : b.price - a.price,
    );
  return (
    <>
      <Back />
      <h2>{heading}</h2>
      <div className="row filters">
        <small>{rows.length} products</small>
        {route !== "category" && (
          <select
            aria-label="Category"
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        <input
          placeholder="Max price ($)"
          aria-label="Max price"
          type="number"
          min={0}
          value={max}
          onChange={(e) => limit(e.target.value)}
        />
        <label className="inline">
          <input
            type="checkbox"
            checked={stock}
            onChange={(e) => only(e.target.checked)}
          />
          In stock
        </label>
        <select
          aria-label="Sort"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Featured", "Price low to high", "Price high to low"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <Cards list={rows} c={c} />
    </>
  );
}
export default function Market({ initial }: { initial: Store }) {
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash.slice(1),
    () => "",
  );
  const [route = "home", raw = ""] = hash.split("/"),
    arg = safe(raw);
  const [data, update] = useState(initial),
    [cart, bag] = useState<Basket>([]),
    [saved, wish] = useState<string[]>([]),
    [menu, open] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [msg, notify] = useState("");
  const user = data.user;
  useEffect(() => {
    function restore() {
      try {
        bag(JSON.parse(localStorage.getItem("mn-bag") || "[]"));
        wish(JSON.parse(localStorage.getItem("mn-wish") || "[]"));
      } catch {}
    }
    if (new URLSearchParams(location.search).get("success") === "1") {
      try {
        const pending = sessionStorage.getItem("mn-checkout");
        if (pending && pending === localStorage.getItem("mn-bag"))
          localStorage.removeItem("mn-bag");
        sessionStorage.removeItem("mn-checkout");
      } catch {}
      history.replaceState(
        history.state,
        "",
        location.pathname + location.hash,
      );
    }
    restore();
    window.addEventListener("storage", restore);
    const move = () => {
      open("");
      fail("");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", move);
    return () => {
      window.removeEventListener("storage", restore);
      window.removeEventListener("hashchange", move);
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 2600);
    return () => clearTimeout(timer);
  }, [msg]);
  function write(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      notify("Browser storage unavailable");
    }
  }
  const c: Context = {
    data,
    cart,
    saved,
    busy,
    notify,
    open: (s) => {
      fail("");
      open(s);
    },
    save: (id) => {
      const items = saved.includes(id)
        ? saved.filter((x) => x !== id)
        : [...saved, id];
      wish(items);
      write("mn-wish", items);
    },
    change: (id, qty) => {
      const v = data.products
        .flatMap((p) => p.variants)
        .find((x) => x.id === id);
      if (qty > 0 && (!v || qty > Math.min(20, v.stock)))
        return notify("Quantity exceeds available stock or limit of 20");
      const items = id ? cart.filter((x) => x.id !== id) : [];
      if (qty) {
        items.push({ id, qty });
        if (!cart.some((x) => x.id === id)) notify("Added to bag");
      }
      bag(items);
      write("mn-bag", items);
    },
    run: async (action, body, done) => {
      wait(true);
      fail("");
      try {
        const out = await request<{ url?: string; id?: string }>(
          "?action=" + action,
          body,
        );
        if (action !== "upload") {
          open("");
          done?.(out);
          if (!out.url) {
            notify("Saved");
            update(await request(""));
          }
        } else done?.(out);
      } catch (e) {
        fail((e as Error).message);
      } finally {
        wait(false);
      }
    },
  };
  const demo = arg === "demo";
  const warning = error && (
    <div className="warn" role="alert">
      {error} <button onClick={() => fail("")}>Dismiss</button>
    </div>
  );
  const page =
    !route || route === "home" ? (
      <Home c={c} />
    ) : route === "product" ? (
      <ProductPage c={c} id={arg} />
    ) : route === "bag" || route === "checkout" ? (
      <Cart c={c} checkout={route === "checkout"} />
    ) : route === "account" ? (
      <Account c={c} />
    ) : ["orders", "seller", "admin"].includes(route) ? (
      <Desk
        c={c}
        view={
          route === "orders" ? "buyer" : route === "seller" ? "seller" : "admin"
        }
        demo={demo}
      />
    ) : (
      <Listing route={route} arg={arg} c={c} />
    );
  return (
    <>
      <div className="strip">
        <div className="wrap between">
          <span className="inline">
            <Truck size={16} />
            Free delivery on all orders
          </span>
          <div className="inline">
            <a href="#seller" className="sell">
              Sell on MarketNest
            </a>
            <button onClick={() => c.open("Explore demos")}>
              <PlayCircle size={15} /> Try demo
            </button>
          </div>
        </div>
      </div>
      <header className="wrap">
        <Logo />
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = fields(e.currentTarget).q.trim();
            location.hash = q ? "search/" + encodeURIComponent(q) : "shop";
          }}
        >
          <Search size={19} />
          <input
            name="q"
            maxLength={90}
            placeholder="Search products, categories and stores"
            aria-label="Search products"
          />
          <button>Search</button>
        </form>
        <div className="tools">
          <button
            aria-label="Account"
            onClick={() => c.open(user ? "My account" : "Sign in")}
          >
            <UserRound />
            <span>{user ? user.name.split(" ")[0] : "Sign in"}</span>
          </button>
          <a aria-label="Wishlist" href="#saved">
            <Heart />
            {!!saved.length && <i>{saved.length}</i>}
          </a>
          <a aria-label="Shopping bag" href="#bag">
            <ShoppingBag />
            <i>{cart.reduce((n, x) => n + x.qty, 0)}</i>
          </a>
        </div>
      </header>
      <nav>
        <div className="wrap">
          <button onClick={() => c.open("Categories")}>
            <Menu size={18} />
            All categories <ChevronDown size={14} />
          </button>
          {categories.map((x) => (
            <a key={x} href={category(x)}>
              {x}
            </a>
          ))}
          <a className="inline deals" href="#deals">
            <Tag size={16} />
            Deals
          </a>
        </div>
      </nav>
      <main key={hash} className="wrap">
        {!menu && warning}
        {page}
      </main>
      <footer>
        <div className="wrap between">
          <Logo />
          <a href="#shop">Shop all</a>
          <a href="#seller">Seller center</a>
          <button onClick={() => c.open("Explore demos")}>Explore demos</button>
          <small>Portfolio store · Test orders only · USD</small>
        </div>
      </footer>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
      {menu && (
        <Modal title={menu} close={() => c.open("")}>
          {warning}
          <div
            className="stack"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) c.open("");
            }}
          >
            {menu === "Categories" ? (
              <>
                {["All products", ...categories].map((x, i) => (
                  <a key={x} href={i ? category(x) : "#shop"}>
                    {x}
                  </a>
                ))}
              </>
            ) : menu === "Explore demos" ? (
              <>
                <p>
                  Explore sample orders and stores. These workspaces are
                  read-only.
                </p>
                <a className="btn" href="#orders/demo">
                  <Box size={17} />
                  Customer orders
                </a>
                <a className="btn" href="#seller/demo">
                  <StoreIcon size={17} />
                  Seller dashboard
                </a>
                <a className="btn" href="#admin/demo">
                  <ShieldCheck size={17} />
                  Admin dashboard
                </a>
              </>
            ) : menu === "My account" ? (
              <>
                <a href="#account">Addresses & profile</a>
                <a href="#orders">My orders</a>
                <a href="#seller">Seller center</a>
                {user?.admin && <a href="#admin">Administration</a>}
                <button
                  className="btn"
                  onClick={() => signOut({ callbackUrl: "/" })}
                >
                  Sign out
                </button>
              </>
            ) : (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const body = fields(e.currentTarget);
                  wait(true);
                  fail("");
                  try {
                    if (menu === "Create account")
                      await request("?action=register", body);
                    const r = await signIn("credentials", {
                      redirect: false,
                      email: body.email,
                      password: body.password,
                    });
                    if (!r?.ok || r.error)
                      throw Error("Check credentials or try again later.");
                    location.reload();
                  } catch (err) {
                    fail((err as Error).message);
                    wait(false);
                  }
                }}
              >
                {menu === "Create account" && (
                  <label>
                    Full name
                    <input name="name" required />
                  </label>
                )}
                <label>
                  Email
                  <input name="email" type="email" required />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={10}
                    placeholder="10 characters minimum"
                  />
                </label>
                <button disabled={busy} className="btn">
                  {menu}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    c.open(menu === "Sign in" ? "Create account" : "Sign in")
                  }
                >
                  {menu === "Sign in" ? "Create account" : "Sign in"}
                </button>
              </form>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
