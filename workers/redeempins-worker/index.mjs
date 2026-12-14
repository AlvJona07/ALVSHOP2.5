import crypto from "node:crypto";
import { chromium } from "playwright";

const APP_URL = (process.env.ALVSHOP_URL || "https://prueba-alvshop2-5.vercel.app").replace(/\/$/, "");
const WORKER_SECRET = process.env.PIN_WORKER_SECRET || process.env.API_ENCRYPTION_SECRET || "";
const POLL_MS = Number(process.env.POLL_INTERVAL_MS || 15000);
const REDEEM_URL = "https://redeempins.com/";

if (!WORKER_SECRET) {
  console.error("[redeempins-worker] Falta PIN_WORKER_SECRET o API_ENCRYPTION_SECRET.");
  process.exit(1);
}

async function signedPost(path, payload) {
  const rawBody = JSON.stringify(payload);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto
    .createHmac("sha256", WORKER_SECRET)
    .update(`${ts}.${rawBody}`)
    .digest("hex");

  const res = await fetch(`${APP_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Timestamp": ts,
      "X-Worker-Signature": sig,
    },
    body: rawBody,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function redeemSinglePin(browser, item) {
  const context = await browser.newContext({ locale: "es-ES" });
  const page = await context.newPage();

  try {
    await page.goto(REDEEM_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(1500);

    // Regla estricta: si existe CAPTCHA / Turnstile, detener y reportar manual_required
    const hasCaptcha = await page.evaluate(() => {
      const html = document.body?.innerHTML?.toLowerCase() || "";
      return (
        html.includes("cf-turnstile") ||
        html.includes("g-recaptcha") ||
        html.includes("h-captcha") ||
        Boolean(document.querySelector('iframe[src*="turnstile"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"]'))
      );
    });

    if (hasCaptcha) {
      return {
        status: "manual_required",
        rawMessage: "CAPTCHA detectado en redeempins.com; requiere canje manual.",
      };
    }

    // Localizar inputs de PIN y Player ID por atributos comunes
    const pinInput = page.locator(
      'input[name*="pin" i], input[id*="pin" i], input[placeholder*="pin" i], input[placeholder*="código" i]'
    ).first();
    const playerInput = page.locator(
      'input[name*="player" i], input[name*="uid" i], input[id*="player" i], input[placeholder*="id" i], input[placeholder*="jugador" i]'
    ).first();

    if ((await pinInput.count()) === 0 || (await playerInput.count()) === 0) {
      return {
        status: "failed",
        rawMessage: "No se encontraron los campos de PIN o ID de jugador en redeempins.com.",
      };
    }

    await pinInput.fill(item.pin);
    await playerInput.fill(item.player_id);

    const submitBtn = page.locator(
      'button[type="submit"], button:has-text("Canjear"), button:has-text("Redeem"), input[type="submit"]'
    ).first();
    await submitBtn.click();
    await page.waitForTimeout(4000);

    const bodyText = (await page.locator("body").innerText()).trim();
    const low = bodyText.toLowerCase();

    if (/éxito|exitos|canjeado|success|redeemed|acreditad|completad/.test(low)) {
      return { status: "redeemed", rawMessage: bodyText.slice(0, 300) };
    }
    if (/captcha|turnstile|recaptcha|robot/.test(low)) {
      return { status: "manual_required", rawMessage: bodyText.slice(0, 300) };
    }
    return { status: "failed", rawMessage: bodyText.slice(0, 300) || "Respuesta no reconocida" };
  } catch (err) {
    return {
      status: "failed",
      rawMessage: err instanceof Error ? err.message : "Error de red en Playwright",
    };
  } finally {
    await context.close();
  }
}

async function runLoop() {
  console.log(`[redeempins-worker] Iniciado contra ${APP_URL} cada ${POLL_MS}ms`);
  const browser = await chromium.launch({ headless: true });

  const tick = async () => {
    try {
      const claim = await signedPost("/api/internal/pins/claim", { limit: 3 });
      if (claim.paused || !claim.pins?.length) return;

      for (const item of claim.pins) {
        console.log(`[redeempins-worker] Procesando ${item.order_code} -> ID ${item.player_id}`);
        const result = await redeemSinglePin(browser, item);
        await signedPost("/api/internal/pins/report", {
          pinId: item.id,
          status: result.status,
          rawMessage: result.rawMessage,
        });
        console.log(`[redeempins-worker] Reportado ${item.order_code}: ${result.status}`);
      }
    } catch (err) {
      console.error("[redeempins-worker] Error en ciclo:", err instanceof Error ? err.message : err);
    }
  };

  await tick();
  setInterval(tick, POLL_MS);
}

runLoop();
