const { query } = require("./db");

const STARTING_COINS = 10000;
const DAILY_REWARD = 5000;
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

async function getCoins(guildId, userId) {
        const r = await query(
                `SELECT coins FROM user_coins WHERE guild_id=$1 AND user_id=$2`,
                [guildId, userId]
        );
        if (r.rows.length === 0) {
                await query(
                        `INSERT INTO user_coins (guild_id, user_id, coins) VALUES ($1,$2,$3)
                         ON CONFLICT (guild_id, user_id) DO NOTHING`,
                        [guildId, userId, STARTING_COINS]
                );
                return STARTING_COINS;
        }
        return Number(r.rows[0].coins);
}

async function addCoins(guildId, userId, delta) {
        await getCoins(guildId, userId);
        const r = await query(
                `UPDATE user_coins SET coins = coins + $3 WHERE guild_id=$1 AND user_id=$2 RETURNING coins`,
                [guildId, userId, delta]
        );
        return Number(r.rows[0].coins);
}

async function trySpend(guildId, userId, amount) {
        await getCoins(guildId, userId);
        const r = await query(
                `UPDATE user_coins SET coins = coins - $3
                 WHERE guild_id=$1 AND user_id=$2 AND coins >= $3
                 RETURNING coins`,
                [guildId, userId, amount]
        );
        if (r.rows.length === 0) return null;
        return Number(r.rows[0].coins);
}

async function claimDaily(guildId, userId) {
        await getCoins(guildId, userId);
        const r = await query(
                `SELECT last_daily FROM user_coins WHERE guild_id=$1 AND user_id=$2`,
                [guildId, userId]
        );
        const last = r.rows[0]?.last_daily ? new Date(r.rows[0].last_daily).getTime() : 0;
        const now = Date.now();
        if (now - last < DAILY_COOLDOWN_MS) {
                return { ok: false, remainingMs: DAILY_COOLDOWN_MS - (now - last) };
        }
        const upd = await query(
                `UPDATE user_coins SET coins = coins + $3, last_daily = NOW()
                 WHERE guild_id=$1 AND user_id=$2 RETURNING coins`,
                [guildId, userId, DAILY_REWARD]
        );
        return { ok: true, reward: DAILY_REWARD, total: Number(upd.rows[0].coins) };
}

function formatCoins(n) {
        return Number(n).toLocaleString("vi-VN");
}

module.exports = { getCoins, addCoins, trySpend, claimDaily, formatCoins, STARTING_COINS, DAILY_REWARD };
