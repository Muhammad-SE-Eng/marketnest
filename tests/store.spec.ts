import { test, expect } from "@playwright/test";
test("customer checkout", async ({ page: p }) => {
  await p.goto("/");
  await p.locator('[aria-label="Account"]').click();
  await p.getByText("Create account", { exact: true }).click();
  await p.fill("[name=name]", "Robin Stone");
  await p.fill("[name=email]", crypto.randomUUID() + "@example.org");
  await p.fill("[name=password]", crypto.randomUUID());
  await p.click("form button.btn");
  await expect(p.locator('[aria-label="Account"]')).toContainText("Robin");
  const denied = await p.request.post("/api/store?action=shop", {
    headers: { Origin: new URL(p.url()).origin },
    data: { id: "s0", status: "Approved", commission: 10 },
  });
  expect(denied.status()).toBe(403);
  for (const id of ["p00", "p01"]) {
    await p.goto("/#product/" + id);
    await p.getByText("Add to bag", { exact: true }).click();
  }
  await expect(p.locator('[aria-label="Shopping bag"]')).toContainText("2");
  await p.goto("/#checkout");
  await p.fill("[name=code]", "CEDAR10");
  await p.getByText("Apply", { exact: true }).click();
  await expect(p.locator("main")).toContainText("CEDAR10 ×");
  await p.fill("[name=address]", "12 Fiction Road, Test City, 10001 US");
  await p.getByText("Place order", { exact: true }).click();
  await expect(p.locator("main")).toContainText("Order #");
  await expect(p.locator("main")).toContainText("Marigold");
});
for (const role of ["seller", "admin", "orders"])
  test(role + " preview", async ({ page }) => {
    await page.goto("/#" + role + "/demo");
    await expect(page.locator("main")).toContainText("Read-only demo");
  });
