import { test, expect } from "@playwright/test";
import { appendFile } from "node:fs/promises";
import { populate } from "./workspace-fixtures";

test("slow reads show skeletons and navigation feedback; history restores the workspace", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.addInitScript(() => localStorage.setItem("cg-theme", "dark"));
  await populate(page);
  let contextBlocked = true,
    connectionsBlocked = true,
    settingsBlocked = true;
  let contextReady!: () => void,
    connectionsReady!: () => void,
    settingsReady!: () => void;
  const contextGate = new Promise<void>((resolve) => {
    contextReady = resolve;
  });
  const connectionsGate = new Promise<void>((resolve) => {
    connectionsReady = resolve;
  });
  const settingsGate = new Promise<void>((resolve) => {
    settingsReady = resolve;
  });
  await page.route("**/api/context", async (route) => {
    if (contextBlocked) await contextGate;
    await route.continue();
  });
  await page.route("**/connect?*", async (route) => {
    if (connectionsBlocked && route.request().headers().rsc)
      await connectionsGate;
    await route.continue();
  });
  await page.route("**/api/setup/status", async (route) => {
    if (settingsBlocked && new URL(page.url()).pathname === "/settings")
      await settingsGate;
    await route.continue();
  });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard?view=graph");
    await expect(
      page.getByRole("status", { name: "Loading graph", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Workspace" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Your context starts here" }),
    ).toHaveCount(0);
    await page.screenshot({
      path: ".test-output/navigation-graph-skeleton.png",
    });
    contextBlocked = false;
    contextReady();
    await expect(page.getByTestId("context-graph")).toHaveAttribute(
      "data-settled",
      "true",
    );
    await page.getByRole("link", { name: "Connections", exact: true }).click();
    await expect(page.locator("[data-navigation-pending]")).toBeVisible();
    await page.screenshot({ path: ".test-output/navigation-pending.png" });
    connectionsBlocked = false;
    connectionsReady();
    await expect(
      page.getByRole("heading", { name: "Your connected tools" }),
    ).toBeVisible();
    await expect(page.locator("[data-navigation-pending]")).toHaveCount(0);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(page.getByTestId("settings-loading")).toBeVisible();
    await expect(page.getByLabel("Display name", { exact: true })).toBeHidden();
    await page.screenshot({
      path: ".test-output/navigation-settings-skeleton.png",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: ".test-output/navigation-settings-mobile.png",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .getByRole("button", { name: "Close settings", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Your connected tools" }),
    ).toBeVisible();
    settingsBlocked = false;
    settingsReady();
    await expect(
      page.getByRole("dialog", { name: "Settings", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(
      page.getByLabel("Display name", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close settings", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Your connected tools" }),
    ).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    const start = Date.now();
    await page.goBack();
    await expect(page.getByTestId("context-graph")).toHaveAttribute(
      "data-settled",
      "true",
    );
    const graphReturnMs = Date.now() - start;
    console.info("Graph return:", graphReturnMs, "ms");
    await appendFile(
      ".test-output/navigation-metrics.jsonl",
      JSON.stringify({ graphReturnMs }) + "\n",
    );
    await page.goForward();
    await expect(
      page.getByRole("heading", { name: "Your connected tools" }),
    ).toBeVisible();
  } finally {
    contextReady();
    connectionsReady();
    settingsReady();
  }
});

test("theme reveal actually animates, stays responsive, and finishes without the frame timeout", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.addInitScript(() => localStorage.setItem("cg-theme", "dark"));
  await populate(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/dashboard?view=graph");
  await expect(page.getByTestId("context-graph")).toHaveAttribute(
    "data-settled",
    "true",
  );
  await page.screenshot({ path: ".test-output/navigation-theme-dark.png" });
  const positions = () =>
    page.locator(".cg-graph-label").evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          id: element.getAttribute("data-node-id"),
          x: rect.x,
          y: rect.y,
        };
      }),
    );
  const beforeTheme = await positions();
  await page
    .getByRole("button", { name: "Switch to light mode", exact: true })
    .click();
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some((a) => a.id === "cg-theme-reveal" && a.playState === "running"),
  );
  const keyframes = await page.evaluate(() => {
    const animation = document
      .getAnimations()
      .find((a) => a.id === "cg-theme-reveal")!;
    animation.pause();
    animation.currentTime = 160;
    const effect = animation.effect as KeyframeEffect;
    return {
      duration: effect.getTiming().duration,
      frames: effect.getKeyframes().map((f) => f.clipPath),
    };
  });
  expect(keyframes.duration).toBe(400);
  expect(keyframes.frames[0]).toContain("circle(0%");
  expect(keyframes.frames[1]).not.toBe(keyframes.frames[0]);
  await page.screenshot({
    path: ".test-output/navigation-theme-mid-reveal.png",
  });
  await page.evaluate(() =>
    document
      .getAnimations()
      .find((a) => a.id === "cg-theme-reveal")
      ?.play(),
  );
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
  );
  await page.screenshot({ path: ".test-output/navigation-theme-light.png" });
  await expect
    .poll(async () => {
      const after = await positions();
      return Math.max(
        ...beforeTheme.map((node) => {
          const same = after.find((next) => next.id === node.id);
          return same
            ? Math.max(Math.abs(same.x - node.x), Math.abs(same.y - node.y))
            : Infinity;
        }),
      );
    })
    .toBeLessThan(2);
  const started = Date.now();
  await page
    .getByRole("button", { name: "Switch to dark mode", exact: true })
    .click();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
    { timeout: 2000 },
  );
  const themeMs = Date.now() - started;
  expect(themeMs).toBeLessThan(2000);
  await appendFile(
    ".test-output/navigation-metrics.jsonl",
    JSON.stringify({ themeMs }) + "\n",
  );
  await page
    .getByRole("button", { name: "Switch to light mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page
    .getByRole("button", { name: "Switch to dark mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-cg-theme-transition",
    { timeout: 2000 },
  );
  expect(errors).toEqual([]);
});
