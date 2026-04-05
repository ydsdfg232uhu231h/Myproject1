/**
 * Price Comparison Server — Amazon vs Flipkart
 *
 * SETUP:
 *   npm install express cors puppeteer-extra puppeteer-extra-plugin-stealth
 *
 * RUN:
 *   node server.js
 *
 * KEY FIXES:
 *   - Each site gets its OWN browser instance (no sharing)
 *   - Scrapers run SEQUENTIALLY not in parallel (prevents both failing)
 *   - Human-like delays between actions
 *   - Amazon: uses domcontentloaded + waits for selector
 *   - Flipkart: class-name-independent DOM parsing (₹ symbol + link structure)
 *   - Debug endpoint: GET /api/debug?q=iphone+15&site=amazon|flipkart
 */

const express = require("express");
const cors    = require("cors");
const puppeteer     = require("puppeteer-extra");
const StealthPlugin = require("puppeteer-extra-plugin-stealth");

puppeteer.use(StealthPlugin());

const app = express();
app.use(cors());
app.use(express.json());

// ─── Cache (10 min) ───────────────────────────────────────────────────────────
const cache    = new Map();
const CACHE_TTL = 10 * 60 * 1000;

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.timestamp > CACHE_TTL) { cache.delete(key); return null; }
  return hit.data;
}
function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

// ─── Delay helper ─────────────────────────────────────────────────────────────
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Launch a fresh isolated browser for each scrape ────────────────────────
async function launchBrowser() {
  return puppeteer.launch({
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--disable-infobars",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-zygote",
      "--window-size=1440,900",
    ],
    defaultViewport: { width: 1440, height: 900 },
  });
}

// ─── Common page setup ────────────────────────────────────────────────────────
async function setupPage(page) {
  // Randomize user agent slightly so each request looks different
  const chromeVer = 120 + Math.floor(Math.random() * 6); // 120–125
  await page.setUserAgent(
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ` +
    `(KHTML, like Gecko) Chrome/${chromeVer}.0.0.0 Safari/537.36`
  );
  await page.setExtraHTTPHeaders({
    "Accept-Language"  : "en-IN,en;q=0.9,hi;q=0.8",
    "Accept"           : "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Encoding"  : "gzip, deflate, br",
    "Cache-Control"    : "no-cache",
    "sec-fetch-dest"   : "document",
    "sec-fetch-mode"   : "navigate",
    "sec-fetch-site"   : "none",
    "sec-fetch-user"   : "?1",
    "upgrade-insecure-requests": "1",
  });

  // Remove webdriver flag
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    Object.defineProperty(navigator, "plugins",   { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, "languages", { get: () => ["en-IN", "en"] });
    window.chrome = { runtime: {} };
  });
}

// ─── AMAZON SCRAPER ───────────────────────────────────────────────────────────
async function scrapeAmazon(query) {
  const cacheKey = `amz:${query}`;
  const cached   = getCached(cacheKey);
  if (cached) { console.log("📦 Amazon cache hit"); return cached; }

  const browser = await launchBrowser();
  const page    = await browser.newPage();
  let results   = [];

  try {
    await setupPage(page);

    // Block only fonts/media to keep page functional
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      if (["font", "media"].includes(req.resourceType())) req.abort();
      else req.continue();
    });

    const url = `https://www.amazon.in/s?k=${encodeURIComponent(query)}&ref=nb_sb_noss`;
    console.log(`🟠 Amazon → ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });

    // Wait for results OR "no results" message
    await Promise.race([
      page.waitForSelector('[data-component-type="s-search-result"]', { timeout: 20000 }),
      page.waitForSelector(".s-no-outline", { timeout: 20000 }),
    ]).catch(() => {});

    await delay(1500); // let lazy content settle

    results = await page.evaluate(() => {
      const out = [];
      const cards = document.querySelectorAll('[data-component-type="s-search-result"]');

      cards.forEach((card) => {
        if (out.length >= 15) return;

        // Title — try multiple selectors
        const titleEl =
          card.querySelector("h2 a span") ||
          card.querySelector(".a-size-medium.a-color-base.a-text-normal") ||
          card.querySelector(".a-size-base-plus.a-color-base.a-text-normal") ||
          card.querySelector("h2 span");
        const title = titleEl?.innerText?.trim();
        if (!title || title.length < 5) return;

        // Price — .a-offscreen holds clean text like "₹79,900"
        const priceEl =
          card.querySelector(".a-price .a-offscreen") ||
          card.querySelector(".a-price-whole");
        const priceRaw = priceEl?.innerText?.replace(/[^\d]/g, "");
        const price    = priceRaw ? parseInt(priceRaw) : null;
        if (!price) return;

        // Rating
        const ratingEl = card.querySelector(".a-icon-alt");
        const rating   = ratingEl?.innerText?.match(/[\d.]+/)?.[0] || "N/A";

        // Reviews
        const reviewEl = card.querySelector('[aria-label*="ratings"]') ||
                         card.querySelector(".a-size-base.s-underline-text");
        const reviews  = reviewEl?.innerText?.trim() || "N/A";

        // Image
        const imgEl = card.querySelector(".s-image");
        const image = imgEl?.src;
        if (!image) return;

        // Link
        const linkEl = card.querySelector("h2 a");
        const link   = linkEl
          ? "https://www.amazon.in" + linkEl.getAttribute("href")
          : null;

        // Original price + discount
        const origEl         = card.querySelector(".a-text-price .a-offscreen");
        const originalPrice  = origEl?.innerText?.replace(/[^\d]/g, "")
          ? parseInt(origEl.innerText.replace(/[^\d]/g, ""))
          : null;
        const discountEl     = card.querySelector(".a-size-base.a-color-price");
        const discount       = discountEl?.innerText?.trim() || null;

        out.push({ title, price, originalPrice, discount, rating, reviews, image, link });
      });
      return out;
    });

    console.log(`✅ Amazon scraped: ${results.length} products`);
  } catch (err) {
    console.error("❌ Amazon error:", err.message);
  } finally {
    await browser.close(); // always close this browser
  }

  setCache(cacheKey, results);
  return results;
}

// ─── FLIPKART SCRAPER ─────────────────────────────────────────────────────────
async function scrapeFlipkart(query) {
  const cacheKey = `fk:${query}`;
  const cached   = getCached(cacheKey);
  if (cached) { console.log("📦 Flipkart cache hit"); return cached; }

  const browser = await launchBrowser();
  const page    = await browser.newPage();
  let results   = [];

  try {
    await setupPage(page);

    await page.setRequestInterception(true);
    page.on("request", (req) => {
      if (["font", "media"].includes(req.resourceType())) req.abort();
      else req.continue();
    });

    const url = `https://www.flipkart.com/search?q=${encodeURIComponent(query)}&otracker=search`;
    console.log(`🔵 Flipkart → ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });

    // Close login popup (Flipkart shows this almost always)
    await delay(1500);
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("button")];
      const closeBtn = btns.find((b) => {
        const t = b.innerText?.trim();
        return t === "✕" || t === "×" || t === "x" || t === "X" ||
               b.getAttribute("aria-label")?.toLowerCase().includes("close");
      });
      if (closeBtn) closeBtn.click();
    });

    await delay(1000);

    // Wait for ANY product link to appear
    await Promise.race([
      page.waitForSelector("a[href*='/p/']", { timeout: 20000 }),
      page.waitForSelector("div[data-id]",   { timeout: 20000 }),
    ]).catch(() => {});

    await delay(1000); // images load lazily

    results = await page.evaluate(() => {
      const out = [];

      // ── Helpers ────────────────────────────────────────────────────────────

      function getPrice(el) {
        // Walk all descendants; find text matching ₹N,NNN pattern
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const t = node.nodeValue.trim();
          if (/^₹[\d,]+$/.test(t)) return t.replace(/[^\d]/g, "");
        }
        // Fallback: regex on full innerText
        const m = el.innerText.match(/₹\s?([\d,]+)/);
        return m ? m[1].replace(/,/g, "") : null;
      }

      function getTitle(el) {
        // Best: anchor with a title attribute (Flipkart often does this)
        const withTitle = el.querySelector("a[title]");
        if (withTitle) {
          const t = withTitle.getAttribute("title").trim();
          if (t.length > 10) return t;
        }
        // Second: longest anchor innerText
        let best = "";
        el.querySelectorAll("a").forEach((a) => {
          const t = a.innerText.trim();
          if (t.length > best.length && t.length > 10 && !/^₹/.test(t)) best = t;
        });
        return best || null;
      }

      function getImage(el) {
        const imgs = el.querySelectorAll("img");
        for (const img of imgs) {
          const src = img.src || img.getAttribute("data-src") || img.getAttribute("src") || "";
          // Skip 1x1 trackers and tiny icons
          if (src.length > 40 && !src.includes("1x1") && !src.includes("transparent")) {
            return src;
          }
        }
        return null;
      }

      function getLink(el) {
        const a = el.querySelector("a[href*='/p/']") || el.querySelector("a[href]");
        if (!a) return null;
        const h = a.getAttribute("href");
        return h.startsWith("http") ? h : "https://www.flipkart.com" + h;
      }

      function getRating(el) {
        const m = el.innerText.match(/\b([1-5]\.[0-9])\b/);
        return m ? m[1] : "N/A";
      }

      // ── Build candidate card list ──────────────────────────────────────────

      // Strategy A: data-id cards
      let cards = [...document.querySelectorAll("div[data-id]")];

      // Strategy B: if not enough, find divs that have a /p/ link + ₹ price + img
      if (cards.length < 3) {
        const seen = new Set();
        cards = [];
        document.querySelectorAll("a[href*='/p/']").forEach((anchor) => {
          // Walk up to find the card container (has img + price)
          let el = anchor.parentElement;
          for (let i = 0; i < 8; i++) {
            if (!el) break;
            const hasPrice = /₹\s?[\d,]+/.test(el.innerText);
            const hasImg   = el.querySelector("img") !== null;
            if (hasPrice && hasImg && el.children.length >= 2) {
              const key = el.innerText.substring(0, 40);
              if (!seen.has(key)) { seen.add(key); cards.push(el); }
              break;
            }
            el = el.parentElement;
          }
        });
      }

      // ── Extract from cards ─────────────────────────────────────────────────
      for (const card of cards) {
        if (out.length >= 15) break;

        const title = getTitle(card);
        if (!title) continue;

        const price = getPrice(card);
        if (!price) continue;

        const image = getImage(card);
        if (!image) continue;

        const link   = getLink(card);
        const rating = getRating(card);

        // Deduplicate by title
        if (out.some((p) => p.title === title)) continue;

        out.push({
          title,
          price:         parseInt(price),
          originalPrice: null,
          discount:      null,
          rating,
          reviews:       "N/A",
          image,
          link,
        });
      }

      return out;
    });

    console.log(`✅ Flipkart scraped: ${results.length} products`);

    if (results.length === 0) {
      const sample = await page.evaluate(() => document.body.innerText.substring(0, 500));
      console.log("⚠️  Flipkart page text sample:\n", sample);
    }
  } catch (err) {
    console.error("❌ Flipkart error:", err.message);
  } finally {
    await browser.close(); // always close this browser
  }

  setCache(cacheKey, results);
  return results;
}

// ─── SMART NAME-BASED MATCHING ────────────────────────────────────────────────

const STOPWORDS = new Set([
  "with","for","and","the","inch","new","buy","get","best","pack","set",
  "latest","edition","version","series","model","official","genuine",
  "original","limited","special","combo","bundle","kit","box","open",
  "sealed","brand","certified","refurbished","renewed","imported",
  "launched","compatible","support","supports","comes","free","fast",
  "delivery","offer","sale","discount","deal","price","only","just",
  "upto","up","to","off","extra","cashback","emi","available","in",
  "india","at","by","from","of","a","an","is","are","be","this","that",
  "has","have","its","it","or","on","into","via","per","vs","full","hd",
  "display","screen","processor","battery","camera","charging","storage",
  "memory","color","colour","black","white","blue","red","green","gold",
  "silver","grey","gray","purple","pink","midnight","starlight","titanium",
  "natural","alpine","yellow","coral","lavender",
]);

function extractFingerprint(title = "") {
  const clean = title
    .toLowerCase()
    .replace(/[()[\]{}|]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return clean
    .split(" ")
    .filter((tok) => {
      if (!tok || tok.length < 2) return false;
      if (STOPWORDS.has(tok)) return false;
      const hasDigit  = /\d/.test(tok);
      const isKeyword = ["pro","max","ultra","plus","lite","mini","air","note",
        "edge","fold","flip","se","fe","neo","zoom","prime","tab","pad",
        "watch","band","buds","pods","earbuds","tws","anc"].includes(tok);
      return hasDigit || isKeyword || tok.length >= 4;
    });
}

function titleMatchScore(a, b) {
  const fa = extractFingerprint(a);
  const fb = extractFingerprint(b);
  if (!fa.length || !fb.length) return 0;

  const sa = new Set(fa);
  const sb = new Set(fb);

  const intersection = [...sa].filter((t) => sb.has(t)).length;
  const union        = new Set([...sa, ...sb]).size;
  const jaccard      = intersection / union;

  const brandBonus = fa[0] === fb[0] ? 0.10 : 0;

  const modA = fa.filter((t) => /\d/.test(t));
  const modB = new Set(fb.filter((t) => /\d/.test(t)));
  const modelBonus = modA.length > 0
    ? (modA.some((t) => modB.has(t)) ? 0.15 : -0.15)
    : 0;

  return Math.min(1, Math.max(0, jaccard + brandBonus + modelBonus));
}

// ─── MATCH & MERGE ────────────────────────────────────────────────────────────
const MATCH_THRESHOLD = 0.32;

function matchProducts(amazonList, flipkartList) {
  const matched      = [];
  const usedFlipkart = new Set();

  for (const amz of amazonList) {
    let bestScore = 0;
    let bestIdx   = -1;

    flipkartList.forEach((flip, idx) => {
      if (usedFlipkart.has(idx)) return;
      const score = titleMatchScore(amz.title, flip.title);
      if (score > bestScore) { bestScore = score; bestIdx = idx; }
    });

    if (bestIdx === -1 || bestScore < MATCH_THRESHOLD) continue;

    // Hard guard: model numbers must share at least one token
    const fpA  = extractFingerprint(amz.title);
    const fpB  = extractFingerprint(flipkartList[bestIdx].title);
    const modA = fpA.filter((t) => /\d/.test(t));
    const modB = new Set(fpB.filter((t) => /\d/.test(t)));
    if (modA.length > 0 && modB.size > 0 && !modA.some((t) => modB.has(t))) continue;

    usedFlipkart.add(bestIdx);
    const flip = flipkartList[bestIdx];

    const diff    = amz.price - flip.price;
    const diffPct = amz.price > 0
      ? parseFloat(((Math.abs(diff) / amz.price) * 100).toFixed(1))
      : 0;

    matched.push({
      title: amz.title,
      image: amz.image,
      amazon: {
        price: amz.price, originalPrice: amz.originalPrice,
        discount: amz.discount, rating: amz.rating,
        reviews: amz.reviews, link: amz.link,
      },
      flipkart: {
        title: flip.title, price: flip.price,
        originalPrice: flip.originalPrice, discount: flip.discount,
        rating: flip.rating, reviews: flip.reviews,
        image: flip.image, link: flip.link,
      },
      priceDiff:    Math.abs(diff),
      priceDiffPct: diffPct,
      cheaper: Math.abs(diff) <= 50 ? "same" : diff < 0 ? "amazon" : "flipkart",
      matchScore: parseFloat(bestScore.toFixed(2)),
    });
  }

  return matched.sort((a, b) => b.priceDiff - a.priceDiff);
}

// ─── ROUTES ───────────────────────────────────────────────────────────────────

app.get("/health", (_, res) => res.json({ status: "ok", cache: cache.size }));

// Main search — scrapes SEQUENTIALLY (Amazon first, then Flipkart)
// Sequential prevents both sites from seeing simultaneous automation
app.get("/api/search", async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2)
    return res.status(400).json({ error: "Query param `q` required (min 2 chars)" });

  const query      = q.trim();
  const combinedKey = `combined:${query}`;
  const hit = getCached(combinedKey);
  if (hit) { console.log("📦 Combined cache hit"); return res.json(hit); }

  console.log(`\n🔍 Searching: "${query}"`);

  // Run sequentially — one at a time, each with its own browser
  let amazonList   = [];
  let flipkartList = [];
  let amazonError  = null;
  let flipkartError = null;

  try {
    amazonList = await scrapeAmazon(query);
  } catch (e) {
    amazonError = e.message;
    console.error("Amazon failed:", e.message);
  }

  // Small gap between the two scrapes
  await delay(2000);

  try {
    flipkartList = await scrapeFlipkart(query);
  } catch (e) {
    flipkartError = e.message;
    console.error("Flipkart failed:", e.message);
  }

  console.log(`📊 Raw — Amazon: ${amazonList.length}, Flipkart: ${flipkartList.length}`);

  const matched = matchProducts(amazonList, flipkartList);
  console.log(`🔗 Matched: ${matched.length}`);

  const response = {
    query,
    matched,
    meta: {
      amazonTotal:   amazonList.length,
      flipkartTotal: flipkartList.length,
      matchedTotal:  matched.length,
      amazonError,
      flipkartError,
      fetchedAt: new Date().toISOString(),
    },
  };

  setCache(combinedKey, response);
  res.json(response);
});

// Debug — see raw scrape output for one site
// GET /api/debug?q=iphone+15&site=amazon
// GET /api/debug?q=iphone+15&site=flipkart
app.get("/api/debug", async (req, res) => {
  const { q = "iphone 15", site = "flipkart" } = req.query;
  try {
    const data = site === "amazon"
      ? await scrapeAmazon(q)
      : await scrapeFlipkart(q);
    res.json({ site, query: q, count: data.length, products: data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/cache", (_, res) => {
  cache.clear();
  res.json({ message: "Cache cleared" });
});

// ─── START ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀  http://localhost:${PORT}`);
  console.log(`   GET /api/search?q=iphone+15`);
  console.log(`   GET /api/debug?q=iphone+15&site=amazon`);
  console.log(`   GET /api/debug?q=iphone+15&site=flipkart`);
  console.log(`   DELETE /api/cache\n`);
});