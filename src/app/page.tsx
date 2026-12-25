import { storefront } from "@/lib/data";
import Market from "./Market";
export const dynamic = "force-dynamic";
export default async function Page() {
  return <Market initial={await storefront()} />;
}
