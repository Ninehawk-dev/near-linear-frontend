/**
 * Phase 3 gate: optimistic round-trip, two-context realtime convergence,
 * and warm-reload persistence, against the dev server on :3001.
 */
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

// CHROME_PATH env var wins; otherwise try common per-OS install locations, falling back to the
// original macOS-only path so mac behavior is unchanged if none of these exist.
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((path) => existsSync(path)) ?? CHROME_CANDIDATES[0];

const PORT = process.env.VERIFY_SYNC_PORT ?? "3001";
const URL = `http://localhost:${PORT}/dev/data`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// docs/IMPLEMENTATION_PLAN.md Phase 6: when set, this gate runs against the REAL backend
// (NEXT_PUBLIC_SYNC_TRANSPORT=http pointed at it) instead of the dev-only local mock, which has
// no auth at all. The mock-testing path (this var unset) is completely unchanged.
const BACKEND_ORIGIN = process.env.VERIFY_SYNC_BACKEND;
const DEMO_WORKSPACE_SLUG = process.env.VERIFY_SYNC_WORKSPACE_SLUG ?? "synquic-labs";

/** Signs up a disposable test user directly against the backend and returns its session cookies. */
async function bootstrapBackendSession() {
  const email = `verify-sync-${Date.now()}@example.test`;
  const res = await fetch(`${BACKEND_ORIGIN}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "verify-sync-gate-password" }),
  });
  if (!res.ok) {
    throw new Error(`backend signup failed: HTTP ${res.status} — ${await res.text()}`);
  }
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const cookies = setCookies.map((line) => {
    const [pair, ...attrs] = line.split(";");
    const [name, ...valueParts] = pair.split("=");
    const pathAttr = attrs.find((a) => a.trim().toLowerCase().startsWith("path="));
    return {
      name: name.trim(),
      value: valueParts.join("=").trim(),
      domain: "localhost",
      path: pathAttr ? pathAttr.split("=")[1].trim() : "/",
      httpOnly: true,
    };
  });
  if (cookies.length === 0) {
    throw new Error("backend signup returned no Set-Cookie headers");
  }
  return { email, cookies };
}

/** Makes a fresh puppeteer context behave like an already-logged-in, already-onboarded browser. */
async function primeContext(ctx, cookies) {
  if (cookies) await ctx.setCookie(...cookies);
  const page = await ctx.newPage();
  // Runs before any page script on every subsequent navigation in this page — the app reads
  // `localStorage.linearWorkspace` synchronously on first render (src/lib/workspace/active.ts).
  await page.evaluateOnNewDocument((slug) => {
    window.localStorage.setItem("linearWorkspace", JSON.stringify(slug));
  }, DEMO_WORKSPACE_SLUG);
  return page;
}

const grab = async (page) => {
  const text = await page.evaluate(() => document.body.innerText);
  const status = text.match(/status:\s*(\w+)/)?.[1];
  const lastSyncId = Number(text.match(/lastSyncId:\s*(\d+)/)?.[1] ?? -1);
  const pending = Number(text.match(/pending:\s*(\d+)/)?.[1] ?? -1);
  const title = text.match(/title:\s*([^·]+)·/)?.[1]?.trim();
  const priority = Number(text.match(/priority:\s*(\d+)/)?.[1] ?? -1);
  return { status, lastSyncId, pending, title, priority };
};

const waitReady = async (page, label) => {
  for (let i = 0; i < 40; i++) {
    const s = await grab(page);
    if (s.status === "ready") return s;
    await sleep(500);
  }
  throw new Error(`${label}: never reached ready`);
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new" });
try {
  // Two independent contexts (separate IndexedDB), one server.
  const ctxA = await browser.createBrowserContext();
  const ctxB = await browser.createBrowserContext();

  let sessionCookies;
  if (BACKEND_ORIGIN) {
    const { email, cookies } = await bootstrapBackendSession();
    console.log(`Backend session bootstrapped for ${email}`);
    sessionCookies = cookies;
  }

  const a = await primeContext(ctxA, sessionCookies);
  const b = await primeContext(ctxB, sessionCookies);
  await a.goto(URL, { waitUntil: "networkidle2", timeout: 60000 });
  await b.goto(URL, { waitUntil: "networkidle2", timeout: 60000 });
  const a0 = await waitReady(a, "A");
  const b0 = await waitReady(b, "B");
  console.log("A ready:", JSON.stringify(a0));
  console.log("B ready:", JSON.stringify(b0));

  // 1) optimistic mutation in A: click "Toggle priority"
  const before = a0.priority;
  await a.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Toggle priority")
    );
    btn?.click();
  });
  const aInstant = await grab(a); // optimistic apply should be immediate
  console.log("A instant after click:", JSON.stringify(aInstant));

  // 2) convergence: B must receive the delta via SSE
  let bAfter = null;
  for (let i = 0; i < 30; i++) {
    bAfter = await grab(b);
    if (bAfter.priority !== before && bAfter.lastSyncId > b0.lastSyncId) break;
    await sleep(400);
  }
  console.log("B after delta:", JSON.stringify(bAfter));
  const converged = bAfter.priority === aInstant.priority;
  console.log(converged ? "CONVERGED ✓" : "CONVERGED ✗");

  // 3) A's queue drains (ack + delta echo)
  let aSettled = null;
  for (let i = 0; i < 20; i++) {
    aSettled = await grab(a);
    if (aSettled.pending === 0 && aSettled.lastSyncId >= bAfter.lastSyncId) break;
    await sleep(400);
  }
  console.log("A settled:", JSON.stringify(aSettled));

  // 4) warm reload: A reloads — must hydrate from IndexedDB with same state
  await a.reload({ waitUntil: "networkidle2" });
  const aWarm = await waitReady(a, "A warm");
  console.log("A after warm reload:", JSON.stringify(aWarm));
  const warmOk = aWarm.priority === aSettled.priority && aWarm.lastSyncId >= aSettled.lastSyncId;
  console.log(warmOk ? "WARM RELOAD ✓" : "WARM RELOAD ✗");

  const pass = converged && aSettled.pending === 0 && warmOk;
  console.log(pass ? "PHASE 3 GATE: PASS" : "PHASE 3 GATE: FAIL");
  process.exitCode = pass ? 0 : 1;
} finally {
  await browser.close();
}
