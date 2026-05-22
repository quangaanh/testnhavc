const { query } = require("./db");

const cache = new Map();
let initialized = false;

async function init() {
        const r = await query(`SELECT guild_id, music, noitu, welcome, check_ch, bye, baucua, taixiu, masoi, tiktok, bacay FROM channels`);
        for (const row of r.rows) {
                cache.set(row.guild_id, {
                        music: row.music,
                        noitu: row.noitu,
                        welcome: row.welcome,
                        check: row.check_ch,
                        bye: row.bye,
                        baucua: row.baucua,
                        taixiu: row.taixiu,
                        masoi: row.masoi,
                        tiktok: row.tiktok,
                        bacay: row.bacay,
                });
        }
        initialized = true;
        console.log(`[Channels] Loaded ${cache.size} guild(s) from DB`);
}

function getGuildChannels(guildId) {
        if (!cache.has(guildId)) {
                cache.set(guildId, { music: null, noitu: null, welcome: null, check: null, bye: null, baucua: null, taixiu: null, masoi: null, tiktok: null, bacay: null });
        }
        return cache.get(guildId);
}

async function saveGuildChannels(guildId) {
        const gc = getGuildChannels(guildId);
        try {
                await query(
                        `INSERT INTO channels (guild_id, music, noitu, welcome, check_ch, bye, baucua, taixiu, masoi, tiktok, bacay) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                         ON CONFLICT (guild_id) DO UPDATE SET music=EXCLUDED.music, noitu=EXCLUDED.noitu, welcome=EXCLUDED.welcome, check_ch=EXCLUDED.check_ch, bye=EXCLUDED.bye, baucua=EXCLUDED.baucua, taixiu=EXCLUDED.taixiu, masoi=EXCLUDED.masoi, tiktok=EXCLUDED.tiktok, bacay=EXCLUDED.bacay`,
                        [guildId, gc.music, gc.noitu, gc.welcome, gc.check, gc.bye, gc.baucua, gc.taixiu, gc.masoi, gc.tiktok, gc.bacay]
                );
        } catch (e) { console.error("[Channels] save:", e.message); }
}

module.exports = { init, getGuildChannels, saveGuildChannels, isInitialized: () => initialized };
