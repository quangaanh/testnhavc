const { query } = require("./db");
const { getCoins, addCoins, formatCoins } = require("./coins");

const COOLDOWN_MS = 6 * 60 * 60 * 1000;
const MIN = 1000;
const MAX = 10000;

let inited = false;
async function ensureSchema() {
        if (inited) return;
        await query(`ALTER TABLE user_coins ADD COLUMN IF NOT EXISTS last_kiemtien TIMESTAMP`);
        inited = true;
}

const JOBS = [
        "bán vé số", "sửa xe", "lập trình thuê", "chạy Grab", "đầu bếp",
        "thợ hồ", "shipper", "phụ quán cà phê", "thợ sửa ống nước",
        "streamer", "bán hàng online", "nội trợ", "bán hoa",
        "gánh team Yasuo", "đi tu kiếm công đức", "đào mỏ",
        "bán dạo", "viết content", "làm YouTuber", "câu cá ven sông",
        "làm KOL TikTok", "trợ giảng tiếng Anh", "phụ hồ công trình",
        "phục vụ nhà hàng", "designer freelance", "test game",
        "đi hát đám cưới", "bốc vác chợ đêm", "làm bảo vệ ca đêm",
        "trồng rau bán",
];

function formatRemain(ms) {
        const m = Math.floor(ms / 60000);
        const h = Math.floor(m / 60);
        const mm = m % 60;
        if (h > 0) return `${h} giờ ${mm} phút`;
        const s = Math.floor((ms % 60000) / 1000);
        return `${mm} phút ${s} giây`;
}

async function handleKiemtien(message) {
        if (!message.guild) return;
        await ensureSchema();
        const gid = message.guild.id;
        const uid = message.author.id;
        await getCoins(gid, uid);

        const r = await query(
                `SELECT last_kiemtien FROM user_coins WHERE guild_id=$1 AND user_id=$2`,
                [gid, uid]
        );
        const last = r.rows[0]?.last_kiemtien ? new Date(r.rows[0].last_kiemtien).getTime() : 0;
        const now = Date.now();
        const elapsed = now - last;
        if (elapsed < COOLDOWN_MS) {
                return message.reply(
                        `⏳ Bạn đã đi làm rồi, hãy nghỉ ngơi và quay lại sau **${formatRemain(COOLDOWN_MS - elapsed)}**.`
                );
        }

        const amount = Math.floor(Math.random() * (MAX - MIN + 1)) + MIN;
        const job = JOBS[Math.floor(Math.random() * JOBS.length)];
        await query(
                `UPDATE user_coins SET coins = coins + $3, last_kiemtien = NOW()
                 WHERE guild_id=$1 AND user_id=$2`,
                [gid, uid, amount]
        );
        const total = await getCoins(gid, uid);
        return message.reply(
                `💼 Bạn đi **${job}** và kiếm được **${formatCoins(amount)} xu**!\n` +
                `🪙 Số dư hiện tại: **${formatCoins(total)} xu**\n` +
                `⏰ Quay lại sau 6 giờ để làm tiếp.`
        );
}

module.exports = { handleKiemtien };
