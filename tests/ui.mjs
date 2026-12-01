import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
const port = 5184;
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_ANON_KEY: "test-anon-key",
    },
    stdio: "pipe",
  },
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let browser;
let unconfiguredServer;
let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      await fetch(`http://127.0.0.1:${port}`);
      break;
    } catch {
      await wait(500);
    }
  }
  console.log("Test server", serverOutput);
  browser = await chromium.launch({ channel: "chromium" });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "manager@example.com",
    aud: "authenticated",
    role: "authenticated",
    created_at: new Date().toISOString(),
  };
  const profile = {
    id: user.id,
    name: "Tomi Ade",
    role: "manager",
    active: true,
    phone: "08012345678",
  };
  const tables = {
    profiles: [
      profile,
      {
        id: "rider-one",
        name: "Ada Rider",
        role: "rider",
        active: true,
        phone: "08023456789",
      },
    ],
    orders: [
      {
        id: "order-001",
        status: "placed",
        payment_method: "cash",
        payment_status: "pending",
        total_kobo: 770000,
        fee_kobo: 120000,
        address: {
          name: "Bola",
          phone: "08033333333",
          address: "12 Admiralty Way",
          lat: 6.44,
          lng: 3.47,
        },
        created_at: new Date().toISOString(),
      },
    ],
    products: [],
    categories: [],
    modifiers: [],
    zones: [],
    riders: [{ id: "rider-one", available: true }],
    rider_locations: [
      {
        rider_id: "rider-one",
        lat: 6.44,
        lng: 3.47,
        accuracy: 12,
        recorded_at: new Date().toISOString(),
      },
    ],
    audit_events: [],
    order_items: [],
    payments: [],
  };
  const commands = [];
  tables.orders.push(
    ...Array.from({ length: 99 }, (_, index) => ({
      ...tables.orders[0],
      id: `closed-${index}`,
      status: "delivered",
      address: { name: `Completed customer ${index}` },
    })),
  );
  tables.orders.push({
    ...tables.orders[0],
    id: "older-open-order",
    address: { name: "Older customer" },
  });
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    let result = {};
    if (url.pathname.includes("/auth/v1/token"))
      result = {
        access_token: "fake-token",
        refresh_token: "refresh",
        expires_in: 3600,
        token_type: "bearer",
        user,
      };
    else if (url.pathname.includes("/auth/v1/user")) result = user;
    else if (url.pathname.includes("/rest/v1/rpc/")) {
      commands.push({
        name: url.pathname.split("/").at(-1),
        args: request.postDataJSON(),
      });
      result = {};
    } else if (url.pathname.includes("/rest/v1/")) {
      const table = url.pathname.split("/").at(-1);
      if (request.method() === "POST") {
        tables[table].push({
          ...request.postDataJSON(),
          id: request.postDataJSON().id ?? "new-record",
        });
        result = [];
      } else if (request.method() === "PATCH" && table === "products") {
        if (url.searchParams.get("stock") !== "eq.25")
          throw new Error("Stock update was missing its concurrency guard.");
        result = [];
      } else
        result =
          table === "profiles" && url.searchParams.has("id")
            ? profile
            : (tables[table] ?? []).slice(
                Number(url.searchParams.get("offset") ?? 0),
                Number(url.searchParams.get("offset") ?? 0) +
                  Number(url.searchParams.get("limit") ?? 100),
              );
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(result),
    });
  });
  await page.goto(`http://127.0.0.1:${port}`);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("example-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Orders", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Bola", { exact: true })).toBeVisible();
  await expect(page.getByText("Older customer", { exact: true })).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "Load more orders", exact: true })
    .click();
  await expect(page.getByText("Older customer", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Prepare", exact: true })
    .first()
    .click();
  await expect
    .poll(() =>
      commands.some(
        (c) =>
          c.name === "transition_order" &&
          c.args.p_order_id === "order-001" &&
          c.args.p_status === "preparing",
      ),
    )
    .toBeTruthy();
  await page.getByRole("button", { name: "Products", exact: true }).click();

  await page.getByRole("button", { name: "Add product", exact: true }).click();
  await page.getByLabel("Product code", { exact: true }).fill("rice");
  await page.getByLabel("Name", { exact: true }).fill("Rice");
  await page.getByLabel("Price in kobo").fill("550000");
  await page.getByLabel("Available units").fill("25");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Rice", { exact: true })).toBeVisible();
  if (
    tables.products[0].price_kobo !== 550000 ||
    tables.products[0].stock !== 25
  )
    throw new Error("Product form did not send integer stock and price.");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Changed Rice");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "changed while you were editing",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Riders", exact: true }).click();
  await page.getByRole("button", { name: "View on map", exact: true }).click();
  await expect(
    page.getByTitle("Ada Rider latest rider location"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await mkdir("test-results", { recursive: true });
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  profile.role = "customer";
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Company access required" }),
  ).toBeVisible();
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (!key.endsWith("-auth-token")) continue;
      const session = JSON.parse(localStorage.getItem(key));
      session.user.invited_at = new Date().toISOString();
      session.user.user_metadata = {};
      localStorage.setItem(key, JSON.stringify(session));
    }
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Set your password" }),
  ).toBeVisible();
  await page
    .getByLabel("New password", { exact: true })
    .fill("long-password-123");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("different-password");
  await page
    .getByRole("button", { name: "Save password", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(
    "Both passwords must match.",
  );
  unconfiguredServer = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5185"],
    {
      env: {
        ...process.env,
        VITE_SUPABASE_URL: "",
        VITE_SUPABASE_ANON_KEY: "",
      },
      stdio: "ignore",
    },
  );
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      await fetch("http://127.0.0.1:5185");
      break;
    } catch {
      await wait(500);
    }
  }
  await page.goto("http://127.0.0.1:5185");
  await expect(
    page.getByRole("heading", { name: "Connect your workspace" }),
  ).toBeVisible();
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Dashboard auth, role restriction, missing configuration, order transition, product creation, rider map, and mobile rendering passed with mocked transport.",
  );
} catch (error) {
  console.error(error);
  throw error;
} finally {
  await browser?.close();
  server.kill();
  unconfiguredServer?.kill();
}
