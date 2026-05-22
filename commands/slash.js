const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, Collection, MessageFlags } = require("discord.js");
const EPH = { flags: MessageFlags.Ephemeral };

const { startGame, stopGame, showRanking } = require("./noitu");
const { startBauCua } = require("./baucua");
const { startTaiXiu } = require("./taixiu");
const { startLobby: startMaSoi, helpEmbed: masoiHelp } = require("./masoi");
const { startLobby: startBaCay, cancelCommand: bacayCancel } = require("./bacay");
const { sendRandomTikTok } = require("./tiktok");
const helpMod = require("./help");
const modMod = require("./moderation");
const reportMod = require("./report");
const feedbackMod = require("./feedback");
const kiemtienMod = require("./kiemtien");
const gifcodeMod = require("./gifcode");
const { getCoins, claimDaily, formatCoins } = require("./coins");
const { sumDays, getRank, getDailyArray } = require("./stats");
const { renderStatsCard } = require("./renderStats");
const channelsDb = require("./channels");

let _manager = null;
function setManager(m) { _manager = m; }

// Build a message-like adapter from a slash interaction so existing handlers work as-is.
function adapt(interaction, opts = {}) {
        const targetUser = opts.targetUser || null;
        const targetMember = opts.targetMember || null;
        const content = opts.content || "";
        const channel = interaction.channel;
        const m = {
                client: interaction.client,
                guild: interaction.guild,
                channel,
                author: interaction.user,
                member: interaction.member,
                content,
                id: interaction.id,
                mentions: {
                        users: { first: () => targetUser },
                        members: { first: () => targetMember },
                },
                attachments: new Collection(),
                async reply(payload) {
                        const obj = typeof payload === "string" ? { content: payload } : { ...payload };
                        try {
                                if (interaction.deferred || interaction.replied) {
                                        return await interaction.followUp(obj);
                                }
                                obj.fetchReply = true;
                                return await interaction.reply(obj);
                        } catch {
                                return channel.send(payload);
                        }
                },
                delete: async () => {},
        };
        return m;
}

// Command definitions (JSON for REST registration)
function buildCommands() {
        return [
                new SlashCommandBuilder().setName("help").setDescription("Hiển thị menu lệnh"),
                new SlashCommandBuilder().setName("invite").setDescription("Lấy link mời bot vào server"),
                new SlashCommandBuilder().setName("me").setDescription("Xem thẻ thống kê của bạn hoặc người khác")
                        .addUserOption(o => o.setName("user").setDescription("Người cần xem").setRequired(false)),
                new SlashCommandBuilder().setName("xu").setDescription("Xem số xu")
                        .addUserOption(o => o.setName("user").setDescription("Người cần xem").setRequired(false)),
                new SlashCommandBuilder().setName("daily").setDescription("Nhận thưởng hàng ngày"),
                new SlashCommandBuilder().setName("kiemtien").setDescription("Đi làm kiếm xu (cooldown 6h)"),
                new SlashCommandBuilder().setName("baucua").setDescription("Mở ván Bầu Cua"),
                new SlashCommandBuilder().setName("taixiu").setDescription("Mở ván Tài Xỉu"),
                new SlashCommandBuilder().setName("masoi").setDescription("Mở ván Ma Sói"),
                new SlashCommandBuilder().setName("3cay").setDescription("Mở ván 3 Cây")
                        .addIntegerOption(o => o.setName("cuoc").setDescription("Số xu cược").setRequired(false)),
                new SlashCommandBuilder().setName("random").setDescription("Xem 1 video TikTok ngẫu nhiên"),
                new SlashCommandBuilder().setName("noitu").setDescription("Quản lý game nối từ")
                        .addStringOption(o => o.setName("action").setDescription("start / stop / rank").setRequired(true).addChoices(
                                { name: "start", value: "start" }, { name: "stop", value: "stop" }, { name: "rank", value: "rank" }
                        )),
                new SlashCommandBuilder().setName("start").setDescription("Bắt đầu game nối từ"),
                new SlashCommandBuilder().setName("stop").setDescription("Dừng game nối từ"),
                new SlashCommandBuilder().setName("rank").setDescription("Bảng xếp hạng nối từ"),
                new SlashCommandBuilder().setName("report").setDescription("Báo cáo người dùng / tin nhắn vi phạm")
                        .addStringOption(o => o.setName("noidung").setDescription("Lý do báo cáo").setRequired(true)),
                new SlashCommandBuilder().setName("feedback").setDescription("Gửi góp ý cho admin bot")
                        .addStringOption(o => o.setName("noidung").setDescription("Nội dung góp ý").setRequired(true)),
                new SlashCommandBuilder().setName("kick").setDescription("Kick một thành viên (chỉ chủ server)")
                        .addUserOption(o => o.setName("user").setDescription("Người cần kick").setRequired(true))
                        .addStringOption(o => o.setName("lydo").setDescription("Lý do").setRequired(false)),
                new SlashCommandBuilder().setName("ban").setDescription("Ban một thành viên (chỉ chủ server)")
                        .addUserOption(o => o.setName("user").setDescription("Người cần ban").setRequired(true))
                        .addStringOption(o => o.setName("lydo").setDescription("Lý do").setRequired(false)),
                new SlashCommandBuilder().setName("unban").setDescription("Gỡ ban (chỉ chủ server)")
                        .addStringOption(o => o.setName("userid").setDescription("ID người bị ban").setRequired(true)),
                new SlashCommandBuilder().setName("gifcode").setDescription("Đổi gifcode nhận xu"),
                // ---- Music ----
                new SlashCommandBuilder().setName("play").setDescription("Phát nhạc từ tên bài hoặc URL")
                        .addStringOption(o => o.setName("bai").setDescription("Tên bài hoặc URL").setRequired(true)),
                new SlashCommandBuilder().setName("skip").setDescription("Bỏ qua bài hiện tại"),
                new SlashCommandBuilder().setName("pause").setDescription("Tạm dừng nhạc"),
                new SlashCommandBuilder().setName("resume").setDescription("Tiếp tục phát nhạc"),
                new SlashCommandBuilder().setName("queue").setDescription("Xem danh sách hàng chờ"),
                new SlashCommandBuilder().setName("np").setDescription("Bài đang phát"),
                new SlashCommandBuilder().setName("volume").setDescription("Chỉnh âm lượng (0-100)")
                        .addIntegerOption(o => o.setName("muc").setDescription("0-100").setRequired(false).setMinValue(0).setMaxValue(100)),
                new SlashCommandBuilder().setName("leave").setDescription("Bot rời kênh thoại"),
                new SlashCommandBuilder().setName("tatnhac").setDescription("Dừng nhạc và xoá hàng chờ"),
        ].map(c => c.toJSON());
}

const MUSIC_NAMES = new Set(["play", "skip", "pause", "resume", "queue", "np", "volume", "leave", "tatnhac"]);

async function registerForGuild(client, guildId) {
        try {
                const guild = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId);
                await guild.commands.set(buildCommands());
                console.log(`[Slash] Registered for guild ${guild.name} (${guildId})`);
        } catch (e) {
                console.error(`[Slash] Register failed for ${guildId}:`, e.message);
        }
}

async function clearGlobal(client) {
        try {
                await client.application.commands.set([]);
                console.log("[Slash] Cleared all global commands");
        } catch (e) {
                console.error("[Slash] clearGlobal failed:", e.message);
        }
}

async function registerAll(client) {
        await clearGlobal(client);
        for (const [id] of client.guilds.cache) {
                await registerForGuild(client, id);
        }
}

async function handle(interaction) {
        const name = interaction.commandName;
        const opts = interaction.options;

        // Channel restriction helper
        const gc = interaction.guild ? channelsDb.getGuildChannels(interaction.guild.id) : null;
        const checkChan = async (key, label) => {
                if (gc && gc[key] && interaction.channelId !== gc[key]) {
                        await interaction.reply({ content: `❌ Lệnh \`/${name}\` chỉ được dùng tại <#${gc[key]}>`, ...EPH });
                        return false;
                }
                return true;
        };

        try {
                if (name === "help") return helpMod.sendHelp(adapt(interaction));
                if (name === "invite") {
                        const url = "https://discord.com/oauth2/authorize?client_id=" + interaction.client.user.id;
                        const embed = new EmbedBuilder().setColor(0x5865f2).setTitle("➕ Mời bot vào server của bạn")
                                .setDescription(`Bấm nút bên dưới để mời bot.\n\n🔗 ${url}`)
                                .setThumbnail(interaction.client.user.displayAvatarURL({ size: 256 }));
                        const row = new ActionRowBuilder().addComponents(
                                new ButtonBuilder().setLabel("Thêm bot vào server").setStyle(ButtonStyle.Link).setURL(url).setEmoji("➕")
                        );
                        return interaction.reply({ embeds: [embed], components: [row] });
                }
                if (name === "xu") {
                        const target = opts.getUser("user") || interaction.user;
                        const c = await getCoins(interaction.guild.id, target.id);
                        return interaction.reply(`🪙 **${target.username}** có **${formatCoins(c)}** xu.`);
                }
                if (name === "daily") {
                        const r = await claimDaily(interaction.guild.id, interaction.user.id);
                        if (!r.ok) {
                                const hrs = Math.floor(r.remainingMs / 3600000);
                                const mins = Math.floor((r.remainingMs % 3600000) / 60000);
                                return interaction.reply(`⏳ Bạn đã nhận thưởng hôm nay. Thử lại sau **${hrs}h ${mins}m**.`);
                        }
                        return interaction.reply(`🎁 Bạn nhận được **${formatCoins(r.reward)}** xu! Số dư: **${formatCoins(r.total)}** 🪙.`);
                }
                if (name === "kiemtien") return kiemtienMod.handleKiemtien(adapt(interaction));
                if (name === "me") {
                        if (!(await checkChan("check"))) return;
                        const targetUser = opts.getUser("user") || interaction.user;
                        const targetMember = await interaction.guild.members.fetch(targetUser.id);
                        await interaction.deferReply();
                        const gid = interaction.guild.id;
                        const roles = targetMember.roles.cache
                                .filter(r => r.id !== gid)
                                .sort((a, b) => b.position - a.position)
                                .map(r => ({ name: r.name, color: r.hexColor !== "#000000" ? r.hexColor : null }));
                        if (interaction.guild.ownerId === targetUser.id) roles.unshift({ name: "👑 Chủ server", color: "#f1c40f" });
                        if (targetMember.permissions.has(PermissionFlagsBits.Administrator) && interaction.guild.ownerId !== targetUser.id)
                                roles.unshift({ name: "🛡️ Administrator", color: "#e74c3c" });
                        const [msg1d, msg7d, msg14d, v1d, v7d, v14d, msgRankR, voiceRankR, daily14, voice14] = await Promise.all([
                                sumDays(gid, targetUser.id, "msg", 1), sumDays(gid, targetUser.id, "msg", 7), sumDays(gid, targetUser.id, "msg", 14),
                                sumDays(gid, targetUser.id, "voice", 1), sumDays(gid, targetUser.id, "voice", 7), sumDays(gid, targetUser.id, "voice", 14),
                                getRank(gid, targetUser.id, "msg"), getRank(gid, targetUser.id, "voice"),
                                getDailyArray(gid, targetUser.id, "msg", 14), getDailyArray(gid, targetUser.id, "voice", 14),
                        ]);
                        const buf = await renderStatsCard({
                                displayName: targetMember.displayName, tag: targetUser.username,
                                serverName: interaction.guild.name, userId: targetUser.id,
                                avatarURL: targetUser.displayAvatarURL({ extension: "png", size: 256 }),
                                createdTimestamp: targetUser.createdTimestamp, joinedTimestamp: targetMember.joinedTimestamp,
                                msgRank: msgRankR.rank, voiceRank: voiceRankR.rank,
                                msg1d, msg7d, msg14d, v1d, v7d, v14d, daily14, voice14, roles,
                        });
                        return interaction.editReply({ files: [new AttachmentBuilder(buf, { name: "stats.png" })] });
                }
                if (name === "baucua") {
                        if (!(await checkChan("baucua"))) return;
                        await interaction.reply({ content: "🎲 Đang mở ván Bầu Cua...", ...EPH });
                        return startBauCua(adapt(interaction));
                }
                if (name === "taixiu") {
                        if (!(await checkChan("taixiu"))) return;
                        await interaction.reply({ content: "🎲 Đang mở ván Tài Xỉu...", ...EPH });
                        return startTaiXiu(adapt(interaction));
                }
                if (name === "masoi") {
                        if (!(await checkChan("masoi"))) return;
                        await interaction.reply({ content: "🐺 Đang mở ván Ma Sói...", ...EPH });
                        return startMaSoi(adapt(interaction));
                }
                if (name === "3cay") {
                        if (!gc?.bacay) return interaction.reply({ content: "❌ Chưa có kênh 3 cây. Admin gõ `!kênh 3cay` tại kênh muốn dùng.", ...EPH });
                        if (!(await checkChan("bacay"))) return;
                        const cuoc = opts.getInteger("cuoc");
                        await interaction.reply({ content: "🃏 Đang mở ván 3 Cây...", ...EPH });
                        return startBaCay(adapt(interaction), cuoc ? String(cuoc) : undefined);
                }
                if (name === "random") {
                        if (!(await checkChan("tiktok"))) return;
                        await interaction.reply({ content: "🎬 Đang tìm video...", ...EPH });
                        return sendRandomTikTok(adapt(interaction));
                }
                const runNoitu = async (action) => {
                        if (gc?.noitu && interaction.channelId !== gc.noitu)
                                return interaction.reply({ content: `❌ Lệnh nối từ chỉ được dùng tại <#${gc.noitu}>`, ...EPH });
                        if (action === "start") { await interaction.reply("🎮 Đang khởi động..."); return startGame(interaction.channel); }
                        if (action === "stop") {
                                if (!interaction.member.permissions.has(PermissionFlagsBits.ManageChannels) && interaction.guild.ownerId !== interaction.user.id)
                                        return interaction.reply({ content: "❌ Bạn cần quyền **Quản lý kênh** để dừng game.", ...EPH });
                                await interaction.reply("🛑 Đang dừng...");
                                return stopGame(interaction.channel);
                        }
                        if (action === "rank") return showRanking(adapt(interaction));
                };
                if (name === "noitu") return runNoitu(opts.getString("action"));
                if (name === "start") return runNoitu("start");
                if (name === "stop") return runNoitu("stop");
                if (name === "rank") return runNoitu("rank");
                if (name === "report") {
                        const noidung = opts.getString("noidung");
                        return reportMod.handleReport(adapt(interaction, { content: "!report " + noidung }), noidung.split(/\s+/));
                }
                if (name === "feedback") {
                        const noidung = opts.getString("noidung");
                        return feedbackMod.handleFeedback(adapt(interaction, { content: "!feedback " + noidung }), noidung.split(/\s+/));
                }
                if (name === "kick") {
                        const user = opts.getUser("user");
                        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
                        const lydo = opts.getString("lydo");
                        const args = lydo ? [user.id, ...lydo.split(/\s+/)] : [user.id];
                        return modMod.handleKick(adapt(interaction, { targetUser: user, targetMember: member }), args);
                }
                if (name === "ban") {
                        const user = opts.getUser("user");
                        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
                        const lydo = opts.getString("lydo");
                        const args = lydo ? [user.id, ...lydo.split(/\s+/)] : [user.id];
                        return modMod.handleBan(adapt(interaction, { targetUser: user, targetMember: member }), args);
                }
                if (name === "unban") {
                        const userid = opts.getString("userid");
                        return modMod.handleUnban(adapt(interaction), [userid]);
                }
                if (name === "gifcode") return gifcodeMod.showRedeemButton(adapt(interaction));

                // ---- Music ----
                if (MUSIC_NAMES.has(name)) {
                        if (!_manager) return interaction.reply({ content: "❌ Trình phát nhạc chưa sẵn sàng.", ...EPH });
                        // Channel restriction: chỉ kênh nhạc
                        if (gc?.music && interaction.channelId !== gc.music)
                                return interaction.reply({ content: `❌ Lệnh nhạc chỉ được dùng tại <#${gc.music}>`, ...EPH });

                        if (name === "play") {
                                const bai = opts.getString("bai");
                                if (!interaction.member.voice?.channel)
                                        return interaction.reply({ content: "❌ Bạn phải ở trong một kênh thoại trước.", ...EPH });
                                await interaction.deferReply();
                                try {
                                        const player = await _manager.create(interaction.guild.id, {
                                                userdata: { channel: interaction.channel }, leaveOnEnd: false, selfDeaf: true,
                                        });
                                        if (!player.connection) await player.connect(interaction.member.voice.channel);
                                        await player.play(bai, interaction.user.id);
                                        return interaction.editReply(`🎵 Đang xử lý yêu cầu: **${bai}**`);
                                } catch (e) {
                                        console.error("[Slash:play]", e);
                                        return interaction.editReply("❌ Không thể phát nhạc.");
                                }
                        }

                        const player = _manager.get(interaction.guild.id);
                        if (!player || !player.isPlaying)
                                return interaction.reply({ content: "❌ Hiện không có nhạc đang phát.", ...EPH });

                        if (name === "skip") { player.skip(); return interaction.reply("⏭ Đã bỏ qua."); }
                        if (name === "pause") {
                                if (player.isPaused) return interaction.reply({ content: "❌ Nhạc đã tạm dừng.", ...EPH });
                                player.pause(); return interaction.reply("⏸ Đã tạm dừng.");
                        }
                        if (name === "resume") {
                                if (!player.isPaused) return interaction.reply({ content: "❌ Nhạc đang phát.", ...EPH });
                                player.resume(); return interaction.reply("▶ Đã tiếp tục.");
                        }
                        if (name === "tatnhac") { player.stop(); return interaction.reply("⏹ Đã dừng nhạc và xoá hàng chờ."); }
                        if (name === "leave") { player.destroy(); return interaction.reply("👋 Đã rời kênh thoại."); }
                        if (name === "np") {
                                const cur = player.currentTrack;
                                return interaction.reply(`▶ Đang phát: **${cur.title}**\n${player.getProgressBar()}`);
                        }
                        if (name === "queue") {
                                const current = player.currentTrack;
                                const upcoming = player.upcomingTracks;
                                const listText = upcoming.length > 0
                                        ? upcoming.slice(0, 10).map((t, i) => `\`${i + 1}.\` **${t.title}**\n　　↳ <@${t.requestedBy}>`).join("\n")
                                        : "_Không có bài nào trong hàng chờ_";
                                const embed = new EmbedBuilder().setColor(0x5865f2).setTitle("📋 Danh sách phát")
                                        .addFields(
                                                { name: "▶ Đang phát", value: `**${current.title}**\n　　↳ <@${current.requestedBy}>` },
                                                { name: `🎵 Hàng chờ (${upcoming.length} bài)`, value: listText },
                                        )
                                        .setFooter({ text: upcoming.length > 10 ? `... và ${upcoming.length - 10} bài khác` : " " });
                                return interaction.reply({ embeds: [embed] });
                        }
                        if (name === "volume") {
                                const muc = opts.getInteger("muc");
                                if (muc === null) return interaction.reply(`🔊 Âm lượng hiện tại: **${player.volume}/100**`);
                                player.setVolume(muc);
                                return interaction.reply(`🔊 Đã đặt âm lượng: **${muc}/100**`);
                        }
                }
        } catch (e) {
                console.error(`[Slash:${name}] error:`, e);
                try {
                        if (interaction.deferred || interaction.replied) await interaction.followUp({ content: "❌ Có lỗi xảy ra: " + e.message, ...EPH });
                        else await interaction.reply({ content: "❌ Có lỗi xảy ra: " + e.message, ...EPH });
                } catch {}
        }
}

module.exports = { registerAll, registerForGuild, handle, buildCommands, setManager };
