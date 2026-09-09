"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: 24,
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          background: "#faf7f0",
          color: "#1c1914",
        }}
      >
        <main style={{ maxWidth: 480, display: "grid", gap: 16 }}>
          <div
            role="alert"
            style={{
              border: "1px solid rgba(176, 48, 48, 0.3)",
              background: "rgba(176, 48, 48, 0.08)",
              color: "#8f1f1f",
              borderRadius: 8,
              padding: "12px 14px",
            }}
          >
            <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Something went wrong</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.45 }}>
              Unable to load Vellum right now. Try again. If it keeps happening, refresh the page or sign in again.
            </p>
          </div>
          <button
            type="button"
            onClick={reset}
            style={{
              width: "fit-content",
              height: 40,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #c9c0ae",
              background: "#fff",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
