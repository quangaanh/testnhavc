const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");

const COLORS = {
        bg: "#2b2d31",
        card: "#1e1f22",
        cardLight: "#232428",
        border: "#3a3c41",
        text: "#f2f3f5",
        muted: "#949ba4",
        accent: "#57f287",
        msgLine: "#eb459e",
        voiceLine: "#57f287",
        rankBadge: "#1e1f22",
        blue: "#5865f2",
};

function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
}

function fmtNum(n) {
        if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
        if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k";
        return String(n);
}

function fmtHours(seconds) {
        const h = seconds / 3600;
        if (h >= 100) return h.toFixed(0);
        return h.toFixed(2);
}

function fmtDate(ts) {
        if (!ts) return "—";
        const d = new Date(ts);
        const months = ["January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"];
        return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

async function renderStatsCard(data) {
        const W = 1100, H = 620;
        const canvas = createCanvas(W, H);
        const ctx = canvas.getContext("2d");

        // Background
        ctx.fillStyle = COLORS.bg;
        roundRect(ctx, 0, 0, W, H, 16);
        ctx.fill();

        // ---- Header (avatar + name + created/joined) ----
        const headerY = 30;
        const headerH = 110;

        // Avatar circle
        const avX = 50, avY = headerY + 5, avSize = 100;
        try {
                const img = await loadImage(data.avatarURL);
                ctx.save();
                ctx.beginPath();
                ctx.arc(avX + avSize / 2, avY + avSize / 2, avSize / 2, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(img, avX, avY, avSize, avSize);
                ctx.restore();
        } catch {
                ctx.fillStyle = COLORS.blue;
                ctx.beginPath();
                ctx.arc(avX + avSize / 2, avY + avSize / 2, avSize / 2, 0, Math.PI * 2);
                ctx.fill();
        }

        // Username (big)
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 44px Sans";
        ctx.textBaseline = "top";
        ctx.fillText(data.displayName, 175, headerY + 15);

        // Tag/role line
        ctx.fillStyle = COLORS.muted;
        ctx.font = "22px Sans";
        ctx.fillText(`✦ ${data.tag} ✦`, 175, headerY + 70);

        // Created/Joined badges (right side)
        const badgeW = 200, badgeH = 80;
        const badge1X = W - 50 - badgeW * 2 - 12;
        const badge2X = W - 50 - badgeW;
        const badgeY = headerY + 15;

        for (const [bx, label, value] of [
                [badge1X, "Created On", fmtDate(data.createdTimestamp)],
                [badge2X, "Joined On", fmtDate(data.joinedTimestamp)],
        ]) {
                ctx.fillStyle = COLORS.card;
                roundRect(ctx, bx, badgeY, badgeW, badgeH, 10);
                ctx.fill();
                ctx.fillStyle = COLORS.accent;
                ctx.font = "bold 16px Sans";
                ctx.textAlign = "center";
                ctx.fillText(label, bx + badgeW / 2, badgeY + 14);
                ctx.fillStyle = COLORS.text;
                ctx.font = "bold 22px Sans";
                ctx.fillText(value, bx + badgeW / 2, badgeY + 42);
                ctx.textAlign = "left";
        }

        // ---- Stats row (3 cards: Ranks | Messages | Voice) ----
        const rowY = headerY + headerH + 30;
        const rowH = 200;
        const gap = 16;
        const cardW = (W - 100 - gap * 2) / 3;

        // Card 1: Server Ranks
        const c1X = 50;
        ctx.fillStyle = COLORS.card;
        roundRect(ctx, c1X, rowY, cardW, rowH, 12);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText("🏆 Server Ranks", c1X + 20, rowY + 18);

        // Message rank
        ctx.fillStyle = COLORS.cardLight;
        roundRect(ctx, c1X + 20, rowY + 60, cardW - 40, 50, 8);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 20px Sans";
        ctx.fillText("💬 Message", c1X + 35, rowY + 75);
        ctx.textAlign = "right";
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText(`#${data.msgRank}`, c1X + cardW - 35, rowY + 73);
        ctx.textAlign = "left";

        // Voice rank
        ctx.fillStyle = COLORS.cardLight;
        roundRect(ctx, c1X + 20, rowY + 125, cardW - 40, 50, 8);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 20px Sans";
        ctx.fillText("🎙️ Voice", c1X + 35, rowY + 140);
        ctx.textAlign = "right";
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText(`#${data.voiceRank}`, c1X + cardW - 35, rowY + 138);
        ctx.textAlign = "left";

        // Card 2: Messages
        const c2X = c1X + cardW + gap;
        ctx.fillStyle = COLORS.card;
        roundRect(ctx, c2X, rowY, cardW, rowH, 12);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText("💬 Messages", c2X + 20, rowY + 18);

        const msgRows = [
                ["1d", fmtNum(data.msg1d)],
                ["7d", fmtNum(data.msg7d)],
                ["14d", fmtNum(data.msg14d)],
        ];
        msgRows.forEach(([lbl, val], i) => {
                const ry = rowY + 55 + i * 45;
                ctx.fillStyle = COLORS.muted;
                ctx.font = "bold 20px Sans";
                ctx.fillText(lbl, c2X + 25, ry);
                ctx.fillStyle = COLORS.text;
                ctx.font = "bold 22px Sans";
                ctx.fillText(val, c2X + 80, ry);
                ctx.fillStyle = COLORS.muted;
                ctx.font = "18px Sans";
                ctx.fillText("messages", c2X + 80 + ctx.measureText(val).width + 10, ry + 3);
        });

        // Card 3: Voice Activity
        const c3X = c2X + cardW + gap;
        ctx.fillStyle = COLORS.card;
        roundRect(ctx, c3X, rowY, cardW, rowH, 12);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText("🎙️ Voice Activity", c3X + 20, rowY + 18);

        const vRows = [
                ["1d", fmtHours(data.v1d)],
                ["7d", fmtHours(data.v7d)],
                ["14d", fmtHours(data.v14d)],
        ];
        vRows.forEach(([lbl, val], i) => {
                const ry = rowY + 55 + i * 45;
                ctx.fillStyle = COLORS.muted;
                ctx.font = "bold 20px Sans";
                ctx.fillText(lbl, c3X + 25, ry);
                ctx.fillStyle = COLORS.text;
                ctx.font = "bold 22px Sans";
                ctx.fillText(val, c3X + 80, ry);
                ctx.fillStyle = COLORS.muted;
                ctx.font = "18px Sans";
                ctx.fillText("hours", c3X + 80 + ctx.measureText(val).width + 10, ry + 3);
        });

        // ---- Bottom row (Top Roles + Chart) ----
        const botY = rowY + rowH + 20;
        const botH = 170;
        const botW1 = cardW * 2 + gap;
        const botW2 = cardW;

        // Top Roles card
        ctx.fillStyle = COLORS.card;
        roundRect(ctx, c1X, botY, botW1, botH, 12);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText("🎭 Top Roles", c1X + 20, botY + 18);

        if (data.roles && data.roles.length) {
                data.roles.slice(0, 5).forEach((r, i) => {
                        const col = i % 2, row = Math.floor(i / 2);
                        const rX = c1X + 20 + col * ((botW1 - 60) / 2 + 20);
                        const rY = botY + 55 + row * 38;
                        ctx.fillStyle = r.color || COLORS.blue;
                        ctx.beginPath();
                        ctx.arc(rX + 10, rY + 14, 7, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = COLORS.text;
                        ctx.font = "20px Sans";
                        const name = r.name.length > 22 ? r.name.slice(0, 22) + "…" : r.name;
                        ctx.fillText(name, rX + 28, rY + 5);
                });
        } else {
                ctx.fillStyle = COLORS.muted;
                ctx.font = "italic 20px Sans";
                ctx.fillText("Không có role nào", c1X + 20, botY + 70);
        }

        // Chart card
        const chX = c3X;
        ctx.fillStyle = COLORS.card;
        roundRect(ctx, chX, botY, botW2, botH, 12);
        ctx.fill();
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 22px Sans";
        ctx.fillText("📈 Hoạt động 14d", chX + 20, botY + 18);

        // Legend
        ctx.fillStyle = COLORS.msgLine;
        ctx.fillRect(chX + 20, botY + 50, 12, 4);
        ctx.fillStyle = COLORS.muted;
        ctx.font = "16px Sans";
        ctx.fillText("Message", chX + 38, botY + 45);
        ctx.fillStyle = COLORS.voiceLine;
        ctx.fillRect(chX + 130, botY + 50, 12, 4);
        ctx.fillStyle = COLORS.muted;
        ctx.fillText("Voice", chX + 148, botY + 45);

        // Mini line chart
        const chartX = chX + 20, chartY = botY + 75, chartW = botW2 - 40, chartH = 75;
        const msgArr = data.daily14 || [];
        const vArr = data.voice14 || [];
        const maxMsg = Math.max(1, ...msgArr);
        const maxV = Math.max(1, ...vArr);
        const drawLine = (arr, max, color) => {
                if (arr.length < 2) return;
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.beginPath();
                arr.forEach((v, i) => {
                        const x = chartX + (i / (arr.length - 1)) * chartW;
                        const y = chartY + chartH - (v / max) * chartH;
                        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                });
                ctx.stroke();
        };
        drawLine(msgArr, maxMsg, COLORS.msgLine);
        drawLine(vArr, maxV, COLORS.voiceLine);

        // Footer
        ctx.fillStyle = COLORS.muted;
        ctx.font = "16px Sans";
        ctx.fillText(`Server: ${data.serverName}  •  ID: ${data.userId}`, 50, H - 30);
        ctx.textAlign = "right";
        ctx.fillText("Powered by tquangAhihi", W - 50, H - 30);
        ctx.textAlign = "left";

        return canvas.toBuffer("image/png");
}

module.exports = { renderStatsCard };
