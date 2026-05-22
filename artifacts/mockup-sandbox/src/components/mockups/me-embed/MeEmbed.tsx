export function MeEmbed() {
  const msgStats = [
    { label: "1d", val: "1.45k" },
    { label: "7d", val: "14.8k" },
    { label: "14d", val: "33k" },
  ];
  const voiceStats = [
    { label: "1d", val: "10.65h" },
    { label: "7d", val: "124.9h" },
    { label: "14d", val: "276.9h" },
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#313338",
        fontFamily: "'gg sans', 'Noto Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif",
        padding: "24px",
      }}
    >
      {/* Discord message */}
      <div style={{ display: "flex", gap: "16px", maxWidth: "680px", width: "100%" }}>
        {/* Bot avatar */}
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            background: "linear-gradient(135deg, #57f287, #3ba55c)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "18px",
            fontWeight: "bold",
            color: "#fff",
            flexShrink: 0,
          }}
        >
          S
        </div>

        <div style={{ flex: 1 }}>
          {/* Username + APP badge + timestamp */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span style={{ color: "#fff", fontWeight: 500, fontSize: "16px" }}>Statbot</span>
            <span
              style={{
                background: "#5865f2",
                color: "#fff",
                fontSize: "9px",
                fontWeight: 700,
                padding: "2px 5px",
                borderRadius: "3px",
                letterSpacing: "0.3px",
              }}
            >
              APP
            </span>
            <span style={{ color: "#949ba4", fontSize: "12px" }}>Hôm nay lúc 14:02</span>
          </div>

          {/* Embed card */}
          <div
            style={{
              background: "#2b2d31",
              borderLeft: "4px solid #57f287",
              borderRadius: "4px",
              padding: "12px 16px 16px",
              maxWidth: "520px",
            }}
          >
            {/* Mention */}
            <div style={{ color: "#b5bac1", fontSize: "13px", marginBottom: "10px" }}>
              <span style={{ color: "#5865f2", fontWeight: 500 }}>@adonis_2712</span>
            </div>

            {/* User info row */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
              {/* Avatar */}
              <div
                style={{
                  width: "38px",
                  height: "38px",
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #5865f2, #eb459e)",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontSize: "16px",
                  fontWeight: "bold",
                }}
              >
                A
              </div>
              {/* Name */}
              <div>
                <div style={{ color: "#f2f3f5", fontWeight: 700, fontSize: "14px" }}>adonis_2712</div>
                <div style={{ color: "#949ba4", fontSize: "12px" }}>✦ Night Gaming ✦</div>
              </div>

              {/* Created/Joined badges */}
              <div style={{ marginLeft: "auto", display: "flex", gap: "6px" }}>
                <div
                  style={{
                    background: "#1e1f22",
                    borderRadius: "5px",
                    padding: "5px 8px",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}
                  >
                    Created On
                  </div>
                  <div style={{ color: "#f2f3f5", fontSize: "11px", fontWeight: 600, marginTop: "2px" }}>
                    November 3, 2021
                  </div>
                </div>
                <div
                  style={{
                    background: "#1e1f22",
                    borderRadius: "5px",
                    padding: "5px 8px",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}
                  >
                    Joined On
                  </div>
                  <div style={{ color: "#f2f3f5", fontSize: "11px", fontWeight: 600, marginTop: "2px" }}>
                    March 19, 2026
                  </div>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: "1px", background: "#1e1f22", marginBottom: "10px" }} />

            {/* Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "6px", marginBottom: "8px" }}>
              {/* Server Ranks */}
              <div style={{ background: "#1e1f22", borderRadius: "5px", padding: "8px 10px" }}>
                <div
                  style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}
                >
                  Server Ranks
                </div>
                <div style={{ display: "flex", alignItems: "center", marginBottom: "4px" }}>
                  <span style={{ color: "#b5bac1", fontSize: "11px" }}>💬 Message</span>
                  <span style={{ marginLeft: "auto", color: "#fff", fontWeight: 700, fontSize: "12px" }}>#1</span>
                </div>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <span style={{ color: "#b5bac1", fontSize: "11px" }}>🎙️ Voice</span>
                  <span style={{ marginLeft: "auto", color: "#fff", fontWeight: 700, fontSize: "12px" }}>#2</span>
                </div>
              </div>

              {/* Messages */}
              <div style={{ background: "#1e1f22", borderRadius: "5px", padding: "8px 10px" }}>
                <div
                  style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}
                >
                  💬 Messages
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    {msgStats.map((s) => (
                      <tr key={s.label}>
                        <td style={{ color: "#949ba4", fontSize: "11px", paddingBottom: "2px" }}>{s.label}</td>
                        <td style={{ color: "#f2f3f5", fontSize: "11px", fontWeight: 600, textAlign: "right" }}>{s.val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Voice */}
              <div style={{ background: "#1e1f22", borderRadius: "5px", padding: "8px 10px" }}>
                <div
                  style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}
                >
                  🎙️ Voice Activity
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    {voiceStats.map((s) => (
                      <tr key={s.label}>
                        <td style={{ color: "#949ba4", fontSize: "11px", paddingBottom: "2px" }}>{s.label}</td>
                        <td style={{ color: "#f2f3f5", fontSize: "11px", fontWeight: 600, textAlign: "right" }}>{s.val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top Channels + Chart */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", marginBottom: "8px" }}>
              {/* Top Channels */}
              <div style={{ background: "#1e1f22", borderRadius: "5px", padding: "8px 10px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span style={{ color: "#949ba4", fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Top Channels &amp; Applications
                  </span>
                  <span style={{ fontSize: "10px", color: "#949ba4" }}>↗</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ color: "#5865f2", fontSize: "11px" }}>🔊 vui • tiếng • vn</span>
                  <span style={{ color: "#b5bac1", fontSize: "11px" }}>29.1k</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ color: "#5865f2", fontSize: "11px" }}>🎯 Hướng nội</span>
                  <span style={{ color: "#b5bac1", fontSize: "11px" }}>246.6h</span>
                </div>
              </div>

              {/* Mini chart */}
              <div style={{ background: "#1e1f22", borderRadius: "5px", padding: "8px 10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", color: "#57f287", fontSize: "10px", fontWeight: 600 }}>
                    <span style={{ width: "8px", height: "2px", background: "#57f287", display: "inline-block", borderRadius: "1px" }} />
                    Message
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", color: "#5865f2", fontSize: "10px", fontWeight: 600 }}>
                    <span style={{ width: "8px", height: "2px", background: "#5865f2", display: "inline-block", borderRadius: "1px" }} />
                    Voice
                  </span>
                </div>
                <svg width="100%" height="48" viewBox="0 0 180 48" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#57f287" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#57f287" stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5865f2" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#5865f2" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <polygon points="0,42 20,36 40,39 60,22 80,26 100,16 120,19 140,11 160,13 180,9 180,48 0,48" fill="url(#g1)" />
                  <polyline points="0,42 20,36 40,39 60,22 80,26 100,16 120,19 140,11 160,13 180,9" fill="none" stroke="#57f287" strokeWidth="1.5" />
                  <polygon points="0,44 20,42 40,43 60,40 80,38 100,35 120,31 140,29 160,26 180,21 180,48 0,48" fill="url(#g2)" />
                  <polyline points="0,44 20,42 40,43 60,40 80,38 100,35 120,31 140,29 160,26 180,21" fill="none" stroke="#5865f2" strokeWidth="1.5" />
                </svg>
              </div>
            </div>

            {/* Footer */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ color: "#4e5058", fontSize: "10px" }}>Server Lookback: Last 14 days — Timezone: UTC</span>
              <div style={{ display: "flex", gap: "10px" }}>
                <span style={{ color: "#4e5058", fontSize: "12px", cursor: "pointer" }}>📊</span>
                <span style={{ color: "#4e5058", fontSize: "12px", cursor: "pointer" }}>🕐</span>
                <span style={{ color: "#4e5058", fontSize: "12px", cursor: "pointer" }}>🔄</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
