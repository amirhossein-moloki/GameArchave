import { ImageResponse } from "next/og";

export const alt = "GameRack — گیم‌رک | ویترین آنلاین بازی‌های PS4 و PS5";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "radial-gradient(circle at 80% 15%, rgba(38, 187, 255, 0.22), transparent 45%), #0B0E11",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "20px",
          }}
        >
          <div
            style={{
              width: "76px",
              height: "76px",
              borderRadius: "16px",
              background: "#12171D",
              border: "2px solid #26BBFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "34px",
              fontWeight: 900,
              color: "#26BBFF",
              letterSpacing: "-2px",
            }}
          >
            GR
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                fontSize: "38px",
                fontWeight: 800,
                color: "#FFFFFF",
                lineHeight: 1.1,
              }}
            >
              GameRack
            </div>
            <div
              style={{
                fontSize: "18px",
                color: "#26BBFF",
                fontWeight: 600,
                marginTop: "6px",
              }}
            >
              gamerack.ir
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 900,
              lineHeight: 1.15,
              letterSpacing: "-1px",
            }}
          >
            PS4 & PS5 Digital Showcase
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#9AA4B2",
              lineHeight: 1.4,
            }}
          >
            Built for game stores and gaming lounges — zero gateway friction.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #232A33",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#9AA4B2",
          }}
        >
          <div style={{ display: "flex", gap: "28px" }}>
            <span style={{ color: "#26BBFF", fontWeight: 700 }}>+1,200 Titles</span>
            <span>Multi-Tenant Storefronts</span>
            <span>Gaming Magazine</span>
          </div>
          <div style={{ color: "#FFFFFF", fontWeight: 700 }}>gamerack.ir</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
