const {
        EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder,
        ModalBuilder, TextInputBuilder, TextInputStyle,
} = require("discord.js");
const { getCoins, trySpend, addCoins, formatCoins } = require("./coins");

const MIN_BET = 100;
const MAX_BET = 250000;
const COUNTDOWN_MS = 60000;

const DICE_EMOJI = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

// betKey: 'tai' | 'xiu' | 'chan' | 'le' | 'n3'..'n18'
// Payout multiplier (returned including original stake): match → amount * payoutMul
const BET_DEFS = {
        tai:  { label: "Tài (11-18)", short: "Tài",  emoji: "🔴", payoutMul: 2 },
        xiu:  { label: "Xỉu (3-10)",  short: "Xỉu",  emoji: "🔵", payoutMul: 2 },
        chan: { label: "Chẵn",        short: "Chẵn", emoji: "⚪", payoutMul: 2 },
        le:   { label: "Lẻ",          short: "Lẻ",   emoji: "⚫", payoutMul: 2 },
};
for (let n = 3; n <= 18; n++) {
        BET_DEFS[`n${n}`] = { label: `Số ${n}`, short: `Số ${n}`, emoji: "🎯", payoutMul: 11 };
}

const games = new Map(); // channelId -> { guildId, bets: Map<userId, Map<betKey,amount>>, endsAt, timer, message }

function makeIntroEmbed() {
        return new EmbedBuilder()
                .setColor(0xff6b35)
                .setTitle("🎲 Tài Xỉu Nèkó — Nhà cái đến từ Châu Á! 🎲")
                .setDescription(
                        `Chọn **Tài (11-18)**, **Xỉu (3-10)**, **Chẵn/Lẻ** hoặc **số cụ thể (3-18)** để đặt cược.\n` +
                        `Sau khi chọn, nhập số xu bạn muốn cược (tối đa **${formatCoins(MAX_BET)}** 🪙/cửa).\n\n` +
                        `**Tỉ lệ trả thưởng:**\n` +
                        `• Tài / Xỉu / Chẵn / Lẻ: **1 : 1**\n` +
                        `• Số cụ thể (3-18): **1 : 10**\n\n` +
                        `Nếu bot đứng, hãy sử dụng lại lệnh để tiếp tục.\n` +
                        `⚠️ **LƯU Ý:** Không spam bấm nút để tránh lặp form làm đơn tiền cược!\n` +
                        `Trò chơi sẽ bắt đầu ngay lập tức và đếm ngược **${Math.round(COUNTDOWN_MS/1000)} giây**.`
                );
}

function makeButtons() {
        const rows = [];
        rows.push(new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId("taixiu_bet_xiu").setLabel("Xỉu (3-10)").setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId("taixiu_bet_tai").setLabel("Tài (11-18)").setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId("taixiu_bet_chan").setLabel("Chẵn").setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId("taixiu_bet_le").setLabel("Lẻ").setStyle(ButtonStyle.Secondary),
        ));
        // 16 number buttons (3-18) → 4 rows of 5 then 1 of 4 ... but max 5 rows total incl. first row
        // We have 4 rows left → max 20 buttons. We have 16 → 4 rows: [3-7],[8-12],[13-17],[18]
        for (let start = 3; start <= 18; start += 5) {
                const row = new ActionRowBuilder();
                for (let n = start; n < start + 5 && n <= 18; n++) {
                        row.addComponents(
                                new ButtonBuilder().setCustomId(`taixiu_bet_n${n}`).setLabel(`Số ${n}`).setStyle(ButtonStyle.Primary)
                        );
                }
                rows.push(row);
        }
        return rows;
}

async function startTaiXiu(message) {
        const channelId = message.channel.id;
        if (games.has(channelId)) {
                return message.channel.send("⏳ Đang có ván **Tài Xỉu** diễn ra tại kênh này, hãy đợi kết thúc!");
        }
        const endsAt = Date.now() + COUNTDOWN_MS;
        const game = { guildId: message.guild.id, channelId, bets: new Map(), endsAt, timer: null, message: null, countdownTimer: null };
        games.set(channelId, game);

        const msg = await message.channel.send({
                embeds: [makeIntroEmbed()],
                components: makeButtons(),
        });
        game.message = msg;

        // Countdown notice
        const countdownMsg = await message.channel.send(`⏳ Đếm ngược: **${Math.round(COUNTDOWN_MS/1000)} giây**`);
        game.countdownMsg = countdownMsg;
        const tick = async () => {
                const remain = Math.max(0, Math.round((game.endsAt - Date.now()) / 1000));
                if (remain <= 0) return;
                try { await countdownMsg.edit(`⏳ Đếm ngược: **${remain} giây**`); } catch (_) {}
        };
        game.countdownTimer = setInterval(tick, 10000);

        game.timer = setTimeout(() => endGame(channelId), COUNTDOWN_MS);
}

async function endGame(channelId) {
        const game = games.get(channelId);
        if (!game) return;
        games.delete(channelId);
        if (game.countdownTimer) clearInterval(game.countdownTimer);

        try { await game.message.edit({ components: [] }); } catch (_) {}
        try { await game.countdownMsg.delete(); } catch (_) {}

        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const d3 = 1 + Math.floor(Math.random() * 6);
        const sum = d1 + d2 + d3;
        const isTai = sum >= 11 && sum <= 18;
        const isXiu = sum >= 3 && sum <= 10;
        const isChan = sum % 2 === 0;

        const diceLine = `${DICE_EMOJI[d1]} ${DICE_EMOJI[d2]} ${DICE_EMOJI[d3]}  =  **${sum}**`;
        const tx = isTai ? "🔴 Tài" : "🔵 Xỉu";
        const cl = isChan ? "Chẵn" : "Lẻ";

        if (game.bets.size === 0) {
                const embed = new EmbedBuilder().setColor(0x95a5a6).setTitle("🎲 Kết quả Tài Xỉu")
                        .setDescription(`${diceLine}\nTài/Xỉu: **${tx}**  •  Chẵn/Lẻ: **${cl}**\n\n_Không có ai đặt cược. Ván này huỷ._`);
                await game.message.channel.send({ embeds: [embed] });
                return;
        }

        const isWin = (betKey) => {
                if (betKey === "tai") return isTai;
                if (betKey === "xiu") return isXiu;
                if (betKey === "chan") return isChan;
                if (betKey === "le") return !isChan;
                if (betKey.startsWith("n")) return parseInt(betKey.slice(1), 10) === sum;
                return false;
        };

        const lines = [];
        for (const [userId, userBets] of game.bets) {
                let totalStake = 0, totalPayout = 0;
                const parts = [];
                for (const [betKey, amount] of userBets) {
                        totalStake += amount;
                        const def = BET_DEFS[betKey];
                        if (isWin(betKey)) {
                                const payout = amount * def.payoutMul;
                                totalPayout += payout;
                                parts.push(`${def.short} **${formatCoins(amount)}** ✅`);
                        } else {
                                parts.push(`${def.short} **${formatCoins(amount)}** ❌`);
                        }
                }
                if (totalPayout > 0) await addCoins(game.guildId, userId, totalPayout);
                const net = totalPayout - totalStake;
                const result = net > 0 ? `thắng **+${formatCoins(net)}** 🪙`
                              : net < 0 ? `thua **${formatCoins(net)}** 🪙`
                              : `hoà vốn`;
                lines.push(`<@${userId}> ${parts.join(" • ")} → ${result}`);
        }

        const embed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle("🎲 Kết quả Tài Xỉu")
                .setDescription(
                        `**Xúc xắc:** ${diceLine}\n` +
                        `**Tài/Xỉu:** ${tx}  •  **Chẵn/Lẻ:** ${cl}\n\n` +
                        `**Tổng kết:**\n${lines.join("\n")}`
                )
                .setFooter({ text: "Dùng !taixiu để chơi ván mới • !xu để xem số dư" });

        await game.message.channel.send({ embeds: [embed] });
}

async function handleButton(interaction) {
        if (!interaction.customId.startsWith("taixiu_bet_")) return false;
        const betKey = interaction.customId.replace("taixiu_bet_", "");
        const def = BET_DEFS[betKey];
        if (!def) return true;

        const game = games.get(interaction.channel.id);
        if (!game) {
                await interaction.reply({ content: "❌ Ván này đã kết thúc.", ephemeral: true });
                return true;
        }
        const userBets = game.bets.get(interaction.user.id);
        if (userBets && userBets.has(betKey)) {
                await interaction.reply({ content: `❌ Bạn đã cược **${def.label}** rồi! Hãy chọn cửa khác.`, ephemeral: true });
                return true;
        }

        const balance = await getCoins(interaction.guild.id, interaction.user.id);
        if (balance < MIN_BET) {
                await interaction.reply({ content: `❌ Bạn không đủ xu (tối thiểu ${formatCoins(MIN_BET)} 🪙). Số dư: ${formatCoins(balance)} 🪙. Dùng \`!daily\` để nhận xu.`, ephemeral: true });
                return true;
        }

        const modal = new ModalBuilder()
                .setCustomId(`taixiu_modal_${betKey}`)
                .setTitle(`Cược ${def.short}`);
        const input = new TextInputBuilder()
                .setCustomId("amount")
                .setLabel(`Số xu cược (tối đa ${formatCoins(Math.min(MAX_BET, balance))})`)
                .setStyle(TextInputStyle.Short)
                .setPlaceholder(`Số dư: ${formatCoins(balance)} 🪙`)
                .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
        return true;
}

async function handleModal(interaction) {
        if (!interaction.customId.startsWith("taixiu_modal_")) return false;
        const betKey = interaction.customId.replace("taixiu_modal_", "");
        const def = BET_DEFS[betKey];
        if (!def) return true;

        const game = games.get(interaction.channel.id);
        if (!game) {
                await interaction.reply({ content: "❌ Ván này đã kết thúc trước khi bạn kịp đặt cược.", ephemeral: true });
                return true;
        }
        const existing = game.bets.get(interaction.user.id);
        if (existing && existing.has(betKey)) {
                await interaction.reply({ content: `❌ Bạn đã cược **${def.label}** rồi!`, ephemeral: true });
                return true;
        }

        const raw = interaction.fields.getTextInputValue("amount").trim().replace(/[.,_\s]/g, "");
        const amount = parseInt(raw, 10);
        if (!Number.isFinite(amount) || amount < MIN_BET) {
                await interaction.reply({ content: `❌ Số xu không hợp lệ (tối thiểu ${formatCoins(MIN_BET)}).`, ephemeral: true });
                return true;
        }
        if (amount > MAX_BET) {
                await interaction.reply({ content: `❌ Tối đa ${formatCoins(MAX_BET)} 🪙/cửa.`, ephemeral: true });
                return true;
        }

        const remaining = await trySpend(interaction.guild.id, interaction.user.id, amount);
        if (remaining === null) {
                const bal = await getCoins(interaction.guild.id, interaction.user.id);
                await interaction.reply({ content: `❌ Không đủ xu. Số dư: ${formatCoins(bal)} 🪙.`, ephemeral: true });
                return true;
        }

        let userBets = game.bets.get(interaction.user.id);
        if (!userBets) { userBets = new Map(); game.bets.set(interaction.user.id, userBets); }
        userBets.set(betKey, amount);

        await interaction.reply({
                content: `✅ Đã cược **${formatCoins(amount)}** 🪙 vào **${def.label}**. Số dư còn: **${formatCoins(remaining)}** 🪙.`,
                ephemeral: true,
        });

        try {
                await game.message.channel.send({
                        content: `🎯 <@${interaction.user.id}> đã cược **${formatCoins(amount)}** 🪙 vào **${def.label}**!`,
                        allowedMentions: { users: [] },
                });
        } catch (_) {}

        return true;
}

module.exports = { startTaiXiu, handleButton, handleModal };
