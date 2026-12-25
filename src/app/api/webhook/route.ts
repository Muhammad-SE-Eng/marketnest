import { stripe, settle } from "@/lib/orders";
export async function POST(req: Request) {
  let event;
  try {
    event = stripe().webhooks.constructEvent(
      await req.text(),
      req.headers.get("stripe-signature") || "",
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  if (
    !event.livemode &&
    (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.expired")
  ) {
    const s = event.data.object,
      id = s.metadata?.orderId;
    if (id && event.type === "checkout.session.expired")
      await settle(id, false);
    else if (
      id &&
      s.payment_status === "paid" &&
      s.currency === "usd" &&
      s.amount_total
    )
      await settle(id, true, s.amount_total);
  }
  return Response.json({ received: true });
}
