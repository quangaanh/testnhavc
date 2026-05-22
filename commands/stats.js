const { query } = require("./db");

function getToday() {
        return new Date().toISOString().slice(0, 10);
}

async function recordMessage(guildId, userId) {
        try {
                await query(
                        `INSERT INTO message_stats (guild_id, user_id, day, count) VALUES ($1,$2,$3,1)
                         ON CONFLICT (guild_id,user_id,day) DO UPDATE SET count = message_stats.count + 1`,
                        [guildId, userId, getToday()]
                );
        } catch (e) { console.error("[stats] recordMessage:", e.message); }
}

const voiceSessions = new Map();

function voiceJoin(guildId, userId) {
        voiceSessions.set(`${guildId}:${userId}`, Date.now());
}

async function voiceLeave(guildId, userId) {
        const key = `${guildId}:${userId}`;
        const joinTime = voiceSessions.get(key);
        if (!joinTime) return;
        voiceSessions.delete(key);
        const seconds = Math.floor((Date.now() - joinTime) / 1000);
        if (seconds < 5) return;
        try {
                await query(
                        `INSERT INTO voice_stats (guild_id, user_id, day, seconds) VALUES ($1,$2,$3,$4)
                         ON CONFLICT (guild_id,user_id,day) DO UPDATE SET seconds = voice_stats.seconds + EXCLUDED.seconds`,
                        [guildId, userId, getToday(), seconds]
                );
        } catch (e) { console.error("[stats] voiceLeave:", e.message); }
}

async function sumDays(guildId, userId, type, days) {
        const table = type === "voice" ? "voice_stats" : "message_stats";
        const col = type === "voice" ? "seconds" : "count";
        const r = await query(
                `SELECT COALESCE(SUM(${col}),0)::int AS total FROM ${table}
                 WHERE guild_id=$1 AND user_id=$2 AND day >= CURRENT_DATE - ($3::int - 1)`,
                [guildId, userId, days]
        );
        return r.rows[0].total;
}

async function getRank(guildId, userId, type) {
        const table = type === "voice" ? "voice_stats" : "message_stats";
        const col = type === "voice" ? "seconds" : "count";
        const r = await query(
                `WITH totals AS (
                        SELECT user_id, COALESCE(SUM(${col}),0)::int AS score
                        FROM ${table} WHERE guild_id=$1
                        GROUP BY user_id
                ), ranked AS (
                        SELECT user_id, RANK() OVER (ORDER BY score DESC) AS rnk, COUNT(*) OVER () AS total
                        FROM totals WHERE score > 0
                )
                SELECT rnk, total FROM ranked WHERE user_id=$2`,
                [guildId, userId]
        );
        if (r.rows.length === 0) {
                const t = await query(`SELECT COUNT(DISTINCT user_id)::int AS total FROM ${table} WHERE guild_id=$1`, [guildId]);
                return { rank: (t.rows[0].total || 0) + 1, total: t.rows[0].total || 0 };
        }
        return { rank: parseInt(r.rows[0].rnk), total: parseInt(r.rows[0].total) };
}

async function getDailyArray(guildId, userId, type, days) {
        const table = type === "voice" ? "voice_stats" : "message_stats";
        const col = type === "voice" ? "seconds" : "count";
        const r = await query(
                `SELECT day, ${col} AS v FROM ${table}
                 WHERE guild_id=$1 AND user_id=$2 AND day >= CURRENT_DATE - ($3::int - 1)`,
                [guildId, userId, days]
        );
        const map = {};
        for (const row of r.rows) {
                const d = row.day instanceof Date ? row.day.toISOString().slice(0, 10) : String(row.day).slice(0, 10);
                map[d] = parseInt(row.v);
        }
        const arr = [];
        const now = new Date();
        for (let i = days - 1; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - i);
                arr.push(map[d.toISOString().slice(0, 10)] || 0);
        }
        return arr;
}

module.exports = { recordMessage, voiceJoin, voiceLeave, sumDays, getRank, getDailyArray };
