/**
 * Full journey in real Chromium with a virtual passkey device.
 *   npm run build && npm run test:e2e
 * Set E2E_SHOTS=<folder> to also save screenshots, and E2E_BROWSER=<path> to
 * use an installed Chrome instead of the one Playwright downloads.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { chromium, type Page } from "playwright";

const ORIGIN = "http://localhost:3100";
const SECRET = "plum-otter-velvet-41";
const RULE = "ADD(DATE, 7) + USER_CONSTANT + ADD(MINUTE, 23) + HOUR";
const ZONE = "Asia/Kolkata";
const shots = process.env.E2E_SHOTS;

assert(!(await fetch(ORIGIN).then(() => true, () => false)), "port 3100 is already in use");
await rm(".data/uvas", { recursive: true, force: true });
const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", "3100"], {
  env: { ...process.env, DATABASE_URL: "", UVAS_EMBEDDED_DB: "1", UVAS_ORIGIN: ORIGIN, UVAS_PEPPER: "e2e-pepper-".repeat(4) },
  stdio: ["ignore", "ignore", "inherit"],
});
for (let i = 0; ; i++) {
  if (await fetch(ORIGIN).then((r) => r.ok, () => false)) break;
  assert(i < 60, "server did not start");
  await new Promise((r) => setTimeout(r, 500));
}

/** Works the password out independently of the app's own code. */
function codeNow(): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  return `${Number(parts.day) + 7}${SECRET}${Number(parts.minute) + 23}${parts.hour}`;
}
const nextMinute = () => new Promise((r) => setTimeout(r, 60_500 - (Date.now() % 60_000)));

const browser = await chromium.launch({ executablePath: process.env.E2E_BROWSER }).catch((error) => {
  server.kill();
  throw error;
});
const problems: string[] = [];
try {
  const context = await browser.newContext({ timezoneId: ZONE, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("status of 401")) problems.push(message.text());
  });
  const shot = async (target: Page, name: string) => {
    if (!shots) return;
    await target.evaluate(() => window.scrollTo(0, 0));
    await target.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  };
  const step = (name: string) => console.log(`ok  ${name}`);

  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  await page.goto(ORIGIN);
  await shot(page, "home");
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Asha Rao");
  await page.getByLabel("Username").fill("asha");
  await page.getByLabel("Pattern rule").fill(RULE);
  await page.getByLabel("Secret part").fill(SECRET);
  await page.getByRole("button", { name: "Show secret" }).click();
  assert.equal(await page.getByTestId("live-code").innerText(), codeNow());
  await page.getByLabel("Practice").fill(codeNow());
  await shot(page, "signup");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/account");
  await page.getByText("relies on the variable password alone").waitFor();
  step("sign up with a variable password");

  await page.getByRole("button", { name: "Add a passkey" }).click();
  await page.getByTestId("recovery-codes").waitFor();
  const codes = await page.getByTestId("recovery-codes").locator("li").allInnerTexts();
  assert.equal(codes.length, 10);
  await page.getByRole("button", { name: "I saved them" }).click();
  await page.getByText("Signing in needs your variable password and one of these.").waitFor();
  await shot(page, "account");
  step("add a passkey and get recovery codes");

  const signOut = async () => {
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/login");
  };
  const enterCode = async (code: string) => {
    await page.getByLabel("Username").fill("asha");
    await page.getByLabel("Variable password for this minute").fill(code);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  };

  await signOut();
  await nextMinute();
  const used = codeNow();
  await enterCode(used);
  await page.getByRole("heading", { name: "Now your passkey" }).waitFor();
  await shot(page, "second-step");
  await page.getByRole("button", { name: "Continue with passkey" }).click();
  await page.waitForURL("**/account");
  await page.getByText("Variable password + passkey").waitFor();
  step("sign in with variable password, then passkey");

  await signOut();
  await enterCode(used);
  await page.getByRole("alert").filter({ hasText: "already used" }).waitFor();
  step("the same code is refused the second time");

  await page.getByRole("button", { name: "Use only a passkey" }).click();
  await page.waitForURL("**/account");
  step("sign in with only a passkey");

  await page.goto(`${ORIGIN}/demo`);
  await shot(page, "demo");
  await page.getByRole("button", { name: "Sign in with UVAS" }).click();
  await page.getByRole("heading", { name: /Sign in to Maple Careers/ }).waitFor();
  await shot(page, "consent");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Welcome, Asha Rao" }).waitFor();
  await page.getByText("You signed in with a passkey").waitFor();
  assert.equal(page.url(), `${ORIGIN}/demo`, "the code must not stay in the address bar");
  await shot(page, "demo-signed-in");
  step("sign in to another website with UVAS");

  await page.goto(`${ORIGIN}/account`);
  await page.getByText("Maple Careers (demo)").waitFor();
  await signOut();
  await page.goto(`${ORIGIN}/demo`);
  await page.getByRole("button", { name: "Sign in with UVAS" }).click();
  await page.waitForURL("**/login");
  await page.getByRole("button", { name: "Use only a passkey" }).click();
  await page.getByRole("heading", { name: "Welcome, Asha Rao" }).waitFor();
  step("signed out: the website sends you to sign in and gets you back");

  await page.goto(`${ORIGIN}/developers`);
  await page.getByLabel("App name").fill("My Shop");
  await page.getByLabel("Return addresses").fill("https://shop.example/callback");
  await page.getByRole("button", { name: "Register" }).click();
  await page.getByRole("heading", { name: "My Shop" }).waitFor();
  await shot(page, "developers");
  await page.goto(`${ORIGIN}/account`);
  step("register an app");

  await signOut();
  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  await nextMinute();
  await enterCode(codeNow());
  await page.getByRole("button", { name: /Lost your device/ }).click();
  await page.getByLabel("Recovery code").fill(codes[3]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/account");
  await page.getByText("9 unused codes left.").waitFor();
  step("lose the device and sign in with a recovery code");

  await page.goto(`${ORIGIN}/lab`);
  await page.getByTestId("lab-results").waitFor();
  await shot(page, "lab");
  await page.getByRole("button", { name: "Mental maths" }).click();
  await page.waitForTimeout(500);
  await shot(page, "lab-maths");
  for (const route of ["learn", "studio", "simulator", "patterns", "architecture"]) {
    await page.goto(`${ORIGIN}/${route}`);
    await page.waitForLoadState("networkidle");
    await shot(page, route);
  }
  step("attack lab and Phase 1 pages load");

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["", "signup", "login", "account", "lab", "learn", "demo", "developers"]) {
    await page.goto(`${ORIGIN}/${route}`);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 0, `/${route} is ${overflow}px too wide on a phone`);
    await shot(page, `phone-${route || "home"}`);
  }
  step("no sideways scrolling on a phone");

  await page.goto(`${ORIGIN}/learn`);
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("You're in").waitFor();
  await page.goto(`${ORIGIN}/account`);
  await page.getByLabel(/To delete your account/).fill("asha");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL(`${ORIGIN}/`);
  await page.goto(`${ORIGIN}/account`);
  await page.waitForURL("**/login");
  step("delete the account");

  assert.deepEqual(problems, []);
  step("no browser errors");
} finally {
  await browser.close();
  server.kill();
}
