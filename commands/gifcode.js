// Hệ thống Gift Code
// - Admin (id 1135755772127629545) DM bot: !gifcode <tiền> <lượt> → tạo & broadcast
// - Admin DM bot: !gifcode check → xem các code còn hoạt động
// - Trong kênh: !gifcode → nút "Nhập gifcode" → modal nhập code → cộng xu trong guild đó
// - Admin DM bot: !addtien <tiền> <userId> → cộng xu cho user trên tất cả guild bot ở chung
const {
        EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
        ModalBuilder, TextInputBuilder, TextInputStyle,
} = require("discord.js");
const { query } = require("./db");
const { addCoins } = require("./coins");

const ADMIN_ID = "1135755772127629545";

// Tự tạo schema khi load module — đảm bảo (code, user_id) là PRIMARY KEY (chống double-redeem)
(async () => {
        try {
                await query(`CREATE TABLE IF NOT EXISTS gifcodes (
                        code text PRIMARY KEY,
                        amount bigint NOT NULL,
                        uses_total int NOT NULL,
                        uses_remaining int NOT NULL,
                        created_by text NOT NULL,
                        created_at timestamptz DEFAULT NOW()
                )`);
                await query(`CREATE TABLE IF NOT EXISTS gifcode_uses (
                        code text NOT NULL,
                        user_id text NOT NULL,
                        used_at timestamptz DEFAULT NOW(),
                        PRIMARY KEY (code, user_id)
                )`);
        } catch (e) { console.error("[Gifcode] init schema:", e.message); }
})();

function isAdmin(userId) { return String(userId) === ADMIN_ID; }
function fmt(n) { return Number(n).toLocaleString("vi-VN"); }

function genCode(len = 10) {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let s = ""; for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
        return s;
}

function parseAmount(s) {
        if (!s) return 0;
        s = String(s).toLowerCase().replace(/[.,\s]/g, "");
        if (/^\d+$/.test(s)) return parseInt(s, 10);
        const m = s.match(/^(\d+)(k|m|b)(\d?)$/);
        if (!m) return 0;
        const unit = { k: 1e3, m: 1e6, b: 1e9 }[m[2]];
        return Math.floor(parseInt(m[1], 10) * unit + (m[3] ? parseInt(m[3], 10) * unit / 10 : 0));
}

async function createGifcode(amount, uses, creatorId) {
        const code = genCode();
        await query(
                `INSERT INTO gifcodes (code, amount, uses_total, uses_remaining, created_by) VALUES ($1,$2,$3,$3,$4)`,
                [code, amount, uses, String(creatorId)]
        );
        return code;
}

async function listActive() {
        const r = await query(`SELECT code, amount, uses_total, uses_remaining, created_at FROM gifcodes WHERE uses_remaining > 0 ORDER BY created_at DESC`);
        return r.rows;
}

async function deleteCode(code) {
        await query(`DELETE FROM gifcodes WHERE code=$1`, [code]);
        await query(`DELETE FROM gifcode_uses WHERE code=$1`, [code]);
}

// Atomic redeem: trừ 1 lượt nếu user chưa nhập & còn lượt
async function tryRedeem(code, guildId, userId) {
        code = String(code).toUpperCase().trim();
        const exists = await query(`SELECT amount, uses_remaining FROM gifcodes WHERE code=$1`, [code]);
        if (exists.rows.length === 0) return { ok: false, reason: "notfound" };
        const used = await query(`SELECT 1 FROM gifcode_uses WHERE code=$1 AND user_id=$2`, [code, String(userId)]);
        if (used.rows.length > 0) return { ok: false, reason: "used" };
        // Trừ atomic: chỉ trừ nếu còn lượt
        const upd = await query(
                `UPDATE gifcodes SET uses_remaining = uses_remaining - 1
                 WHERE code=$1 AND uses_remaining > 0
                 RETURNING uses_remaining, amount`,
                [code]
        );
        if (upd.rows.length === 0) return { ok: false, reason: "out" };
        try {
                await query(`INSERT INTO gifcode_uses (code, user_id) VALUES ($1,$2)`, [code, String(userId)]);
        } catch (e) {
                // unique conflict → user đã nhập song song
                await query(`UPDATE gifcodes SET uses_remaining = uses_remaining + 1 WHERE code=$1`, [code]);
                return { ok: false, reason: "used" };
        }
        const amount = Number(upd.rows[0].amount);
        await addCoins(guildId, userId, amount);
        // Hết lượt → xoá
        if (Number(upd.rows[0].uses_remaining) <= 0) await deleteCode(code);
        return { ok: true, amount, remaining: Number(upd.rows[0].uses_remaining) };
}

// ─── Handle DM commands (gifcode create / check / addtien) ───
async function handleDM(message, client) {
        const text = (message.content || "").trim();
        if (!text.startsWith("!")) return false;
        const parts = text.slice(1).split(/\s+/);
        const cmd = parts[0].toLowerCase();
        const args = parts.slice(1);

        if (cmd !== "gifcode" && cmd !== "addtien") return false;
        if (!isAdmin(message.author.id)) {
                await message.reply("⛔ Chỉ admin bot mới dùng được lệnh này.");
                return true;
        }

        if (cmd === "gifcode") {
                if (args[0] === "check" || args[0] === "list") {
                        const codes = await listActive();
                        if (codes.length === 0) return void (await message.reply("📭 Không có gifcode nào đang hoạt động."));
                        const lines = codes.map(c => `🔑 \`${c.code}\` — **${fmt(c.amount)}** xu — còn **${c.uses_remaining}/${c.uses_total}** lượt`);
                        await message.reply({ embeds: [new EmbedBuilder().setColor(0xf59e0b).setTitle(`📋 Gifcode đang hoạt động (${codes.length})`).setDescription(lines.join("\n"))] });
                        return true;
                }
                if (args[0] === "del" || args[0] === "delete" || args[0] === "xoa" || args[0] === "xoá") {
                        if (args.length < 2) return void (await message.reply("❌ Dùng: `!gifcode del <MÃ>`"));
                        const out = [];
                        for (const c of args.slice(1)) {
                                const code = c.toUpperCase();
                                const r = await query(`SELECT 1 FROM gifcodes WHERE code=$1`, [code]);
                                if (r.rows.length === 0) out.push(`❌ \`${code}\` không có`);
                                else { await deleteCode(code); out.push(`🗑️ Đã xoá \`${code}\``); }
                        }
                        await message.reply(out.join("\n"));
                        return true;
                }
                // create: !gifcode <amount> <uses>
                if (args.length < 2) {
                        await message.reply(
                                "📖 **Hướng dẫn `!gifcode`**\n" +
                                "• `!gifcode <số xu> <số lượt>` — tạo gifcode mới (gửi cho mọi server)\n" +
                                "• `!gifcode check` — xem code còn hoạt động\n" +
                                "• `!gifcode del <MÃ>` — xoá thủ công\n\n" +
                                "Ví dụ: `!gifcode 50000 10`, `!gifcode 1m 5`"
                        );
                        return true;
                }
                const amount = parseAmount(args[0]);
                const uses = parseInt(args[1], 10);
                if (!amount || amount <= 0) return void (await message.reply("❌ Số xu không hợp lệ."));
                if (!uses || uses <= 0) return void (await message.reply("❌ Số lượt phải là số nguyên dương."));
                const code = await createGifcode(amount, uses, message.author.id);
                await message.reply({
                        embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle("🎁 Đã tạo gifcode!")
                                .setDescription(`🔑 Mã: \`${code}\`\n💰 Giá trị: **${fmt(amount)}** xu\n🔄 Lượt: **${uses}**\n\n📢 Đang gửi tới các server...`)],
                });
                // Broadcast
                let sent = 0, failed = 0;
                for (const guild of client.guilds.cache.values()) {
                        const ch = guild.systemChannel || guild.channels.cache.find(c => c.type === 0 && c.permissionsFor?.(guild.members.me)?.has("SendMessages"));
                        if (!ch) { failed++; continue; }
                        try {
                                await ch.send({
                                        embeds: [new EmbedBuilder().setColor(0xeab308).setTitle("🎁 GIFCODE MỚI!")
                                                .setDescription(`🔑 Mã: \`${code}\`\n💰 Giá trị: **${fmt(amount)}** xu\n🔄 Lượt: **${uses}**\n\n👉 Gõ \`!gifcode\` để nhập mã và nhận xu!`)],
                                });
                                sent++;
                        } catch (e) { failed++; }
                }
                await message.reply(`✅ Đã gửi đến **${sent}** server${failed ? ` (${failed} thất bại)` : ""}.`);
                return true;
        }

        if (cmd === "addtien") {
                // !addtien <amount> <userId>
                if (args.length < 2) return void (await message.reply("❌ Dùng: `!addtien <số xu> <id người dùng>`"));
                const amount = parseAmount(args[0]);
                const userId = args[1].replace(/[^0-9]/g, "");
                if (!amount || amount <= 0) return void (await message.reply("❌ Số xu không hợp lệ."));
                if (!userId) return void (await message.reply("❌ ID người dùng không hợp lệ."));
                let user = null;
                try { user = await client.users.fetch(userId); } catch (_) {}
                if (!user) return void (await message.reply("❌ Không tìm thấy người dùng này."));
                let credited = 0; const guildNames = [];
                for (const guild of client.guilds.cache.values()) {
                        try {
                                const m = await guild.members.fetch(userId).catch(() => null);
                                if (!m) continue;
                                await addCoins(guild.id, userId, amount);
                                credited++; guildNames.push(guild.name);
                        } catch (_) {}
                }
                if (credited === 0) return void (await message.reply(`❌ Người dùng **${user.username}** không có trong server nào của bot.`));
                await message.reply(`✅ Đã cộng **${fmt(amount)}** xu cho **${user.username}** ở ${credited} server: ${guildNames.map(n => `\`${n}\``).join(", ")}`);
                return true;
        }
        return false;
}

// ─── In-channel: !gifcode → nút mở modal ───
async function showRedeemButton(message) {
        const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId("gifcode_open").setLabel("🎁 Nhập gifcode").setStyle(ButtonStyle.Primary)
        );
        await message.reply({
                embeds: [new EmbedBuilder().setColor(0xeab308).setTitle("🎁 Gift Code")
                        .setDescription("Bấm nút bên dưới để nhập mã và nhận xu vào tài khoản của server này.")],
                components: [row],
        });
}

async function handleInteraction(interaction) {
        if (interaction.isButton() && interaction.customId === "gifcode_open") {
                const modal = new ModalBuilder().setCustomId("gifcode_submit").setTitle("🎁 Nhập gift code");
                modal.addComponents(new ActionRowBuilder().addComponents(
                        new TextInputBuilder().setCustomId("code").setLabel("Mã gifcode").setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder("VD: ABC123XYZ")
                ));
                await interaction.showModal(modal);
                return;
        }
}

async function handleModal(interaction) {
        if (interaction.customId !== "gifcode_submit") return;
        if (!interaction.guild) return interaction.reply({ content: "❌ Chỉ dùng trong server.", ephemeral: true });
        const code = interaction.fields.getTextInputValue("code").trim().toUpperCase();
        const res = await tryRedeem(code, interaction.guild.id, interaction.user.id);
        if (!res.ok) {
                const msg = {
                        notfound: "❌ Mã không tồn tại hoặc đã hết hạn.",
                        used: "❌ Bạn đã nhập mã này rồi.",
                        out: "❌ Mã đã hết lượt sử dụng.",
                }[res.reason] || "❌ Không thể nhận.";
                return interaction.reply({ content: msg, ephemeral: true });
        }
        await interaction.reply({ content: `🎉 Nhận thành công **${fmt(res.amount)}** xu từ mã \`${code}\`!`, ephemeral: true });
}

module.exports = { handleDM, showRedeemButton, handleInteraction, handleModal };
