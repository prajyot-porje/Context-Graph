import { expect, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { browserFixtureOrigin as origin } from "../browser-fixture";
export { origin };
export async function account(page: Page) {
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
export async function populate(page: Page) {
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
