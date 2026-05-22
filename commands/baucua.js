const {
        EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder,
        ModalBuilder, TextInputBuilder, TextInputStyle,
} = require("discord.js");
const { getCoins, trySpend, addCoins, formatCoins } = require("./coins");

const FACES = [
        { id: "nai",  name: "Nai",  emoji: "🦌" },
        { id: "bau",  name: "Bầu",  emoji: "🎃" },
        { id: "ga",   name: "Gà",   emoji: "🐓" },
        { id: "ca",   name: "Cá",   emoji: "🐟" },
        { id: "cua",  name: "Cua",  emoji: "🦀" },
        { id: "tom",  name: "Tôm",  emoji: "🦐" },
];
const FACE_BY_ID = Object.fromEntries(FACES.map(f => [f.id, f]));

const MIN_BET = 100;
const MAX_BET = 250000;
const COUNTDOWN_MS = 60000;

// One game per channel
// bets: Map<userId, Map<faceId, amount>>  (mỗi người có thể đặt nhiều cửa)
const games = new Map();

function makeIntroEmbed(endsAt) {
        const remain = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
        return new EmbedBuilder()
                .setColor(0x57b9ff)
                .setTitle("🎲 Bầu Cua Tôm Cá — Nhà cái đến từ Việt Nam! 🎲")
                .setDescription(
                        `Chọn **bầu, cua, tôm, cá, gà, hoặc nai** để đặt cược. Bạn có thể đặt **nhiều cửa** trong cùng 1 ván! Sau khi chọn, hãy nhập số xu bạn muốn cược (tối đa **${formatCoins(MAX_BET)}** 🪙/cửa).\n` +
                        `Nếu bot đứng, hãy sử dụng lại lệnh để tiếp tục.\n\n` +
                        `⚠️ **LƯU Ý:** Không spam bấm nút để tránh lặp form làm đơn tiền cược!\n` +
                        `Trò chơi sẽ bắt đầu ngay lập tức và đếm ngược **${Math.round(COUNTDOWN_MS/1000)} giây**.\n\n` +
                        `⏳ Còn lại: **${remain}s**`
                );
}

function makeButtons() {
        const row1 = new ActionRowBuilder().addComponents(
                FACES.slice(0, 3).map(f =>
                        new ButtonBuilder()
                                .setCustomId(`baucua_bet_${f.id}`)
                                .setLabel(f.name)
                                .setEmoji(f.emoji)
                                .setStyle(ButtonStyle.Primary)
                )
        );
        const row2 = new ActionRowBuilder().addComponents(
                FACES.slice(3).map(f =>
                        new ButtonBuilder()
                                .setCustomId(`baucua_bet_${f.id}`)
                                .setLabel(f.name)
                                .setEmoji(f.emoji)
                                .setStyle(ButtonStyle.Primary)
                )
        );
        return [row1, row2];
}

async function startBauCua(message) {
        const channelId = message.channel.id;
        if (games.has(channelId)) {
                return message.channel.send("⏳ Đang có ván bầu cua diễn ra tại kênh này, hãy đợi kết thúc!");
        }
        const endsAt = Date.now() + COUNTDOWN_MS;
        const game = {
                guildId: message.guild.id,
                channelId,
                bets: new Map(),
                endsAt,
                timer: null,
                message: null,
        };
        games.set(channelId, game);

        const msg = await message.channel.send({
                embeds: [makeIntroEmbed(endsAt)],
                components: makeButtons(),
        });
        game.message = msg;

        game.timer = setTimeout(() => endGame(channelId), COUNTDOWN_MS);
}

async function endGame(channelId) {
        const game = games.get(channelId);
        if (!game) return;
        games.delete(channelId);

        // Disable buttons
        try {
                await game.message.edit({ components: [] });
        } catch (_) {}

        // Roll 3 dice
        const dice = [0,0,0].map(() => FACES[Math.floor(Math.random() * FACES.length)]);
        const counts = {};
        dice.forEach(d => counts[d.id] = (counts[d.id] || 0) + 1);

        const diceLine = dice.map(d => `${d.emoji} **${d.name}**`).join("  •  ");

        if (game.bets.size === 0) {
                const embed = new EmbedBuilder()
                        .setColor(0x95a5a6)
                        .setTitle("🎲 Kết quả Bầu Cua")
                        .setDescription(`${diceLine}\n\n_Không có ai đặt cược. Ván này huỷ._`);
                await game.message.channel.send({ embeds: [embed] });
                return;
        }

        // Compute payouts
        const lines = [];
        for (const [userId, userBets] of game.bets) {
                let totalStake = 0;
                let totalPayout = 0;
                const parts = [];
                for (const [faceId, amount] of userBets) {
                        totalStake += amount;
                        const match = counts[faceId] || 0;
                        if (match > 0) {
                                const payout = amount * (match + 1);
                                totalPayout += payout;
                                parts.push(`${FACE_BY_ID[faceId].emoji}${formatCoins(amount)}✅×${match}`);
                        } else {
                                parts.push(`${FACE_BY_ID[faceId].emoji}${formatCoins(amount)}❌`);
                        }
                }
                if (totalPayout > 0) await addCoins(game.guildId, userId, totalPayout);
                const net = totalPayout - totalStake;
                const result = net >= 0
                        ? `thắng **+${formatCoins(net)}** 🪙`
                        : `thua **${formatCoins(net)}** 🪙`;
                lines.push(`<@${userId}> ${parts.join(" ")} → ${result}`);
        }

        const embed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle("🎲 Kết quả Bầu Cua")
                .setDescription(`Xúc xắc: ${diceLine}\n\n**Tổng kết:**\n${lines.join("\n")}`)
                .setFooter({ text: "Dùng !baucua để chơi ván mới • !xu để xem số dư" });

        await game.message.channel.send({ embeds: [embed] });
}

async function handleButton(interaction) {
        if (!interaction.customId.startsWith("baucua_bet_")) return false;
        const faceId = interaction.customId.replace("baucua_bet_", "");
        const face = FACE_BY_ID[faceId];
        if (!face) return true;

        const game = games.get(interaction.channel.id);
        if (!game) {
                await interaction.reply({ content: "❌ Ván này đã kết thúc.", ephemeral: true });
                return true;
        }
        const userBets = game.bets.get(interaction.user.id);
        if (userBets && userBets.has(faceId)) {
                await interaction.reply({ content: `❌ Bạn đã cược ${face.emoji} **${face.name}** ván này rồi! Hãy chọn cửa khác.`, ephemeral: true });
                return true;
        }

        const balance = await getCoins(interaction.guild.id, interaction.user.id);
        if (balance < MIN_BET) {
                await interaction.reply({ content: `❌ Bạn không đủ xu để cược (tối thiểu ${formatCoins(MIN_BET)} 🪙). Số dư: ${formatCoins(balance)} 🪙.\nDùng \`!daily\` để nhận xu hằng ngày.`, ephemeral: true });
                return true;
        }

        const modal = new ModalBuilder()
                .setCustomId(`baucua_modal_${faceId}`)
                .setTitle(`Cược ${face.name} ${face.emoji}`);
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
        if (!interaction.customId.startsWith("baucua_modal_")) return false;
        const faceId = interaction.customId.replace("baucua_modal_", "");
        const face = FACE_BY_ID[faceId];
        if (!face) return true;

        const game = games.get(interaction.channel.id);
        if (!game) {
                await interaction.reply({ content: "❌ Ván này đã kết thúc trước khi bạn kịp đặt cược.", ephemeral: true });
                return true;
        }
        const existing = game.bets.get(interaction.user.id);
        if (existing && existing.has(faceId)) {
                await interaction.reply({ content: `❌ Bạn đã cược ${face.emoji} **${face.name}** rồi!`, ephemeral: true });
                return true;
        }

        const raw = interaction.fields.getTextInputValue("amount").trim().replace(/[.,_\s]/g, "");
        const amount = parseInt(raw, 10);
        if (!Number.isFinite(amount) || amount < MIN_BET) {
                await interaction.reply({ content: `❌ Số xu không hợp lệ (tối thiểu ${formatCoins(MIN_BET)}).`, ephemeral: true });
                return true;
        }
        if (amount > MAX_BET) {
                await interaction.reply({ content: `❌ Tối đa ${formatCoins(MAX_BET)} 🪙/ván.`, ephemeral: true });
                return true;
        }

        const remaining = await trySpend(interaction.guild.id, interaction.user.id, amount);
        if (remaining === null) {
                const bal = await getCoins(interaction.guild.id, interaction.user.id);
                await interaction.reply({ content: `❌ Không đủ xu. Số dư: ${formatCoins(bal)} 🪙.`, ephemeral: true });
                return true;
        }

        let userBets = game.bets.get(interaction.user.id);
        if (!userBets) {
                userBets = new Map();
                game.bets.set(interaction.user.id, userBets);
        }
        userBets.set(faceId, amount);

        await interaction.reply({
                content: `✅ Đã cược **${formatCoins(amount)}** 🪙 vào ${face.emoji} **${face.name}**. Số dư còn: **${formatCoins(remaining)}** 🪙.`,
                ephemeral: true,
        });

        // Public announcement
        try {
                await game.message.channel.send({
                        content: `🎯 <@${interaction.user.id}> đã cược **${formatCoins(amount)}** 🪙 vào ${face.emoji} **${face.name}**!`,
                        allowedMentions: { users: [] },
                });
        } catch (_) {}

        return true;
}

module.exports = { startBauCua, handleButton, handleModal };
