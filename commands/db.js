const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on("error", (err) => console.error("[DB] pool error:", err.message));

async function query(text, params) {
        const res = await pool.query(text, params);
        return res;
}

async function initSchema() {
        await query(`CREATE TABLE IF NOT EXISTS channels (
                guild_id TEXT PRIMARY KEY,
                music TEXT, noitu TEXT, welcome TEXT, check_ch TEXT, bye TEXT,
                baucua TEXT, taixiu TEXT, masoi TEXT, tiktok TEXT, bacay TEXT
        )`);
        await query(`CREATE TABLE IF NOT EXISTS user_coins (
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                coins BIGINT NOT NULL DEFAULT 0,
                last_daily TIMESTAMP,
                last_kiemtien TIMESTAMP,
                PRIMARY KEY (guild_id, user_id)
        )`);
        await query(`CREATE TABLE IF NOT EXISTS message_stats (
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                day DATE NOT NULL,
                count INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (guild_id, user_id, day)
        )`);
        await query(`CREATE TABLE IF NOT EXISTS voice_stats (
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                day DATE NOT NULL,
                seconds INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (guild_id, user_id, day)
        )`);
        await query(`CREATE TABLE IF NOT EXISTS noitu_state (
                guild_id TEXT PRIMARY KEY,
                data JSONB NOT NULL,
                updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        )`);
        console.log("[DB] Schema initialized");
}

module.exports = { pool, query, initSchema };