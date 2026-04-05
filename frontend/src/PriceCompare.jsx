/**
 * PriceCompare.jsx
 * Drop into your React project — no extra packages needed.
 * Requires server.js running at http://localhost:5000
 */

import { useState, useCallback } from "react";

const API = "http://localhost:5000";
const fmt = (n) => n ? "₹" + Number(n).toLocaleString("en-IN") : null;

// ─── Stars ────────────────────────────────────────────────────────────────────
const Stars = ({ value }) => {
  const v = parseFloat(value) || 0;
  if (!v) return <span style={{ color: "#9ca3af", fontSize: 11 }}>No rating</span>;
  return (
    <span style={{ fontSize: 12 }}>
      <span style={{ color: "#f59e0b" }}>{"★".repeat(Math.round(v))}</span>
      <span style={{ color: "#d1d5db" }}>{"★".repeat(5 - Math.round(v))}</span>
      <span style={{ color: "#6b7280", marginLeft: 4 }}>{v}</span>
    </span>
  );
};

// ─── Price Badge ──────────────────────────────────────────────────────────────
const CheaperBadge = ({ cheaper, side }) => {
  if (cheaper === "same") return null;
  if (cheaper !== side) return null;
  return (
    <span style={{
      background: "#16a34a", color: "#fff",
      fontSize: 9, fontWeight: 800, padding: "2px 6px",
      borderRadius: 20, textTransform: "uppercase", letterSpacing: 0.5,
    }}>
      Cheaper
    </span>
  );
};

// ─── Platform Row ─────────────────────────────────────────────────────────────
const PlatformRow = ({ data, platform, cheaper }) => {
  const isAmazon = platform === "amazon";
  const accent = isAmazon ? "#f97316" : "#2563eb";
  const logo = isAmazon
    ? "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg"
    : "https://static-assets-web.flixcart.com/fk-p-linchpin-web/fk-cp-zion/img/flipkart-plus_8d85f4.png";

  return (
    <a
      href={data.link || "#"}
      target="_blank"
      rel="noopener noreferrer"
      style={{ textDecoration: "none", color: "inherit", flex: 1 }}
    >
      <div style={{
        border: `2px solid ${cheaper === platform ? accent : "#e5e7eb"}`,
        borderRadius: 12,
        padding: "14px 16px",
        background: cheaper === platform ? (isAmazon ? "#fff7ed" : "#eff6ff") : "#fafafa",
        height: "100%",
        transition: "box-shadow .15s",
        cursor: "pointer",
      }}
        onMouseEnter={e => e.currentTarget.style.boxShadow = `0 4px 16px rgba(0,0,0,.1)`}
        onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}
      >
        {/* Logo + badge */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <img src={logo} alt={platform} style={{ height: isAmazon ? 16 : 13, objectFit: "contain" }} />
          <CheaperBadge cheaper={cheaper} side={platform} />
        </div>

        {/* Price */}
        <div style={{ fontSize: 22, fontWeight: 900, color: accent, lineHeight: 1 }}>
          {fmt(data.price)}
        </div>

        {/* Original + discount */}
        {data.originalPrice && data.originalPrice > data.price && (
          <div style={{ marginTop: 3, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 12, color: "#9ca3af", textDecoration: "line-through" }}>
              {fmt(data.originalPrice)}
            </span>
            {data.discount && (
              <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 700 }}>
                {data.discount}
              </span>
            )}
          </div>
        )}

        {/* Rating */}
        <div style={{ marginTop: 8 }}>
          <Stars value={data.rating} />
          {data.reviews && data.reviews !== "N/A" && (
            <span style={{ color: "#9ca3af", fontSize: 11, marginLeft: 4 }}>
              ({data.reviews})
            </span>
          )}
        </div>

        <div style={{ marginTop: 10, fontSize: 11, color: accent, fontWeight: 600 }}>
          View on {isAmazon ? "Amazon" : "Flipkart"} →
        </div>
      </div>
    </a>
  );
};

// ─── Product Card ─────────────────────────────────────────────────────────────
const ProductCard = ({ item }) => {
  const [imgErr, setImgErr] = useState(false);
  const { cheaper, priceDiff, priceDiffPct } = item;

  const savingColor =
    cheaper === "same" ? "#6b7280" : "#16a34a";

  return (
    <div style={{
      background: "#fff",
      border: "1.5px solid #e5e7eb",
      borderRadius: 18,
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
    }}>
      {/* Saving banner */}
      {cheaper !== "same" && (
        <div style={{
          background: "#f0fdf4",
          borderBottom: "1px solid #bbf7d0",
          padding: "6px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
          <span style={{ fontSize: 12, color: "#16a34a", fontWeight: 700 }}>
            💰 Save {fmt(priceDiff)} ({priceDiffPct}%) on{" "}
            <span style={{ textTransform: "capitalize" }}>{cheaper}</span>
          </span>
        </div>
      )}
      {cheaper === "same" && (
        <div style={{
          background: "#f8fafc",
          borderBottom: "1px solid #e5e7eb",
          padding: "6px 16px",
        }}>
          <span style={{ fontSize: 12, color: "#6b7280" }}>≈ Same price on both platforms</span>
        </div>
      )}

      <div style={{ display: "flex", gap: 0, flex: 1 }}>
        {/* Left: product info */}
        <div style={{ padding: "16px", flex: "0 0 auto", width: 180, borderRight: "1px solid #f1f5f9" }}>
          {/* Image */}
          <div style={{
            background: "#f9fafb", borderRadius: 12,
            height: 140, display: "flex", alignItems: "center", justifyContent: "center",
            marginBottom: 10, overflow: "hidden",
          }}>
            {!imgErr ? (
              <img
                src={item.image}
                alt={item.title}
                style={{ maxHeight: 128, maxWidth: "100%", objectFit: "contain" }}
                onError={() => setImgErr(true)}
              />
            ) : (
              <span style={{ color: "#d1d5db", fontSize: 11 }}>No image</span>
            )}
          </div>

          {/* Title */}
          <p style={{
            margin: 0, fontSize: 12, fontWeight: 600, color: "#1e293b",
            lineHeight: 1.4,
            display: "-webkit-box", WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical", overflow: "hidden",
          }}>
            {item.title}
          </p>
        </div>

        {/* Right: price comparison */}
        <div style={{ flex: 1, padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
          {/* VS divider label */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, letterSpacing: 1, textTransform: "uppercase" }}>
              Price Comparison
            </span>
          </div>

          {/* Two platform rows side by side */}
          <div style={{ display: "flex", gap: 10, flex: 1 }}>
            <PlatformRow data={item.amazon}   platform="amazon"   cheaper={cheaper} />
            <PlatformRow data={item.flipkart} platform="flipkart" cheaper={cheaper} />
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Skeleton ─────────────────────────────────────────────────────────────────
const Skeleton = () => (
  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {[...Array(4)].map((_, i) => (
      <div key={i} style={{
        height: 200, borderRadius: 18,
        background: "linear-gradient(90deg,#f3f4f6 25%,#e9ebee 50%,#f3f4f6 75%)",
        backgroundSize: "200% 100%",
        animation: "shimmer 1.4s infinite",
      }} />
    ))}
  </div>
);

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function PriceCompare() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const search = useCallback(async (q) => {
    if (!q.trim()) return;
    setLoading(true); setError(null); setData(null);
    try {
      const res = await fetch(`${API}/api/search?q=${encodeURIComponent(q.trim())}`);
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const suggestions = ["iPhone 15", "Samsung Galaxy S24", "OnePlus 12", "Sony WH-1000XM5", "MacBook Air M2", "boAt Airdopes"];

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
      <style>{`
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes spin { to{transform:rotate(360deg)} }
        *{box-sizing:border-box}
      `}</style>

      {/* Hero / Search */}
      <div style={{
        background: "linear-gradient(135deg,#0f172a 0%,#1e3a5f 100%)",
        padding: "44px 24px 52px", textAlign: "center",
      }}>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 16, marginBottom: 12 }}>
          <img src="https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg" alt="Amazon"
            style={{ height: 24, filter: "brightness(0) invert(1)" }} />
          <span style={{ color: "#475569", fontWeight: 300, fontSize: 20 }}>vs</span>
          <img src="https://static-assets-web.flixcart.com/fk-p-linchpin-web/fk-cp-zion/img/flipkart-plus_8d85f4.png"
            alt="Flipkart" style={{ height: 18, filter: "brightness(0) invert(1)" }} />
        </div>

        <h1 style={{ color: "#f1f5f9", fontSize: "clamp(20px,4vw,34px)", fontWeight: 800, margin: "0 0 6px", letterSpacing: -1 }}>
          Real-Time Price Comparison
        </h1>
        <p style={{ color: "#94a3b8", margin: "0 0 28px", fontSize: 14 }}>
          Only shows products available on <strong style={{ color: "#cbd5e1" }}>both</strong> platforms · Sorted by biggest saving
        </p>

        {/* Search bar */}
        <form onSubmit={(e) => { e.preventDefault(); search(query); }}
          style={{ display: "flex", maxWidth: 540, margin: "0 auto" }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any product…"
            style={{
              flex: 1, padding: "13px 18px", fontSize: 15,
              border: "none", borderRadius: "10px 0 0 10px",
              outline: "none", background: "#fff", color: "#1e293b",
            }}
          />
          <button type="submit" disabled={loading || !query.trim()} style={{
            padding: "13px 24px",
            background: loading ? "#475569" : "#f97316",
            color: "#fff", border: "none", borderRadius: "0 10px 10px 0",
            fontSize: 14, fontWeight: 700, cursor: loading ? "not-allowed" : "pointer",
            display: "flex", alignItems: "center", gap: 7,
          }}>
            {loading ? (
              <>
                <span style={{
                  width: 14, height: 14, border: "2px solid rgba(255,255,255,.3)",
                  borderTop: "2px solid #fff", borderRadius: "50%",
                  animation: "spin .7s linear infinite", display: "inline-block",
                }} />
                Searching…
              </>
            ) : "Compare"}
          </button>
        </form>

        {/* Suggestions */}
        <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 7, justifyContent: "center" }}>
          {suggestions.map((s) => (
            <button key={s} onClick={() => { setQuery(s); search(s); }} style={{
              background: "rgba(255,255,255,.08)", color: "#cbd5e1",
              border: "1px solid rgba(255,255,255,.12)", borderRadius: 20,
              padding: "4px 13px", fontSize: 12, cursor: "pointer",
            }}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "36px 20px 60px" }}>

        {/* Stats bar */}
        {data && !loading && (
          <div style={{
            display: "flex", gap: 16, flexWrap: "wrap",
            marginBottom: 24, padding: "12px 18px",
            background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb",
            fontSize: 13, color: "#475569",
          }}>
            <span>🔍 <strong>"{data.query}"</strong></span>
            <span>🟠 Amazon: <strong>{data.meta.amazonTotal}</strong></span>
            <span>🔵 Flipkart: <strong>{data.meta.flipkartTotal}</strong></span>
            <span>🔗 Matched: <strong style={{ color: "#16a34a" }}>{data.meta.matchedTotal}</strong></span>
            <span style={{ marginLeft: "auto", color: "#9ca3af", fontSize: 11 }}>
              {new Date(data.meta.fetchedAt).toLocaleTimeString()}
            </span>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div style={{
            padding: "14px 18px", background: "#fef2f2",
            border: "1px solid #fecaca", borderRadius: 12,
            color: "#dc2626", marginBottom: 20, fontSize: 13,
          }}>
            ⚠️ {error} — make sure the server is running at{" "}
            <code style={{ background: "#fee2e2", padding: "1px 5px", borderRadius: 4 }}>{API}</code>
          </div>
        )}

        {/* Loading skeletons */}
        {loading && <Skeleton />}

        {/* Matched products */}
        {!loading && data?.matched?.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {data.matched.map((item, i) => (
              <ProductCard key={i} item={item} />
            ))}
          </div>
        )}

        {/* No matches */}
        {!loading && data && data.matched.length === 0 && (
          <div style={{ textAlign: "center", padding: "48px 24px", color: "#6b7280" }}>
            <div style={{ fontSize: 44, marginBottom: 12 }}>🤷</div>
            <p style={{ fontSize: 15, margin: 0 }}>No matching products found on both platforms.</p>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Try a shorter or more generic search term.
            </p>
            {(data.meta.amazonError || data.meta.flipkartError) && (
              <div style={{ marginTop: 16, fontSize: 12, color: "#ef4444" }}>
                {data.meta.amazonError && <div>Amazon error: {data.meta.amazonError}</div>}
                {data.meta.flipkartError && <div>Flipkart error: {data.meta.flipkartError}</div>}
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {!data && !loading && !error && (
          <div style={{ textAlign: "center", paddingTop: 60, color: "#94a3b8" }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🔍</div>
            <p style={{ fontSize: 15 }}>Search to compare prices across both platforms</p>
          </div>
        )}
      </div>
    </div>
  );
}