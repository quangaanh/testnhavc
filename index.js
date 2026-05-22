require("dotenv").config();

const { PlayerManager } = require("ziplayer");
const { Client, GatewayIntentBits, Partials, ButtonBuilder, ButtonStyle, ActionRowBuilder, EmbedBuilder, PermissionFlagsBits, AttachmentBuilder } = require("discord.js");
const { SoundCloudPlugin, SpotifyPlugin } = require("@ziplayer/plugin");
const { YouTubeDistubePlugin } = require("./commands/youtubeDistube");
const { startGame, stopGame, handleGameMessage, showRanking, restoreStates } = require("./commands/noitu");
const { sendWelcome } = require("./commands/welcome");
const { sendGoodbye } = require("./commands/goodbye");
const { startBauCua, handleButton: baucuaButton, handleModal: baucuaModal } = require("./commands/baucua");
const { startTaiXiu, handleButton: taixiuButton, handleModal: taixiuModal } = require("./commands/taixiu");
const { startLobby: startMaSoi, handleInteraction: masoiInteraction, handleDM: masoiDM, helpEmbed: masoiHelp } = require("./commands/masoi");
const { sendRandomTikTok } = require("./commands/tiktok");
const { handleDownload } = require("./commands/downloader");
const { startLobby: startBaCay, handleInteraction: bacayInteraction, handleModal: bacayModal, cancelCommand: bacayCancel } = require("./commands/bacay");
const gifcodeMod = require("./commands/gifcode");
const helpMod = require("./commands/help");
const modMod = require("./commands/moderation");
const reportMod = require("./commands/report");
const feedbackMod = require("./commands/feedback");
const kiemtienMod = require("./commands/kiemtien");
const { getCoins, claimDaily, formatCoins } = require("./commands/coins");
const { recordMessage, voiceJoin, voiceLeave, sumDays, getRank, getDailyArray } = require("./commands/stats");
const { renderStatsCard } = require("./commands/renderStats");
const channelsDb = require("./commands/channels");
const slashMod = require("./commands/slash");
const prefix = "!";

const client = new Client({
        intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.GuildMembers,
                GatewayIntentBits.GuildVoiceStates,
                GatewayIntentBits.MessageContent,
                GatewayIntentBits.DirectMessages,
        ],
        partials: [Partials.Channel, Partials.Message],
});

const manager = new PlayerManager({
        plugins: [new YouTubeDistubePlugin(), new SoundCloudPlugin(), new SpotifyPlugin()],
});
slashMod.setManager(manager);

manager.on("trackStart", (player, track) => {
        player.userdata.channel.send(`▶ Đang phát: **${track.title}**`);
});
manager.on("trackAdd", (player, track) => {
        player.userdata.channel.send(`✅ Đã thêm vào danh sách: **${track.title}**`);
});
manager.on("error", (player, error) => {
        console.log(`[${player.guildId}] Lỗi nhạc: ${error}`);
});

client.on("clientReady", async () => {
        console.log(`Đã đăng nhập với tên ${client.user.tag}`);
        await require("./commands/db").initSchema();
        await channelsDb.init();
        await restoreStates();
        await slashMod.registerAll(client);
});

client.on("guildCreate", async (guild) => {
        try { await slashMod.registerForGuild(client, guild.id); } catch (e) { console.error("[Slash] guildCreate:", e.message); }
});

client.on("guildMemberAdd", async (member) => {
        const gc = channelsDb.getGuildChannels(member.guild.id);
        if (!gc.welcome) return;
        const channel = member.guild.channels.cache.get(gc.welcome);
        if (!channel) return;
        try { await sendWelcome(member, channel); }
        catch (e) { console.log("[Welcome] Lỗi gửi welcome:", e); }
});

client.on("guildMemberRemove", async (member) => {
        const gc = channelsDb.getGuildChannels(member.guild.id);
        if (!gc.bye) return;
        const channel = member.guild.channels.cache.get(gc.bye);
        if (!channel) return;
        try { await sendGoodbye(member, channel); }
        catch (e) { console.log("[Goodbye] Lỗi gửi goodbye:", e); }
});

// ---- Volume helpers ----
function buildVolumeBar(volume) {
        return "█".repeat(Math.round(volume / 10)) + "░".repeat(10 - Math.round(volume / 10));
}
function buildVolumeMessage(volume) {
        const embed = new EmbedBuilder()
                .setColor(0x5865f2)
                .setTitle("🔊 Điều chỉnh âm lượng")
                .setDescription(`${buildVolumeBar(volume)}\n**${volume}/100**`);
        const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId("vol_down").setLabel("🔉 -10").setStyle(ButtonStyle.Secondary).setDisabled(volume <= 0),
                new ButtonBuilder().setCustomId("vol_up").setLabel("🔊 +10").setStyle(ButtonStyle.Primary).setDisabled(volume >= 100),
        );
        return { embeds: [embed], components: [row] };
}

const MUSIC_COMMANDS = ["play", "add", "skip", "stop", "pause", "resume", "list", "volume", "np", "nowplaying", "leave", "out", "autoplay"];

// ---- Voice tracking ----
client.on("voiceStateUpdate", (oldState, newState) => {
        const guildId = oldState.guild?.id || newState.guild?.id;
        const userId = oldState.id || newState.id;
        if (!guildId || !userId) return;
        const joined = !oldState.channel && newState.channel;
        const left = oldState.channel && !newState.channel;
        if (joined) voiceJoin(guildId, userId);
        else if (left) voiceLeave(guildId, userId);
});

// ---- Message handler ----
client.on("messageCreate", async (message) => {
        if (message.author.bot) return;
        if (!message.guild) {
                // DM — gifcode/addtien (admin) trước, rồi ma sói
                try {
                        const handled = await gifcodeMod.handleDM(message, client);
                        if (handled) return;
                } catch (e) { console.error("[Gifcode DM]", e); }
                try { await masoiDM(message); } catch (e) { console.error("[MaSoi DM]", e); }
                return;
        }

        // Track message stats for all guild messages
        recordMessage(message.guild.id, message.author.id);

        const gc = channelsDb.getGuildChannels(message.guild.id);

        // Handle direct game messages in noitu channel (no prefix needed)
        if (gc.noitu && message.channel.id === gc.noitu && !message.content.startsWith(prefix)) {
                await handleGameMessage(message);
                return;
        }

        // Auto-detect link nền tảng → tải tự động (không cần lệnh)
        if (!message.content.startsWith(prefix)) {
                const { detectPlatform } = require("./commands/downloader");
                const found = detectPlatform(message.content);
                if (found) {
                        try { await handleDownload(message, found.url); } catch (e) { console.error("[AutoDL]", e); }
                }
                return;
        }

        const args = message.content.slice(1).trim().split(/\s+/);
        const command = args.shift().toLowerCase();

        // ---- Channel management ----
        const needPerm = () => message.member.permissions.has(PermissionFlagsBits.ManageChannels);
        const setChan = async (key, embed) => {
                if (!needPerm()) return message.channel.send("❌ Bạn cần quyền **Quản lý kênh**");
                gc[key] = message.channel.id;
                await channelsDb.saveGuildChannels(message.guild.id);
                return message.channel.send({ embeds: [embed] });
        };
        const clearChan = async (key, label) => {
                if (!needPerm()) return message.channel.send("❌ Bạn cần quyền **Quản lý kênh**");
                gc[key] = null;
                await channelsDb.saveGuildChannels(message.guild.id);
                return message.channel.send(`✅ Đã xóa cài đặt kênh ${label}.`);
        };

        if (command === "kênh" && args[0] === "nhạc")
                return setChan("music", new EmbedBuilder().setColor(0x57f287).setTitle("✅ Đã đặt kênh nhạc").setDescription(`<#${message.channel.id}> là kênh nhạc. Lệnh nhạc chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh nhạc để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "nhạc")
                return clearChan("music", "nhạc");
        if (command === "kênh" && args[0] === "nối" && args[1] === "từ")
                return setChan("noitu", new EmbedBuilder().setColor(0xfee75c).setTitle("✅ Đã đặt kênh nối từ").setDescription(`<#${message.channel.id}> là kênh nối từ.\nGõ \`!start\` để bắt đầu game!`).setFooter({ text: "Dùng !bỏ kênh nối từ để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "nối" && args[2] === "từ")
                return clearChan("noitu", "nối từ");
        if (command === "kênh" && args[0] === "welcome")
                return setChan("welcome", new EmbedBuilder().setColor(0xff69b4).setTitle("✅ Đã đặt kênh welcome").setDescription(`<#${message.channel.id}> là kênh chào mừng.\nBot sẽ tự động gửi tin nhắn khi có thành viên mới!`).setFooter({ text: "Dùng !bỏ kênh welcome để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "welcome")
                return clearChan("welcome", "welcome");
        if (command === "kênh" && args[0] === "bye")
                return setChan("bye", new EmbedBuilder().setColor(0x8b0000).setTitle("✅ Đã đặt kênh bye").setDescription(`<#${message.channel.id}> là kênh tạm biệt.\nBot sẽ tự động gửi tin nhắn khi có thành viên rời server!`).setFooter({ text: "Dùng !bỏ kênh bye để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "bye")
                return clearChan("bye", "bye");
        if (command === "kênh" && (args[0] === "baucua" || (args[0] === "bầu" && args[1] === "cua")))
                return setChan("baucua", new EmbedBuilder().setColor(0x57b9ff).setTitle("✅ Đã đặt kênh bầu cua").setDescription(`<#${message.channel.id}> là kênh bầu cua.\nLệnh \`!baucua\` chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh bầu cua để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && (args[1] === "baucua" || (args[1] === "bầu" && args[2] === "cua")))
                return clearChan("baucua", "bầu cua");
        if (command === "kênh" && (args[0] === "taixiu" || (args[0] === "tài" && args[1] === "xỉu")))
                return setChan("taixiu", new EmbedBuilder().setColor(0xff6b35).setTitle("✅ Đã đặt kênh tài xỉu").setDescription(`<#${message.channel.id}> là kênh tài xỉu.\nLệnh \`!taixiu\` chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh tài xỉu để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && (args[1] === "taixiu" || (args[1] === "tài" && args[2] === "xỉu")))
                return clearChan("taixiu", "tài xỉu");
        if (command === "kênh" && (args[0] === "masoi" || (args[0] === "ma" && args[1] === "sói")))
                return setChan("masoi", new EmbedBuilder().setColor(0x8b0000).setTitle("✅ Đã đặt kênh ma sói").setDescription(`<#${message.channel.id}> là kênh ma sói.\nLệnh \`!masoi\` chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh ma sói để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && (args[1] === "masoi" || (args[1] === "ma" && args[2] === "sói")))
                return clearChan("masoi", "ma sói");
        if (command === "kênh" && args[0] === "tiktok")
                return setChan("tiktok", new EmbedBuilder().setColor(0xff0050).setTitle("✅ Đã đặt kênh TikTok").setDescription(`<#${message.channel.id}> là kênh TikTok.\nGõ \`!random\` để lấy 1 video TikTok ngẫu nhiên.`).setFooter({ text: "Dùng !bỏ kênh tiktok để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "tiktok")
                return clearChan("tiktok", "TikTok");
        if (command === "kênh" && (args[0] === "3cay" || args[0] === "bacay" || (args[0] === "3" && args[1] === "cây") || (args[0] === "ba" && args[1] === "cây")))
                return setChan("bacay", new EmbedBuilder().setColor(0xeab308).setTitle("✅ Đã đặt kênh 3 cây").setDescription(`<#${message.channel.id}> là kênh 3 cây.\nLệnh \`!3cay\` chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh 3cay để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && (args[1] === "3cay" || args[1] === "bacay" || (args[1] === "3" && args[2] === "cây") || (args[1] === "ba" && args[2] === "cây")))
                return clearChan("bacay", "3 cây");

        if (command === "kênh" && args[0] === "check")
                return setChan("check", new EmbedBuilder().setColor(0x57f287).setTitle("✅ Đã đặt kênh check").setDescription(`<#${message.channel.id}> là kênh check.\nLệnh \`!me\` chỉ hoạt động tại đây.`).setFooter({ text: "Dùng !bỏ kênh check để xóa" }));
        if (command === "bỏ" && args[0] === "kênh" && args[1] === "check")
                return clearChan("check", "check");

        // ---- !me command (only in check channel) ----
        if (command === "me") {
                if (gc.check && message.channel.id !== gc.check) {
                        const reply = await message.reply(`❌ Lệnh \`!me\` chỉ được dùng tại <#${gc.check}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                const target = message.mentions.members.first() || message.member;
                const user = target.user;
                const gid = message.guild.id;
                const roles = target.roles.cache
                        .filter(r => r.id !== gid)
                        .sort((a, b) => b.position - a.position)
                        .map(r => ({ name: r.name, color: r.hexColor !== "#000000" ? r.hexColor : null }));
                if (message.guild.ownerId === user.id) {
                        roles.unshift({ name: "👑 Chủ server", color: "#f1c40f" });
                }
                if (target.permissions.has(PermissionFlagsBits.Administrator) && message.guild.ownerId !== user.id) {
                        roles.unshift({ name: "🛡️ Administrator", color: "#e74c3c" });
                }

                try {
                        const [msg1d, msg7d, msg14d, v1d, v7d, v14d, msgRankR, voiceRankR, daily14, voice14] = await Promise.all([
                                sumDays(gid, user.id, "msg", 1),
                                sumDays(gid, user.id, "msg", 7),
                                sumDays(gid, user.id, "msg", 14),
                                sumDays(gid, user.id, "voice", 1),
                                sumDays(gid, user.id, "voice", 7),
                                sumDays(gid, user.id, "voice", 14),
                                getRank(gid, user.id, "msg"),
                                getRank(gid, user.id, "voice"),
                                getDailyArray(gid, user.id, "msg", 14),
                                getDailyArray(gid, user.id, "voice", 14),
                        ]);
                        const buf = await renderStatsCard({
                                displayName: target.displayName,
                                tag: user.username,
                                serverName: message.guild.name,
                                userId: user.id,
                                avatarURL: user.displayAvatarURL({ extension: "png", size: 256 }),
                                createdTimestamp: user.createdTimestamp,
                                joinedTimestamp: target.joinedTimestamp,
                                msgRank: msgRankR.rank,
                                voiceRank: voiceRankR.rank,
                                msg1d, msg7d, msg14d, v1d, v7d, v14d,
                                daily14, voice14,
                                roles,
                        });
                        const file = new AttachmentBuilder(buf, { name: "stats.png" });
                        return message.channel.send({ files: [file] });
                } catch (e) {
                        console.error("renderStatsCard error:", e);
                        return message.channel.send("❌ Lỗi render thẻ stats: " + e.message);
                }
        }

        // ---- Bầu Cua ----
        if (command === "baucua" || command === "bầucua" || (command === "bầu" && args[0] === "cua")) {
                if (gc.baucua && message.channel.id !== gc.baucua) {
                        const reply = await message.reply(`❌ Lệnh \`!baucua\` chỉ được dùng tại <#${gc.baucua}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                return startBauCua(message);
        }
        // ---- Ma Sói ----
        if (command === "masoi" || command === "masói" || (command === "ma" && args[0] === "sói")) {
                const helpArg = (command === "ma") ? args[1] : args[0];
                if (helpArg === "help" || helpArg === "?") {
                        return message.channel.send({ embeds: [masoiHelp()] });
                }
                if (gc.masoi && message.channel.id !== gc.masoi) {
                        const reply = await message.reply(`❌ Lệnh \`!masoi\` chỉ được dùng tại <#${gc.masoi}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                return startMaSoi(message);
        }

        // ---- Tài Xỉu ----
        if (command === "taixiu" || command === "tàixỉu" || (command === "tài" && args[0] === "xỉu")) {
                if (gc.taixiu && message.channel.id !== gc.taixiu) {
                        const reply = await message.reply(`❌ Lệnh \`!taixiu\` chỉ được dùng tại <#${gc.taixiu}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                return startTaiXiu(message);
        }
        // ---- Help ----
        if (command === "help" || command === "huongdan" || command === "trogiup") return helpMod.sendHelp(message);

        // ---- Invite bot ----
        if (command === "invite" || command === "moi" || command === "mời") {
                const url = "https://discord.com/oauth2/authorize?client_id=1413146285015433308";
                const embed = new EmbedBuilder()
                        .setColor(0x5865f2)
                        .setTitle("➕ Mời bot vào server của bạn")
                        .setDescription(
                                `Bấm vào nút **\"Thêm bot vào server\"** bên dưới để mời bot.\n\n` +
                                `🔗 Hoặc dùng link trực tiếp:\n${url}\n\n` +
                                `💡 Bạn cần có quyền **Quản lý Server** (Manage Server) tại server muốn mời.`
                        )
                        .setThumbnail(message.client.user.displayAvatarURL({ size: 256 }))
                        .setFooter({ text: "Cảm ơn bạn đã ủng hộ bot!" });
                const row = new ActionRowBuilder().addComponents(
                        new ButtonBuilder()
                                .setLabel("Thêm bot vào server")
                                .setStyle(ButtonStyle.Link)
                                .setURL(url)
                                .setEmoji("➕")
                );
                return message.channel.send({ embeds: [embed], components: [row] });
        }

        // ---- Moderation ----
        if (command === "kick") return modMod.handleKick(message, args);
        if (command === "ban") return modMod.handleBan(message, args);
        if (command === "unban") return modMod.handleUnban(message, args);
        if (command === "report" || command === "baocao" || command === "báocáo") return reportMod.handleReport(message, args);
        if (command === "kiemtien" || command === "kiếmtiền" || command === "lamviec" || command === "work" || (command === "kiếm" && args[0] === "tiền") || (command === "làm" && args[0] === "việc")) {
                return kiemtienMod.handleKiemtien(message);
        }
        if (command === "feedback" || command === "feelback" || command === "gopy" || command === "góp" && args[0] === "ý") {
                if (command === "góp") args = args.slice(1);
                return feedbackMod.handleFeedback(message, args);
        }

        // ---- Gifcode (in channel: show button) ----
        if (command === "gifcode") return gifcodeMod.showRedeemButton(message);

        // ---- 3 Cây ----
        if (command === "3cay" || command === "bacay" || (command === "3" && args[0] === "cây") || (command === "ba" && args[0] === "cây")) {
                if (!gc.bacay) {
                        const reply = await message.reply("❌ Chưa có kênh 3 cây. Admin gõ `!kênh 3cay` tại kênh muốn dùng.");
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                if (message.channel.id !== gc.bacay) {
                        const reply = await message.reply(`❌ Lệnh \`!3cay\` chỉ được dùng tại <#${gc.bacay}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                // Drop "cây" prefix nếu có
                const rest = (command === "3" || command === "ba") ? args.slice(1) : args;
                if (rest[0] === "huỷ" || rest[0] === "huy" || rest[0] === "cancel") return bacayCancel(message);
                return startBaCay(message, rest[0]);
        }

        // ---- TikTok random theo category ----
        if (command === "random") {
                if (gc.tiktok && message.channel.id !== gc.tiktok) {
                        const reply = await message.reply(`❌ Lệnh \`!random\` chỉ được dùng tại <#${gc.tiktok}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                return sendRandomTikTok(message);
        }

        if (command === "xu" || command === "coin" || command === "coins") {
                const target = message.mentions.users.first() || message.author;
                const c = await getCoins(message.guild.id, target.id);
                return message.channel.send(`🪙 **${target.username}** có **${formatCoins(c)}** xu.`);
        }
        if (command === "daily") {
                const r = await claimDaily(message.guild.id, message.author.id);
                if (!r.ok) {
                        const hrs = Math.floor(r.remainingMs / 3600000);
                        const mins = Math.floor((r.remainingMs % 3600000) / 60000);
                        return message.channel.send(`⏳ Bạn đã nhận thưởng hôm nay. Thử lại sau **${hrs}h ${mins}m**.`);
                }
                return message.channel.send(`🎁 Bạn nhận được **${formatCoins(r.reward)}** xu! Số dư: **${formatCoins(r.total)}** 🪙.`);
        }

        // ---- Noitu commands (only in noitu channel) ----
        // `stop` trùng tên với lệnh nhạc → nếu đang ở kênh nhạc, bỏ qua noitu để nhường cho music handler bên dưới.
        const NOITU_COMMANDS = ["start", "stop", "rank"];
        const inMusicChannel = gc.music && message.channel.id === gc.music;
        if (NOITU_COMMANDS.includes(command) && !(command === "stop" && inMusicChannel)) {
                if (gc.noitu && message.channel.id !== gc.noitu) {
                        // Im lặng bỏ qua thay vì báo lỗi để không spam ở các kênh khác (vd: /stop ở kênh nhạc)
                        if (command !== "start" && command !== "rank") return;
                        const reply = await message.reply(`❌ Lệnh nối từ chỉ được dùng tại <#${gc.noitu}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
                if (command === "start") return startGame(message.channel);
                if (command === "stop") {
                        if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels) && message.guild.ownerId !== message.author.id)
                                return message.channel.send("❌ Bạn cần quyền **Quản lý kênh** để dừng game.");
                        return stopGame(message.channel);
                }
                if (command === "rank") return showRanking(message);
        }

        // ---- Music commands ----
        if (MUSIC_COMMANDS.includes(command)) {
                if (gc.music && message.channel.id !== gc.music) {
                        const reply = await message.reply(`❌ Lệnh nhạc chỉ được dùng tại <#${gc.music}>`);
                        setTimeout(() => { reply.delete().catch(() => {}); message.delete().catch(() => {}); }, 5000);
                        return;
                }
        }

        if (command === "play") {
                if (!args[0]) return message.channel.send("❌ Vui lòng cung cấp tên bài hát hoặc URL");
                if (!message.member.voice.channel) return message.channel.send("❌ Bạn phải ở trong một kênh thoại");
                try {
                        const player = await manager.create(message.guild.id, {
                                userdata: { channel: message.channel }, leaveOnEnd: false, selfDeaf: true,
                        });
                        if (!player.connection) await player.connect(message.member.voice.channel);
                        await player.play(args.join(" "), message.author.id);
                } catch (e) {
                        console.log(e);
                        return message.channel.send("❌ Không thể tham gia kênh thoại hoặc phát nhạc");
                }
                return;
        }

        const player = manager.get(message.guild.id);
        // `out`/`leave` luôn cho phép để dọn dẹp connection bị treo
        if (command === "out" || command === "leave") {
                if (!player) {
                        try {
                                const conn = require("@discordjs/voice").getVoiceConnection(message.guild.id);
                                if (conn) { conn.destroy(); return message.channel.send("👋 Đã rời kênh thoại"); }
                        } catch {}
                        return message.channel.send("❌ Bot không ở trong kênh thoại nào");
                }
                try { player.stop(); } catch {}
                try { player.destroy(); } catch {}
                try {
                        const conn = require("@discordjs/voice").getVoiceConnection(message.guild.id);
                        if (conn) conn.destroy();
                } catch {}
                return message.channel.send("👋 Đã tắt nhạc và rời kênh thoại");
        }
        if (MUSIC_COMMANDS.includes(command) && (!player || !player.isPlaying))
                return message.channel.send("❌ Hiện không có nhạc đang phát");

        if (command === "add") {
                if (!args[0]) return message.channel.send("❌ Vui lòng cung cấp tên bài hát hoặc URL");
                try { await player.play(args.join(" "), message.author.id); }
                catch (e) { console.log(e); return message.channel.send("❌ Không thể thêm bài vào hàng chờ"); }
        } else if (command === "skip") {
                player.skip(); message.channel.send("⏭ Đã bỏ qua bài hiện tại");
        } else if (command === "autoplay") {
                const cur = player.autoPlay(); player.autoPlay(!cur);
                message.channel.send(`🔁 Tự động phát: **${!cur ? "Bật" : "Tắt"}**`);
        } else if (command === "stop") {
                player.stop(); message.channel.send("⏹ Đã dừng nhạc và xóa danh sách phát");
        } else if (command === "pause") {
                if (player.isPaused) return message.channel.send("❌ Nhạc đã được tạm dừng");
                player.pause(); message.channel.send("⏸ Đã tạm dừng nhạc");
        } else if (command === "resume") {
                if (!player.isPaused) return message.channel.send("❌ Nhạc đang phát");
                player.resume(); message.channel.send("▶ Đã tiếp tục phát nhạc");
        } else if (command === "list") {
                const current = player.currentTrack;
                const upcoming = player.upcomingTracks;
                const listText = upcoming.length > 0
                        ? upcoming.slice(0, 10).map((t, i) => `\`${i + 1}.\` **${t.title}**\n　　↳ Yêu cầu bởi: <@${t.requestedBy}>`).join("\n")
                        : "_Không có bài nào trong hàng chờ_";
                message.channel.send({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle("📋 Danh sách phát")
                        .addFields(
                                { name: "▶ Đang phát", value: `**${current.title}**\n　　↳ <@${current.requestedBy}>` },
                                { name: `🎵 Hàng chờ (${upcoming.length} bài)`, value: listText },
                        ).setFooter({ text: upcoming.length > 10 ? `... và ${upcoming.length - 10} bài khác` : " " })] });
        } else if (command === "volume") {
                if (args[0]) {
                        const vol = parseInt(args[0]);
                        if (isNaN(vol) || vol < 0 || vol > 100) return message.channel.send("❌ Âm lượng từ 0-100");
                        player.setVolume(vol);
                        return message.channel.send(buildVolumeMessage(vol));
                }
                return message.channel.send(buildVolumeMessage(player.volume));
        } else if (command === "nowplaying" || command === "np") {
                const current = player.currentTrack;
                message.channel.send(`▶ Đang phát: **${current.title}**\n${player.getProgressBar()}`);
        }
});

// ---- Button + modal interactions ----
client.on("interactionCreate", async (interaction) => {
        try {
                if (interaction.isChatInputCommand()) {
                        return void await slashMod.handle(interaction);
                }
                if (interaction.isButton() && interaction.customId.startsWith("baucua_")) {
                        return void await baucuaButton(interaction);
                }
                if (interaction.isModalSubmit() && interaction.customId.startsWith("baucua_")) {
                        return void await baucuaModal(interaction);
                }
                if (interaction.isButton() && interaction.customId.startsWith("taixiu_")) {
                        return void await taixiuButton(interaction);
                }
                if (interaction.isModalSubmit() && interaction.customId.startsWith("taixiu_")) {
                        return void await taixiuModal(interaction);
                }
                if (interaction.isButton() && interaction.customId.startsWith("masoi_")) {
                        return void await masoiInteraction(interaction);
                }
                if (interaction.isButton() && interaction.customId.startsWith("bacay_")) {
                        return void await bacayInteraction(interaction);
                }
                if (interaction.isModalSubmit() && interaction.customId.startsWith("bacay_")) {
                        return void await bacayModal(interaction);
                }
                if (interaction.isButton() && interaction.customId.startsWith("gifcode_")) {
                        return void await gifcodeMod.handleInteraction(interaction);
                }
                if (interaction.isModalSubmit() && interaction.customId.startsWith("gifcode_")) {
                        return void await gifcodeMod.handleModal(interaction);
                }
                if (interaction.isStringSelectMenu() && interaction.customId === "help_select") {
                        return void await helpMod.handleInteraction(interaction);
                }
        } catch (e) {
                console.error("[BauCua] interaction error:", e);
                if (!interaction.replied && !interaction.deferred) {
                        try { await interaction.reply({ content: "❌ Lỗi xử lý. Thử lại.", ephemeral: true }); } catch (_) {}
                }
                return;
        }
        if (!interaction.isButton()) return;
        if (!["vol_up", "vol_down"].includes(interaction.customId)) return;
        const player = manager.get(interaction.guild.id);
        if (!player) return interaction.reply({ content: "❌ Hiện không có nhạc đang phát", ephemeral: true });
        let vol = interaction.customId === "vol_up" ? Math.min(100, player.volume + 10) : Math.max(0, player.volume - 10);
        player.setVolume(vol);
        await interaction.update(buildVolumeMessage(vol));
});

process.on("uncaughtException", (err) => { console.log("Lỗi chưa xử lý: " + err); console.log(err.stack); });
process.on("unhandledRejection", (err) => { console.log("Lỗi xử lý: " + err); console.log(err.stack); });

client.login(process.env.TOKEN);
