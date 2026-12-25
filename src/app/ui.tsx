import Image from "next/image";
import { useRef, useEffect } from "react";
import { X, ArrowRight, ArrowLeft, Heart, Plus, Star } from "lucide-react";
import type { Product, Store } from "@/lib/data";
import { price, type Basket } from "@/lib/common";
export type Context = {
  data: Store;
  cart: Basket;
  change: (id: string, qty: number) => void;
  save: (id: string) => void;
  saved: string[];
  open: (s: string) => void;
  run: (
    action: string,
    body: unknown,
    done?: (v: { url?: string; id?: string }) => void,
  ) => Promise<void>;
  busy: boolean;
  notify: (m: string) => void;
};
export function Logo() {
  return (
    <a href="#home" className="logo">
      <svg viewBox="0 0 40 38" width="37" aria-hidden>
        <path
          fill="currentColor"
          d="M1 36V3h7l12 13L32 3h7v33h-8V16L20 28 9 16v20z"
        />
        <path fill="#e6a339" d="m14 4 6 7 6-7z" />
      </svg>
      MarketNest
    </a>
  );
}
export function Photo({
  src,
  alt,
  hero = false,
}: {
  src: string;
  alt: string;
  hero?: boolean;
}) {
  return (
    <Image
      unoptimized
      src={src}
      alt={alt}
      fill
      loading={hero ? "eager" : "lazy"}
      style={{ objectFit: "cover" }}
    />
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="between mb-5">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function fields(f: HTMLFormElement) {
  return Object.fromEntries(new FormData(f)) as Record<string, string>;
}
export async function request<T>(query: string, body?: unknown): Promise<T> {
  const res = await fetch(
    "/api/store" + query,
    body === undefined
      ? { cache: "no-store" }
      : body instanceof FormData
        ? { method: "POST", body }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
  );
  const v = await res.json();
  if (!res.ok) throw Error(v.error || "Please try again");
  return v;
}
export function Back() {
  return (
    <a className="inline muted mb-5" href="#home">
      <ArrowLeft size={16} />
      Back to shop
    </a>
  );
}
export function Title({ text, link }: { text: string; link?: string }) {
  return (
    <div className="between sectionTitle">
      <h2>{text}</h2>
      {link && (
        <a className="inline action" href={link}>
          View all <ArrowRight size={16} />
        </a>
      )}
    </div>
  );
}
export function Amount({ p }: { p: Product }) {
  return (
    <div className="inline">
      <strong>{price(p.price)}</strong>
      {p.original && <del>{price(p.original)}</del>}
    </div>
  );
}
export function Save({ p, c }: { p: Product; c: Context }) {
  const yes = c.saved.includes(p.id);
  return (
    <button
      aria-label={"Save " + p.title}
      aria-pressed={yes}
      className="round save"
      onClick={() => c.save(p.id)}
    >
      <Heart
        size={18}
        color={yes ? "#b83431" : "currentColor"}
        fill={yes ? "#b83431" : "none"}
      />
    </button>
  );
}
export function Cards({ list, c }: { list: Product[]; c: Context }) {
  if (!list.length)
    return (
      <div className="empty">
        No items here yet.{" "}
        <a href="#shop" className="action">
          Explore all products
        </a>
      </div>
    );
  return (
    <div className="cards">
      {list.map((p) => {
        const id = p.variants.find((v) => v.stock > 0)?.id;
        return (
          <article key={p.id}>
            <div className="tile">
              <a href={"#product/" + p.id}>
                <Photo src={p.image} alt={p.title} />
              </a>
              <Save p={p} c={c} />
              {p.original && (
                <span className="sale">
                  −{Math.round(100 - (p.price * 100) / p.original)}%
                </span>
              )}
            </div>
            <div className="between mt-3">
              <a className="muted" href={"#store/" + p.shopId}>
                {p.shop.name}
              </a>
              {p.reviews.length > 0 && (
                <small className="inline">
                  <Star size={13} />
                  {(
                    p.reviews.reduce((s, r) => s + r.rating, 0) /
                    p.reviews.length
                  ).toFixed(1)}
                </small>
              )}
            </div>
            <h3>
              <a href={"#product/" + p.id}>{p.title}</a>
            </h3>
            <div className="between">
              <Amount p={p} />
              <button
                className="round add"
                disabled={!id}
                aria-label={"Add " + p.title}
                onClick={() => {
                  if (p.variants.length > 1) location.hash = "product/" + p.id;
                  else if (id) {
                    c.change(
                      id,
                      (c.cart.find((x) => x.id === id)?.qty || 0) + 1,
                    );
                  }
                }}
              >
                {id ? <Plus size={17} /> : "Out"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
