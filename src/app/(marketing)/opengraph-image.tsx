import { ImageResponse } from "next/og";

export const alt = "Vellum: from signed agreement to paid invoice";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#f3efe6",
          color: "#1c1914",
          padding: 72,
        }}
      >
        <div style={{ display: "flex", fontSize: 32, letterSpacing: -0.5 }}>Vellum</div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 900 }}>
          <div style={{ display: "flex", fontSize: 64, lineHeight: 1.1, letterSpacing: -1.4 }}>
            From signed agreement to paid invoice.
          </div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 28, color: "#6a6358" }}>
            Contracts, signatures, invoices, and a payment ledger.
          </div>
        </div>
        <div
          style={{
            display: "flex",
            height: 8,
            width: 160,
            background: "#2a4638",
          }}
        />
      </div>
    ),
    { ...size },
  );
}
