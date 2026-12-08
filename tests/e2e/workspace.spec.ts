import { test, expect, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
const origin = "http://127.0.0.1:3100";
async function labelPositions(page: Page) {
  return page.locator(".cg-graph-label").evaluateAll(async (elements) => {
    await Promise.all(
      elements.flatMap((element) =>
        element
          .getAnimations()
          .map((animation) => animation.finished.catch(() => {})),
      ),
    );
    return elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { id: element.getAttribute("data-node-id"), x: rect.x, y: rect.y };
    });
  });
}
async function account(page: Page) {
  const email = "workspace-" + randomBytes(6).toString("hex") + "@example.test";
  const send = await page.request.post("/api/account/send", {
    headers: { Origin: origin },
    data: { email, mode: "signup" },
  });
  expect(send.ok(), await send.text()).toBeTruthy();
  let otp = "";
  await expect
    .poll(async () => {
      otp = (
        await (
          await page.request.get("http://127.0.0.1:3101/otp?email=" + email)
        ).json()
      ).otp;
      return otp;
    })
    .toMatch(/^\d{6}$/);
  const complete = await page.request.post("/api/account/complete", {
    headers: { Origin: origin },
    data: { email, otp, password: "workspace-password-123" },
  });
  expect(complete.ok(), await complete.text()).toBeTruthy();
  let login = await page.request.post("/api/auth/sign-in/email", {
    headers: { Origin: origin },
    data: { email, password: "workspace-password-123" },
  });
  if (login.status() === 429) {
    await page.waitForTimeout(
      (Math.min(
        60,
        Math.max(11, Number(login.headers()["retry-after"]) || 11),
      ) +
        1) *
        1000,
    );
    login = await page.request.post("/api/auth/sign-in/email", {
      headers: { Origin: origin },
      data: { email, password: "workspace-password-123" },
    });
  }
  expect(login.ok(), await login.text()).toBeTruthy();
  return email;
}
async function populate(page: Page) {
  await account(page);
  await page.request.patch("/api/profile", {
    headers: { Origin: origin },
    data: { name: "Workspace Owner" },
  });
  const response = await page.request.post("/api/imports", {
    headers: { Origin: origin },
    data: {
      provider: "manual",
      notes: Array.from({ length: 18 }, (_, i) => ({
        text:
          "Workspace fact " +
          i +
          ": " +
          "Useful context for a real isolated interface test. ".repeat(4),
        kind: "note",
        scope: i < 9 ? "me" : "personal/project-x",
      })),
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const draft = await response.json();
  const saved = await page.request.post("/api/imports/" + draft.id, {
    headers: { Origin: origin },
    data: { action: "commit", revision: draft.revision },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
}
test("unified navigation, initial graph fit, camera restoration, settings dismissal, and themes", async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.append(style);
    });
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error("Browser error:", error.message);
  });
  await page.addInitScript(() => {
    if (!localStorage.getItem("cg-theme"))
      localStorage.setItem("cg-theme", "dark");
  });
  await populate(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard?view=graph");
  await expect(
    page.getByRole("button", { name: "Account menu" }),
  ).toContainText("Workspace Owner");
  await expect(
    page
      .getByRole("navigation", { name: "Workspace" })
      .getByRole("link", { name: "Graph", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const graph = page.getByTestId("context-graph");
  await expect(graph).toHaveAttribute("data-framed", "true");
  await expect(graph).toHaveAttribute("data-settled", "true");
  await expect(
    page.getByRole("button", { name: "Fit graph", exact: true }),
  ).toHaveCount(1);
  const frame = await graph.boundingBox();
  expect(frame?.width).toBeGreaterThan(600);
  const labels = await page.locator(".cg-graph-label").evaluateAll((elements) =>
    elements.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
  expect(labels.length).toBeGreaterThan(1);
  expect(
    labels.every(
      (r) =>
        r.x >= frame!.x - 1 &&
        r.y >= frame!.y - 1 &&
        r.x + r.w <= frame!.x + frame!.width + 1 &&
        r.y + r.h <= frame!.y + frame!.height + 1,
    ),
  ).toBeTruthy();
  await page.screenshot({ path: "output/playwright/workspace-graph-dark.png" });
  const zoomLabel = page.locator('.cg-graph-label[data-tier="root"]');
  await expect(zoomLabel).toHaveCount(1);
  const unzoomed = await zoomLabel.getAttribute("style");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(() => zoomLabel.getAttribute("style")).not.toBe(unzoomed);
  const before = await labelPositions(page);
  expect(before.length).toBeGreaterThan(1);
  expect(before.every((label) => label.id)).toBeTruthy();
  expect(new Set(before.map((label) => label.id)).size).toBe(before.length);
  await page.getByRole("link", { name: "Notes", exact: true }).click();
  const scroll = page.getByTestId("notes-scroll");
  await expect(scroll, "URL after choosing Notes: " + page.url()).toBeVisible();
  await scroll.evaluate((e) => {
    e.scrollTop = 400;
    e.dispatchEvent(new Event("scroll"));
  });
  await page.getByRole("link", { name: "Connections", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your connected tools" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Connect your first AI tool" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator(".cg-connections-heading h2")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Account", exact: true }),
  ).toHaveAttribute("aria-busy", "false");
  await page.getByLabel("Display name", { exact: true }).fill("Unsaved name");
  await page
    .getByRole("button", { name: "Close settings", exact: true })
    .click();
  await expect(
    page.getByRole("alertdialog", { name: "Discard profile changes?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Display name", { exact: true })).toHaveValue(
    "Unsaved name",
  );
  await page.evaluate(() => history.back());
  await expect(
    page.getByRole("alertdialog", { name: "Discard profile changes?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/connect$/);
  await page.getByRole("link", { name: "Notes", exact: true }).click();
  await expect
    .poll(() => page.getByTestId("notes-scroll").evaluate((e) => e.scrollTop))
    .toBeGreaterThan(300);
  await page.getByTestId("notes-scroll").getByRole("button").first().click();
  await expect(
    page.getByRole("complementary", { name: "Saved note details" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("notes-scroll")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("complementary", { name: "Saved note details" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close note details" }).click();
  // Reads may return the same nodes in a different order. View restoration
  // must follow their identities rather than their position in that response.
  await page.route("**/api/context", async (route) => {
    const response = await route.fetch();
    const context = await response.json();
    await route.fulfill({
      response,
      json: { ...context, nodes: [...context.nodes].reverse() },
    });
  });
  const heading = page.getByTestId("notes-scroll").getByRole("heading").first();
  const originalHeading = await heading.innerText();
  await page
    .getByRole("button", { name: "Refresh context", exact: true })
    .click();
  await expect(heading).not.toHaveText(originalHeading);
  await page.getByRole("link", { name: "Graph", exact: true }).click();
  await expect(graph).toHaveAttribute("data-settled", "true");
  await expect
    .poll(async () => {
      const restored = await labelPositions(page);
      return Math.max(
        ...before.map((label) => {
          const current = restored.find((next) => next.id === label.id);
          return current
            ? Math.max(
                Math.abs(current.x - label.x),
                Math.abs(current.y - label.y),
              )
            : Infinity;
        }),
      );
    })
    .toBeLessThan(2);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.goForward();
  await expect(dialog).toBeVisible();
  await page
    .getByLabel("Display name", { exact: true })
    .fill("Updated Workspace Owner");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Profile saved.");
  await page
    .getByRole("button", { name: "Close settings", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("Display name", { exact: true })).toHaveValue(
    "Updated Workspace Owner",
  );
  await page
    .getByRole("button", { name: "Close settings", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Switch to light mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
  );
  await page.screenshot({
    path: "output/playwright/workspace-graph-light.png",
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.screenshot({
    path: "output/playwright/workspace-settings-light.png",
  });
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("complementary", { name: "Application navigation" }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/playwright/workspace-sidebar-mobile.png",
  });
  await page.keyboard.press("Escape");
  await page.goto("/settings#capture");
  await expect(
    page.getByRole("region", { name: "Context capture", exact: true }),
  ).toHaveAttribute("aria-busy", "false");
  await expect(dialog).toBeVisible();
  await page.screenshot({
    path: "output/playwright/workspace-settings-mobile.png",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole("button", { name: "Switch to dark mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: undefined,
    });
  });
  await page
    .getByRole("button", { name: "Switch to light mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
  );
  expect(errors).toEqual([]);
});
test("first-time setup stays focused; empty consented accounts get connection management", async ({
  page,
}) => {
  await account(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/connect/);
  await expect(page.getByRole("navigation", { name: "Workspace" })).toHaveCount(
    0,
  );
  await expect(page.locator("canvas")).toHaveCount(0);
  const consent = await page.request.patch("/api/setup/status", {
    headers: { Origin: origin },
    data: { captureEnabled: true },
  });
  expect(consent.ok(), await consent.text()).toBeTruthy();
  await page.goto("/connect");
  await expect(
    page.getByRole("navigation", { name: "Workspace" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your connected tools" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Connect an AI", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("link", { name: "All connections", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".cg-app-topbar")).toHaveCount(1);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("link", { name: "All connections" }).click();
  await page.screenshot({
    path: "output/playwright/workspace-connections-empty.png",
  });
});
