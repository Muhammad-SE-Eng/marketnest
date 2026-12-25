import "./store.css";
import { GeistSans } from "geist/font/sans";
export const metadata = {
  title: "MarketNest — Independent stores, one basket",
  description:
    "Shop home, electronics, style and pantry collections from independent stores.",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}
