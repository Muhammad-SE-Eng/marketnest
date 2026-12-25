export const categories = [
  "Home & Living",
  "Electronics",
  "Footwear",
  "Beauty",
  "Bags",
  "Watches",
  "Sports",
  "Pantry",
];
export const covers = ["04", "07", "31", "16", "13", "09", "12", "39"];
export const stages = ["Placed", "Processing", "Shipped", "Delivered"] as const;
export const price = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
export function totals(subtotal: number, discount: number, commission: number) {
  const amount = subtotal - Math.round((subtotal * discount) / 100);
  return { amount, fee: Math.round((amount * commission) / 100) };
}
export type Basket = { id: string; qty: number }[];
export type View = "buyer" | "seller" | "admin";
