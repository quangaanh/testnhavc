// Ma Sói — đầy đủ 17 vai trò, hành động qua DM
// Tác giả: tquangAhihi bot

const {
        EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder,
} = require("discord.js");

const LOBBY_MS = 90000;
const NIGHT_MS = 300000;        // 5 phút
const DAY_DISCUSS_MS = 90000;   // 1.5 phút
const VOTE_MS = 90000;          // 1.5 phút (rút gọn động)
const CUPID_MS = 60000;         // 1 phút cho Cupid pick lovers (đêm 0)
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 15;

// ---- Role definitions ----
const ROLES = {
        // PHE SÓI
        wolf:        { name: "Ma Sói",        emoji: "🐺", team: "wolf",    desc: "Mỗi đêm cùng đồng bọn vote chọn một người để giết." },
        minion:      { name: "Tay Sai",       emoji: "😈", team: "wolf",    desc: "Biết danh sách Sói ngay từ đầu. Không có kỹ năng đêm. Thắng cùng phe Sói." },
        evilseer:    { name: "Tiên Tri Ác",   emoji: "👁️", team: "wolf",    desc: "Biết danh sách Sói. Mỗi đêm soi phe của 1 người." },
        // PHE DÂN LÀNG
        seer:        { name: "Tiên Tri",      emoji: "🔮", team: "village", desc: "Mỗi đêm soi phe (Sói/Làng) của 1 người." },
        apprentice:  { name: "Học Trò",       emoji: "📚", team: "village", desc: "Khi Tiên Tri chết, bạn thừa kế khả năng Tiên Tri." },
        bodyguard:   { name: "Bảo Vệ",        emoji: "🛡️", team: "village", desc: "Mỗi đêm bảo vệ 1 người khỏi Sói (không lặp đêm liền trước)." },
        hunter:      { name: "Thợ Săn",       emoji: "🏹", team: "village", desc: "Khi chết (bất kỳ lý do), bắn chết thêm 1 người." },
        witch:       { name: "Phù Thủy",      emoji: "🧙", team: "village", desc: "Có 1 bình Hồi Sinh và 1 bình Đầu Độc, mỗi loại dùng 1 lần cả ván." },
        mayor:       { name: "Thị Trưởng",    emoji: "🎖️", team: "village", desc: "Phiếu bầu treo cổ của bạn tính gấp đôi." },
        cupid:       { name: "Thần Tình Yêu", emoji: "💘", team: "village", desc: "Đêm đầu chọn 2 người thành cặp đôi. Nếu 1 chết, người kia chết theo." },
        investigator:{ name: "Thám Tử",       emoji: "🔍", team: "village", desc: "Mỗi đêm điều tra và biết chính xác vai trò của 1 người." },
        diseased:    { name: "Người Bệnh",    emoji: "🤒", team: "village", desc: "Nếu Sói ăn bạn, đêm sau Sói bỏ qua không giết." },
        pacifist:    { name: "Hòa Bình",      emoji: "☮️", team: "village", desc: "Nếu bị Sói giết, sáng đó làng không tổ chức treo cổ." },
        lycan:       { name: "Lycan",         emoji: "🌙", team: "village", desc: "Là Dân Làng nhưng Tiên Tri soi thấy là Sói." },
        fruitbrute:  { name: "Quái Cây",      emoji: "🍎", team: "village", desc: "Là Dân Làng nhưng Tiên Tri soi thấy là Sói." },
        oldman:      { name: "Ông Già",       emoji: "👴", team: "village", desc: "Cần bị Sói tấn công 2 lần mới chết." },
        villager:    { name: "Dân Làng",      emoji: "👤", team: "village", desc: "Không có khả năng đặc biệt. Suy luận và bỏ phiếu thật tốt!" },
        // PHE CÁ NHÂN
        tanner:      { name: "Thợ Thuộc Da",  emoji: "🪓", team: "solo",    desc: "THẮNG nếu bị làng bỏ phiếu treo cổ. Hãy cư xử đáng ngờ!" },
};

const WOLF_TEAM = new Set(["wolf", "minion", "evilseer"]); // win-side
const WOLF_PACK = new Set(["wolf", "evilseer"]);            // được tham gia !soichat & biết nhau
const SEER_APPEARS_AS_WOLF = new Set(["wolf", "lycan", "fruitbrute"]);

function makeSetup(n) {
        if (n < MIN_PLAYERS) return null;
        const c = { wolf: 1, seer: 1 };
        if (n >= 5)  c.bodyguard = 1;
        if (n >= 6)  c.hunter = 1;
        if (n >= 7)  { c.witch = 1; c.diseased = 1; }
        if (n >= 8)  c.wolf = 2;
        if (n >= 10) { c.minion = 1; c.apprentice = 1; }
        if (n >= 11) c.mayor = 1;
        if (n >= 12) c.cupid = 1;
        if (n >= 13) { c.wolf = 3; c.evilseer = 1; }
        if (n >= 14) c.investigator = 1;
        if (n >= 15) c.tanner = 1;

        const assigned = Object.values(c).reduce((a, b) => a + b, 0);
        const v = n - assigned;
        if (v > 0) c.villager = v;

        // Safety balance: số sói phải nhỏ hơn số người còn lại
        const wolves = c.wolf;
        const others = n - wolves;
        if (wolves >= others) {
                c.wolf = Math.max(1, others - 1);
                const reassigned = Object.entries(c).filter(([k]) => k !== "villager")
                        .reduce((a, [, x]) => a + x, 0);
                c.villager = Math.max(0, n - reassigned);
        }
        return c;
}

function helpEmbed() {
        const fmt = r => `${ROLES[r].emoji} **${ROLES[r].name}** — ${ROLES[r].desc}`;
        const wolfRoles = ["wolf", "minion", "evilseer"];
        const villageA  = ["seer", "apprentice", "bodyguard", "hunter", "witch", "mayor", "cupid"];
        const villageB  = ["investigator", "diseased", "pacifist", "lycan", "fruitbrute", "oldman", "villager"];
        const soloRoles = ["tanner"];

        const setupLines = [];
        for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
                const s = makeSetup(n);
                const parts = Object.entries(s).filter(([, c]) => c > 0)
                        .map(([k, c]) => `${ROLES[k].emoji}×${c}`).join("  ");
                setupLines.push(`**${n}**: ${parts}`);
        }
        return new EmbedBuilder()
                .setColor(0x8b0000)
                .setTitle("🌕 Ma Sói — Hướng dẫn đầy đủ")
                .setDescription(
                        `**Lệnh:**\n` +
                        `• \`!masoi\` — mở ván | \`!masoi help\` — bảng này\n` +
                        `• \`!soichat <tin nhắn>\` — chat nội bộ Sói (DM bot, chỉ ban đêm)\n` +
                        `• \`!kênh ma sói\` / \`!bỏ kênh ma sói\` — giới hạn kênh chơi\n\n` +
                        `**Thời gian:** Lobby 90s • Đêm 5 phút • Ngày+Vote tối đa 3 phút (rút gọn động)\n\n` +
                        `**Thắng:** 🐺 Sói thắng khi số Sói+đồng minh ≥ số Làng • 🏘️ Làng thắng khi giết hết Sói • 🪓 Thợ Thuộc Da thắng riêng nếu bị treo cổ.`
                )
                .addFields(
                        { name: "━━━ ⚔️ PHE SÓI ━━━", value: wolfRoles.map(fmt).join("\n\n") },
                        { name: "━━━ 🏘️ PHE DÂN LÀNG (1) ━━━", value: villageA.map(fmt).join("\n\n") },
                        { name: "━━━ 🏘️ PHE DÂN LÀNG (2) ━━━", value: villageB.map(fmt).join("\n\n") },
                        { name: "━━━ 🎯 PHE CÁ NHÂN ━━━", value: soloRoles.map(fmt).join("\n\n") },
                        { name: `━━━ 📊 CẤU HÌNH ${MIN_PLAYERS}-${MAX_PLAYERS} NGƯỜI ━━━`, value: setupLines.join("\n") }
                );
}

function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
}

let GAME_COUNTER = 0;
const games = new Map();
const playerGameIndex = new Map();

function aliveList(game) { return [...game.players.values()].filter(p => p.alive); }

function buildTargetRows(prefix, gameId, targets, extra = []) {
        const rows = [];
        let row = new ActionRowBuilder();
        let count = 0;
        for (const t of targets) {
                if (count === 5) { rows.push(row); row = new ActionRowBuilder(); count = 0; if (rows.length === 5) break; }
                row.addComponents(new ButtonBuilder()
                        .setCustomId(`${prefix}_${gameId}_${t.id}`)
                        .setLabel(t.name.slice(0, 30))
                        .setStyle(ButtonStyle.Secondary));
                count++;
        }
        if (count > 0 && rows.length < 5) rows.push(row);
        for (const e of extra) {
                if (rows.length === 5) break;
                rows.push(new ActionRowBuilder().addComponents(e));
        }
        return rows;
}

async function dmPlayer(player, payload) {
        try {
                if (!player._dm) player._dm = await player.user.createDM();
                return await player._dm.send(payload);
        } catch (e) {
                console.error(`[MaSoi] DM fail ${player.name}: ${e.message}`);
                return null;
        }
}

// ---- Lobby ----
async function startLobby(message) {
        const channelId = message.channel.id;
        if (games.has(channelId)) {
                return message.channel.send("⏳ Đang có ván Ma Sói ở kênh này. Đợi xong rồi mở ván mới nhé!");
        }
        const gameId = `g${++GAME_COUNTER}`;
        const game = {
                id: gameId,
                channel: message.channel,
                guildId: message.guild.id,
                hostId: message.author.id,
                players: new Map(),
                phase: "lobby",
                day: 0,
                lobbyMessage: null,
                lobbyTimer: null,
                // night state
                night: {},
                witch: { healUsed: false, poisonUsed: false },
                bgLastProtected: null,
                wolfSkipNextNight: false,
                pacifistKilledLast: false,
                // vote state
                pendingVotes: null,
                voteResolver: null,
                voteDeadline: 0,
                // wolf vote state
                wolfTargets: null,
                wolfResolver: null,
        };
        games.set(channelId, game);

        const embed = new EmbedBuilder()
                .setColor(0x8b0000)
                .setTitle("🌕 Ma Sói — Tập hợp dân làng!")
                .setDescription(
                        `Người mở: <@${message.author.id}>\n\n` +
                        `Bấm **Tham gia** để vào ván. Tối thiểu **${MIN_PLAYERS}**, tối đa **${MAX_PLAYERS}** người.\n` +
                        `Host bấm **Bắt đầu** khi đủ người (hoặc tự bắt đầu sau ${LOBBY_MS/1000}s).\n\n` +
                        `⚠️ Bot sẽ gửi vai trò và mọi hành động qua **DM**. Bật DM với bot trước!\n` +
                        `Xem chi tiết vai trò: \`!masoi help\``
                )
                .addFields({ name: "👥 Người chơi (0)", value: "_Chưa có ai_" });

        const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`masoi_join_${gameId}`).setLabel("Tham gia").setEmoji("🐺").setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`masoi_leave_${gameId}`).setLabel("Rời").setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId(`masoi_begin_${gameId}`).setLabel("Bắt đầu").setEmoji("▶️").setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId(`masoi_cancel_${gameId}`).setLabel("Huỷ").setStyle(ButtonStyle.Danger),
        );
        game.lobbyMessage = await message.channel.send({ embeds: [embed], components: [row] });
        game.lobbyTimer = setTimeout(() => autoBegin(game), LOBBY_MS);
}

async function updateLobbyEmbed(game) {
        if (!game.lobbyMessage) return;
        const names = [...game.players.values()].map(p => `• ${p.name}`).join("\n") || "_Chưa có ai_";
        const embed = EmbedBuilder.from(game.lobbyMessage.embeds[0])
                .setFields({ name: `👥 Người chơi (${game.players.size}/${MAX_PLAYERS})`, value: names });
        try { await game.lobbyMessage.edit({ embeds: [embed] }); } catch (_) {}
}

async function autoBegin(game) {
        if (game.phase !== "lobby") return;
        if (game.players.size < MIN_PLAYERS) {
                await game.channel.send(`❌ Không đủ người chơi (cần ≥ ${MIN_PLAYERS}). Ván huỷ.`);
                cleanupGame(game);
                return;
        }
        await beginGame(game);
}

function cleanupGame(game) {
        if (game.lobbyTimer) clearTimeout(game.lobbyTimer);
        games.delete(game.channel.id);
        for (const p of game.players.values()) playerGameIndex.delete(p.id);
}

// ---- Begin: assign roles, intro DMs, cupid night 0 ----
async function beginGame(game) {
        if (game.lobbyTimer) clearTimeout(game.lobbyTimer);
        game.phase = "assigning";
        const n = game.players.size;
        const setup = makeSetup(n);
        if (!setup) { await game.channel.send("❌ Lỗi cấu hình."); cleanupGame(game); return; }

        const roleList = [];
        for (const [role, c] of Object.entries(setup)) {
                for (let i = 0; i < c; i++) roleList.push(role);
        }
        const shuffled = shuffle(roleList);
        const playerArr = shuffle([...game.players.values()]);
        for (let i = 0; i < playerArr.length; i++) {
                playerArr[i].role = shuffled[i];
                playerArr[i].oldmanHits = 0;
                playerArr[i].apprenticePromoted = false;
                playerArr[i].loverId = null;
        }

        try { await game.lobbyMessage.edit({ components: [] }); } catch (_) {}

        const setupText = Object.entries(setup).filter(([, c]) => c > 0)
                .map(([r, c]) => `${ROLES[r].emoji} **${ROLES[r].name}**: ${c}`).join("  •  ");
        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0x8b0000).setTitle("🎭 Ván bắt đầu!")
                        .setDescription(`Có **${n}** người chơi.\n\n**Vai trò trong ván:**\n${setupText}\n\nBot đã DM vai trò cho từng người. Mở DM với bot để xem!`)] });

        // DM mỗi người
        const wolves = playerArr.filter(p => p.role === "wolf");
        const evilseers = playerArr.filter(p => p.role === "evilseer");
        const wolfPack = [...wolves, ...evilseers]; // chat & biết nhau

        for (const p of playerArr) {
                const role = ROLES[p.role];
                let extra = "";
                if (WOLF_PACK.has(p.role)) {
                        const teammates = wolfPack.filter(w => w.id !== p.id).map(w => `${ROLES[w.role].emoji} ${w.name}`).join(", ");
                        extra = `\n\n🐺 **Bầy của bạn:** ${teammates || "(chỉ mình bạn)"}\n💬 Trong DM bot, dùng \`!soichat <tin nhắn>\` để chat với bầy lúc ban đêm.`;
                }
                if (p.role === "minion") {
                        const list = wolves.map(w => w.name).join(", ") || "(không có Sói thuần)";
                        extra = `\n\n😈 **Sói bạn cần phục vụ:** ${list}\n(Sói không biết bạn là Tay Sai)`;
                }
                await dmPlayer(p, {
                        embeds: [new EmbedBuilder()
                                .setColor(WOLF_TEAM.has(p.role) ? 0x8b0000 : (p.role === "tanner" ? 0xfee75c : 0x57f287))
                                .setTitle(`${role.emoji} Bạn là ${role.name}`)
                                .setDescription(`${role.desc}${extra}\n\nVán đang diễn ra tại **#${game.channel.name}**.`)],
                });
        }

        await new Promise(r => setTimeout(r, 2500));

        // Night 0 — Cupid pick lovers
        const cupid = playerArr.find(p => p.role === "cupid" && p.alive);
        if (cupid) await runCupidNight0(game, cupid);

        await runNight(game);
}

async function runCupidNight0(game, cupid) {
        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0xff66cc).setTitle("💘 Đêm 0 — Thần Tình Yêu thức giấc")
                        .setDescription(`Thần Tình Yêu đang chọn cặp đôi. (${CUPID_MS/1000}s)`)] });
        cupid._cupidStep = 1;
        cupid._cupidPick1 = null;
        const targets = aliveList(game);
        const cupidPromise = new Promise(resolve => { cupid._actionResolver = resolve; });
        await dmPlayer(cupid, {
                embeds: [new EmbedBuilder().setColor(0xff66cc).setTitle("💘 Đêm 0 — Chọn Người Yêu #1")
                        .setDescription("Chọn người yêu thứ nhất (có thể chọn cả chính bạn).")],
                components: buildTargetRows("masoi_cupid", game.id, targets),
        });
        await Promise.race([cupidPromise, new Promise(r => setTimeout(r, CUPID_MS))]);

        // Nếu cupid chưa pick xong, tự random
        if (!cupid._cupidPick1 || !cupid._cupidPick2) {
                const pool = shuffle(targets);
                if (!cupid._cupidPick1) cupid._cupidPick1 = pool[0].id;
                if (!cupid._cupidPick2) {
                        const second = pool.find(p => p.id !== cupid._cupidPick1);
                        if (second) cupid._cupidPick2 = second.id;
                }
        }
        const l1 = game.players.get(cupid._cupidPick1);
        const l2 = game.players.get(cupid._cupidPick2);
        if (l1 && l2 && l1.id !== l2.id) {
                l1.loverId = l2.id; l2.loverId = l1.id;
                await dmPlayer(l1, `💘 Bạn được Thần Tình Yêu ghép cặp với **${l2.name}**. Nếu một trong hai chết, người kia chết theo.`);
                await dmPlayer(l2, `💘 Bạn được Thần Tình Yêu ghép cặp với **${l1.name}**. Nếu một trong hai chết, người kia chết theo.`);
                await dmPlayer(cupid, `💘 Cặp đôi của bạn: **${l1.name}** ❤️ **${l2.name}**`);
        }
}

// ---- NIGHT ----
async function runNight(game) {
        if (!games.has(game.channel.id)) return;
        game.phase = "night";
        game.day++;
        game.night = { wolfTarget: null, seerCheck: null, evilseerCheck: null, bgProtect: null, witchHeal: null, witchPoison: null, investigatorCheck: null };

        const skipWolfTonight = game.wolfSkipNextNight;
        game.wolfSkipNextNight = false;

        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0x1a1a2e).setTitle(`🌙 Đêm ${game.day} buông xuống...`)
                        .setDescription(`Cả làng chìm vào giấc ngủ. Vai có kỹ năng hãy kiểm tra DM!\n\n⏳ Đêm kéo dài **${NIGHT_MS/60000} phút**.\n🐺 Sói có thể dùng \`!soichat <tin nhắn>\` trong DM với bot để bàn bạc.`)] });

        const alive = aliveList(game);
        const wolves = alive.filter(p => p.role === "wolf");
        const tasks = [];

        // ---- Wolves ----
        if (wolves.length > 0 && !skipWolfTonight) {
                game.wolfTargets = new Map();
                const wolfPromise = new Promise(resolve => { game.wolfResolver = resolve; });
                const targets = alive.filter(p => !WOLF_PACK.has(p.role)); // không giết đồng bọn evilseer
                for (const w of wolves) {
                        await dmPlayer(w, {
                                embeds: [new EmbedBuilder().setColor(0x8b0000).setTitle(`🐺 Đêm ${game.day} — Chọn nạn nhân`)
                                        .setDescription(`Bấm tên người bạn muốn giết. Đa số bầy quyết định.\n_Hết giờ → không giết ai._`)],
                                components: buildTargetRows("masoi_wolf", game.id, targets),
                        });
                }
                tasks.push(Promise.race([wolfPromise, new Promise(r => setTimeout(r, NIGHT_MS))]).then(() => {
                        const tally = {};
                        for (const tid of game.wolfTargets.values()) tally[tid] = (tally[tid] || 0) + 1;
                        let best = null, bestN = 0;
                        for (const [tid, n] of Object.entries(tally)) if (n > bestN) { best = tid; bestN = n; }
                        game.night.wolfTarget = best;
                }));
        } else if (skipWolfTonight) {
                for (const w of wolves) await dmPlayer(w, "🤒 Đêm qua bầy bạn ăn Người Bệnh. Tối nay bụng vẫn còn đau, **bỏ qua không giết ai**.");
        }

        // ---- Seer / promoted Apprentice ----
        const activeSeer = alive.find(p => p.role === "seer" || (p.role === "apprentice" && p.apprenticePromoted));
        if (activeSeer) {
                const targets = alive.filter(p => p.id !== activeSeer.id);
                const promise = new Promise(resolve => { activeSeer._actionResolver = resolve; });
                await dmPlayer(activeSeer, {
                        embeds: [new EmbedBuilder().setColor(0x57b9ff).setTitle(`🔮 Đêm ${game.day} — Soi`)
                                .setDescription(`Chọn 1 người để xem họ thuộc phe nào.`)],
                        components: buildTargetRows("masoi_seer", game.id, targets),
                });
                tasks.push(Promise.race([promise, new Promise(r => setTimeout(r, NIGHT_MS))]));
        }

        // ---- Evil Seer ----
        const evilSeer = alive.find(p => p.role === "evilseer");
        if (evilSeer) {
                const targets = alive.filter(p => p.id !== evilSeer.id);
                const promise = new Promise(resolve => { evilSeer._actionResolver = resolve; });
                await dmPlayer(evilSeer, {
                        embeds: [new EmbedBuilder().setColor(0x800020).setTitle(`👁️ Đêm ${game.day} — Soi đen`)
                                .setDescription(`Chọn 1 người để biết phe của họ.`)],
                        components: buildTargetRows("masoi_evilseer", game.id, targets),
                });
                tasks.push(Promise.race([promise, new Promise(r => setTimeout(r, NIGHT_MS))]));
        }

        // ---- Investigator ----
        const investigator = alive.find(p => p.role === "investigator");
        if (investigator) {
                const targets = alive.filter(p => p.id !== investigator.id);
                const promise = new Promise(resolve => { investigator._actionResolver = resolve; });
                await dmPlayer(investigator, {
                        embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle(`🔍 Đêm ${game.day} — Điều tra`)
                                .setDescription(`Chọn 1 người để biết **vai trò chính xác** của họ.`)],
                        components: buildTargetRows("masoi_invest", game.id, targets),
                });
                tasks.push(Promise.race([promise, new Promise(r => setTimeout(r, NIGHT_MS))]));
        }

        // ---- Bodyguard ----
        const bg = alive.find(p => p.role === "bodyguard");
        if (bg) {
                const excluded = game.bgLastProtected ? [game.bgLastProtected] : [];
                const targets = alive.filter(p => !excluded.includes(p.id));
                const promise = new Promise(resolve => { bg._actionResolver = resolve; });
                await dmPlayer(bg, {
                        embeds: [new EmbedBuilder().setColor(0x57f287).setTitle(`🛡️ Đêm ${game.day} — Bảo vệ`)
                                .setDescription(`Chọn 1 người để bảo vệ tối nay (không lặp đêm liền trước).`)],
                        components: buildTargetRows("masoi_bg", game.id, targets),
                });
                tasks.push(Promise.race([promise, new Promise(r => setTimeout(r, NIGHT_MS))]));
        }

        // ---- Witch (delay đến gần cuối đêm) ----
        const witch = alive.find(p => p.role === "witch");
        if (witch) {
                tasks.push((async () => {
                        await new Promise(r => setTimeout(r, Math.max(0, NIGHT_MS - 40000)));
                        if (!games.has(game.channel.id) || !witch.alive) return;
                        // Heal
                        if (!game.witch.healUsed && game.night.wolfTarget) {
                                const victim = game.players.get(game.night.wolfTarget);
                                if (victim) {
                                        const healPromise = new Promise(resolve => { witch._actionResolver = resolve; });
                                        await dmPlayer(witch, {
                                                embeds: [new EmbedBuilder().setColor(0xfee75c).setTitle(`🧙 Đêm ${game.day} — Bình Hồi Sinh`)
                                                        .setDescription(`Sói đã chọn giết **${victim.name}**. Bạn có muốn cứu họ không?`)],
                                                components: [new ActionRowBuilder().addComponents(
                                                        new ButtonBuilder().setCustomId(`masoi_witchheal_${game.id}_yes`).setLabel(`Cứu ${victim.name}`).setStyle(ButtonStyle.Success),
                                                        new ButtonBuilder().setCustomId(`masoi_witchheal_${game.id}_no`).setLabel("Bỏ qua").setStyle(ButtonStyle.Secondary),
                                                )],
                                        });
                                        await Promise.race([healPromise, new Promise(r => setTimeout(r, 15000))]);
                                }
                        }
                        // Poison
                        if (!game.witch.poisonUsed && witch.alive) {
                                const targets = aliveList(game).filter(p => p.id !== witch.id);
                                if (targets.length > 0) {
                                        const poisonPromise = new Promise(resolve => { witch._actionResolver = resolve; });
                                        await dmPlayer(witch, {
                                                embeds: [new EmbedBuilder().setColor(0x8b008b).setTitle(`🧪 Đêm ${game.day} — Bình Đầu Độc`)
                                                        .setDescription(`Đầu độc 1 người? (Có thể bỏ qua)`)],
                                                components: buildTargetRows("masoi_witchpoison", game.id, targets, [
                                                        new ButtonBuilder().setCustomId(`masoi_witchpoison_${game.id}_skip`).setLabel("Bỏ qua").setStyle(ButtonStyle.Secondary),
                                                ]),
                                        });
                                        await Promise.race([poisonPromise, new Promise(r => setTimeout(r, 15000))]);
                                }
                        }
                })());
        }

        // Đợi xong tất cả hoặc hết đêm
        await Promise.race([Promise.all(tasks), new Promise(r => setTimeout(r, NIGHT_MS))]);
        await resolveNight(game);
}

async function resolveNight(game) {
        if (!games.has(game.channel.id)) return;

        const events = []; // chuỗi mô tả sáng hôm sau
        const deaths = []; // list of {player, cause}

        // ----- Wolf attack -----
        const wolfVictimId = game.night.wolfTarget;
        if (wolfVictimId) {
                const victim = game.players.get(wolfVictimId);
                const protected = (game.night.bgProtect === wolfVictimId) || (game.night.witchHeal === wolfVictimId);
                if (protected) {
                        events.push(`🛡️ Có người bị Sói nhắm tới nhưng **đã được cứu thoát kịp thời**!`);
                } else if (victim.role === "oldman" && victim.oldmanHits === 0) {
                        victim.oldmanHits = 1;
                        events.push(`👴 Có người bị Sói tấn công nhưng **kỳ diệu sống sót**!`);
                } else {
                        deaths.push({ player: victim, cause: "wolf" });
                        if (victim.role === "diseased") game.wolfSkipNextNight = true;
                        if (victim.role === "pacifist") game.pacifistKilledLast = true;
                }
        }

        // ----- Witch poison -----
        if (game.night.witchPoison) {
                const victim = game.players.get(game.night.witchPoison);
                if (victim && victim.alive && !deaths.find(d => d.player.id === victim.id)) {
                        deaths.push({ player: victim, cause: "poison" });
                }
        }

        game.bgLastProtected = game.night.bgProtect;

        // ----- Apply deaths (lover chain) -----
        const allDeaths = [];
        const hunterShots = [];
        const apprenticesToPromote = [];

        const applyDeath = async (player, cause) => {
                if (!player.alive) return;
                player.alive = false;
                allDeaths.push({ player, cause });
                // Apprentice promotion: nếu Seer chết và Apprentice còn sống
                if (player.role === "seer") {
                        const app = aliveList(game).find(p => p.role === "apprentice" && !p.apprenticePromoted);
                        if (app) { app.apprenticePromoted = true; apprenticesToPromote.push(app); }
                }
                // Lover chain
                if (player.loverId) {
                        const lover = game.players.get(player.loverId);
                        if (lover && lover.alive) await applyDeath(lover, "lover");
                }
                // Hunter shot queue
                if (player.role === "hunter") hunterShots.push({ hunter: player, cause });
        };

        for (const d of deaths) await applyDeath(d.player, d.cause);

        // ----- Announce morning -----
        const lines = [...events];
        if (allDeaths.length === 0) {
                lines.push("🌸 Không ai chết trong đêm qua.");
        } else {
                for (const d of allDeaths) {
                        const causeText = d.cause === "wolf" ? "bị Sói giết"
                                        : d.cause === "poison" ? "chết do bị đầu độc"
                                        : d.cause === "lover" ? "chết theo bạn tình 💔"
                                        : "chết";
                        lines.push(`💀 **${d.player.name}** ${causeText} — vai trò: ${ROLES[d.player.role].emoji} ${ROLES[d.player.role].name}`);
                }
        }
        if (apprenticesToPromote.length > 0) {
                for (const a of apprenticesToPromote) {
                        await dmPlayer(a, `📚 Tiên Tri đã chết. Từ đêm sau, **bạn trở thành Tiên Tri**!`);
                }
        }

        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`☀️ Bình minh ngày ${game.day}`)
                        .setDescription(lines.join("\n"))] });

        // Hunter shots (sequential)
        for (const h of hunterShots) await triggerHunter(game, h.hunter, h.cause === "wolf" ? "đêm" : "đêm");

        const win = checkWin(game);
        if (win) return await endGame(game, win);

        await runDay(game);
}

// ---- DAY ----
async function runDay(game) {
        game.phase = "day";
        const alive = aliveList(game);

        if (game.pacifistKilledLast) {
                game.pacifistKilledLast = false;
                await game.channel.send({
                        embeds: [new EmbedBuilder().setColor(0x95a5a6).setTitle(`☮️ Hoà Bình`)
                                .setDescription(`Đêm qua **Hoà Bình** đã hy sinh. Theo di nguyện, hôm nay làng **không tổ chức treo cổ**.`)] });
                await new Promise(r => setTimeout(r, 3000));
                await runNight(game);
                return;
        }

        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`💬 Ngày ${game.day} — Thảo luận`)
                        .setDescription(`Các bạn có **${DAY_DISCUSS_MS/1000}s** để thảo luận trong kênh này.\n\n**Còn sống:** ${alive.map(p => p.name).join(", ")}`)] });
        await new Promise(r => setTimeout(r, DAY_DISCUSS_MS));
        await runVote(game);
}

async function runVote(game) {
        game.phase = "vote";
        const alive = aliveList(game);
        game.pendingVotes = new Map();
        game.voteDeadline = Date.now() + VOTE_MS;

        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(0xed4245).setTitle(`🗳️ Ngày ${game.day} — Bỏ phiếu treo cổ`)
                        .setDescription(`Mỗi người sống nhận DM để vote. Có **${VOTE_MS/1000}s** (rút gọn khi nhiều người vote).`)] });

        for (const p of alive) {
                const targets = alive.filter(t => t.id !== p.id);
                await dmPlayer(p, {
                        embeds: [new EmbedBuilder().setColor(0xed4245).setTitle(`🗳️ Vote — Ngày ${game.day}`)
                                .setDescription("Chọn 1 người để treo cổ, hoặc Bỏ qua. **Vote của bạn được giữ kín.**")],
                        components: buildTargetRows("masoi_vote", game.id, targets, [
                                new ButtonBuilder().setCustomId(`masoi_vote_${game.id}_skip`).setLabel("Bỏ qua").setStyle(ButtonStyle.Secondary),
                        ]),
                });
        }

        await new Promise(resolve => {
                game.voteResolver = resolve;
                const interval = setInterval(() => {
                        if (!games.has(game.channel.id) || !game.voteResolver) { clearInterval(interval); return; }
                        if (Date.now() >= game.voteDeadline) {
                                clearInterval(interval);
                                const r = game.voteResolver; game.voteResolver = null; r();
                        }
                }, 1000);
        });
        await resolveVote(game);
}

async function resolveVote(game) {
        const tally = {};
        let totalWeight = 0, skipCount = 0;
        for (const [voterId, tid] of game.pendingVotes) {
                const voter = game.players.get(voterId);
                const weight = (voter && voter.role === "mayor") ? 2 : 1;
                if (!tid) { skipCount++; continue; }
                tally[tid] = (tally[tid] || 0) + weight;
                totalWeight += weight;
        }
        let best = null, bestN = 0, tie = false;
        for (const [tid, n] of Object.entries(tally)) {
                if (n > bestN) { best = tid; bestN = n; tie = false; }
                else if (n === bestN) tie = true;
        }

        if (!best || tie || bestN === 0) {
                const reason = !best || bestN === 0 ? "Không ai bị bỏ phiếu treo cổ." : `Hoà phiếu (cao nhất **${bestN}**).`;
                await game.channel.send({
                        embeds: [new EmbedBuilder().setColor(0x95a5a6).setTitle("⚖️ Kết quả vote")
                                .setDescription(`Tổng số phiếu: **${totalWeight}** (bỏ qua: ${skipCount}).\n${reason}\nKhông ai bị treo cổ hôm nay.`)] });
        } else {
                const victim = game.players.get(best);
                await game.channel.send({
                        embeds: [new EmbedBuilder().setColor(0x000000).setTitle("⚰️ Treo cổ")
                                .setDescription(`💀 **${victim.name}** bị treo cổ với **${bestN} phiếu**.\nVai trò: ${ROLES[victim.role].emoji} **${ROLES[victim.role].name}**.`)] });

                // Tanner lynch → solo win!
                if (victim.role === "tanner") {
                        victim.alive = false;
                        return await endGame(game, "tanner", victim);
                }

                // Lover chain on lynch
                const chainDeaths = [];
                const applyDeath = async (player) => {
                        if (!player.alive) return;
                        player.alive = false;
                        chainDeaths.push(player);
                        if (player.role === "seer") {
                                const app = aliveList(game).find(p => p.role === "apprentice" && !p.apprenticePromoted);
                                if (app) { app.apprenticePromoted = true; await dmPlayer(app, `📚 Tiên Tri đã bị treo cổ. Từ đêm sau, **bạn trở thành Tiên Tri**!`); }
                        }
                        if (player.loverId) {
                                const lover = game.players.get(player.loverId);
                                if (lover && lover.alive) await applyDeath(lover);
                        }
                };
                await applyDeath(victim);

                // Announce lover chain deaths (skip the lynched one already announced)
                const extraDeaths = chainDeaths.filter(p => p.id !== victim.id);
                if (extraDeaths.length > 0) {
                        await game.channel.send({
                                embeds: [new EmbedBuilder().setColor(0xff66cc).setTitle("💔 Chết theo bạn tình")
                                        .setDescription(extraDeaths.map(p => `💀 **${p.name}** chết theo bạn tình — vai trò: ${ROLES[p.role].emoji} ${ROLES[p.role].name}`).join("\n"))] });
                }

                // Hunter shots
                for (const p of chainDeaths) {
                        if (p.role === "hunter") await triggerHunter(game, p, "treo cổ");
                }
        }

        const win = checkWin(game);
        if (win) return await endGame(game, win);
        await new Promise(r => setTimeout(r, 2000));
        await runNight(game);
}

// ---- Hunter ----
async function triggerHunter(game, hunter, cause) {
        const targets = aliveList(game);
        if (targets.length === 0) return;
        await game.channel.send(`🏹 **${hunter.name}** là Thợ Săn! Họ có 15s để bắn 1 phát đạn trước khi nhắm mắt...`);
        const shotPromise = new Promise(resolve => { hunter._actionResolver = resolve; });
        await dmPlayer(hunter, {
                embeds: [new EmbedBuilder().setColor(0xe67e22).setTitle(`🏹 Bạn vừa bị ${cause}!`)
                        .setDescription("Bắn 1 phát đạn mang theo 1 người, hoặc bỏ qua.")],
                components: buildTargetRows("masoi_hunter", game.id, targets, [
                        new ButtonBuilder().setCustomId(`masoi_hunter_${game.id}_skip`).setLabel("Không bắn").setStyle(ButtonStyle.Secondary),
                ]),
        });
        const targetId = await Promise.race([shotPromise, new Promise(r => setTimeout(r, 15000))]);
        if (targetId && targetId !== "skip") {
                const t = game.players.get(targetId);
                if (t && t.alive) {
                        const chain = [];
                        const apply = async (p) => {
                                if (!p.alive) return;
                                p.alive = false; chain.push(p);
                                if (p.loverId) { const l = game.players.get(p.loverId); if (l && l.alive) await apply(l); }
                        };
                        await apply(t);
                        await game.channel.send({
                                embeds: [new EmbedBuilder().setColor(0xe67e22).setTitle("💥 Phát súng cuối")
                                        .setDescription(chain.map(p => `🏹 **${hunter.name}** bắn 💀 **${p.name}** — *${ROLES[p.role].name}*!`).join("\n"))] });
                        for (const p of chain) {
                                if (p.role === "hunter" && p.id !== hunter.id) await triggerHunter(game, p, "phát súng");
                        }
                }
        }
}

// ---- Win check ----
function checkWin(game) {
        const alive = aliveList(game);
        const realWolves = alive.filter(p => p.role === "wolf").length;
        const wolfTeam = alive.filter(p => WOLF_TEAM.has(p.role)).length;
        const others = alive.length - wolfTeam;
        if (realWolves === 0) return "village";
        if (wolfTeam >= others && wolfTeam > 0) return "wolf";
        return null;
}

async function endGame(game, winner, soloPlayer = null) {
        const all = [...game.players.values()];
        const reveal = all.map(p => `${p.alive ? "🟢" : "💀"} **${p.name}** — ${ROLES[p.role].emoji} ${ROLES[p.role].name}`).join("\n");
        let title, color;
        if (winner === "wolf") { title = "🐺 BẦY SÓI THẮNG!"; color = 0x8b0000; }
        else if (winner === "village") { title = "🏘️ DÂN LÀNG THẮNG!"; color = 0x57f287; }
        else if (winner === "tanner") { title = `🪓 ${soloPlayer.name} (THỢ THUỘC DA) THẮNG RIÊNG!`; color = 0xfee75c; }
        else { title = "Ván kết thúc"; color = 0x95a5a6; }

        await game.channel.send({
                embeds: [new EmbedBuilder().setColor(color).setTitle(title)
                        .setDescription(`**Toàn bộ vai trò:**\n${reveal}`)] });
        cleanupGame(game);
}

// ---- Interaction routing ----
async function handleInteraction(interaction) {
        if (!interaction.customId.startsWith("masoi_")) return false;
        const parts = interaction.customId.split("_");
        const action = parts[1];

        // Lobby
        if (["join", "leave", "begin", "cancel"].includes(action)) {
                const gameId = parts[2];
                const game = [...games.values()].find(g => g.id === gameId);
                if (!game || game.phase !== "lobby") {
                        return await interaction.reply({ content: "❌ Sảnh chờ đã đóng.", ephemeral: true }), true;
                }
                if (action === "join") {
                        if (game.players.has(interaction.user.id)) return await interaction.reply({ content: "Bạn đã ở trong ván rồi.", ephemeral: true }), true;
                        if (game.players.size >= MAX_PLAYERS) return await interaction.reply({ content: "Đã đủ người tối đa.", ephemeral: true }), true;
                        if (playerGameIndex.has(interaction.user.id)) return await interaction.reply({ content: "Bạn đang chơi ván khác.", ephemeral: true }), true;
                        try {
                                const dm = await interaction.user.createDM();
                                await dm.send(`✅ Bạn đã tham gia ván Ma Sói tại **#${game.channel.name}**!`);
                        } catch (e) {
                                return await interaction.reply({ content: "❌ Bot không gửi được DM cho bạn. Hãy bật DM trong cài đặt server rồi thử lại!", ephemeral: true }), true;
                        }
                        const member = await game.channel.guild.members.fetch(interaction.user.id);
                        game.players.set(interaction.user.id, {
                                id: interaction.user.id, user: interaction.user, name: member.displayName,
                                role: null, alive: true, _dm: null, _actionResolver: null,
                                oldmanHits: 0, apprenticePromoted: false, loverId: null,
                        });
                        playerGameIndex.set(interaction.user.id, game.id);
                        await updateLobbyEmbed(game);
                        return await interaction.reply({ content: "✅ Đã vào ván!", ephemeral: true }), true;
                }
                if (action === "leave") {
                        if (game.players.delete(interaction.user.id)) {
                                playerGameIndex.delete(interaction.user.id);
                                await updateLobbyEmbed(game);
                        }
                        return await interaction.reply({ content: "Đã rời ván.", ephemeral: true }), true;
                }
                if (action === "begin") {
                        if (interaction.user.id !== game.hostId) return await interaction.reply({ content: "Chỉ host được bắt đầu.", ephemeral: true }), true;
                        if (game.players.size < MIN_PLAYERS) return await interaction.reply({ content: `Cần ≥ ${MIN_PLAYERS} người.`, ephemeral: true }), true;
                        await interaction.reply({ content: "Bắt đầu!", ephemeral: true });
                        await beginGame(game);
                        return true;
                }
                if (action === "cancel") {
                        if (interaction.user.id !== game.hostId) return await interaction.reply({ content: "Chỉ host được huỷ.", ephemeral: true }), true;
                        try { await game.lobbyMessage.edit({ components: [] }); } catch (_) {}
                        await game.channel.send("❌ Ván Ma Sói đã bị huỷ bởi host.");
                        cleanupGame(game);
                        return await interaction.reply({ content: "Đã huỷ.", ephemeral: true }), true;
                }
        }

        // In-game actions
        const gameId = parts[2];
        const targetId = parts[3];
        const game = [...games.values()].find(g => g.id === gameId);
        if (!game) return await interaction.reply({ content: "❌ Ván này đã kết thúc.", ephemeral: true }), true;
        const player = game.players.get(interaction.user.id);
        if (!player || !player.alive) return await interaction.reply({ content: "❌ Bạn không trong ván hoặc đã chết.", ephemeral: true }), true;

        if (action === "wolf") {
                if (player.role !== "wolf") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                game.wolfTargets.set(player.id, targetId);
                const t = game.players.get(targetId);
                await interaction.update({ content: `🐺 Bạn chọn giết **${t.name}**.`, embeds: [], components: [] });
                const wolves = aliveList(game).filter(p => p.role === "wolf" && p.id !== player.id);
                for (const w of wolves) await dmPlayer(w, `🐺 **${player.name}** đã chọn: **${t.name}**`);
                const aliveWolves = aliveList(game).filter(p => p.role === "wolf");
                if (game.wolfTargets.size >= aliveWolves.length) {
                        if (game.wolfResolver) { game.wolfResolver(); game.wolfResolver = null; }
                }
                return true;
        }
        if (action === "seer") {
                const isPromotedApp = player.role === "apprentice" && player.apprenticePromoted;
                if (player.role !== "seer" && !isPromotedApp) return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                const t = game.players.get(targetId);
                const isWolfSide = SEER_APPEARS_AS_WOLF.has(t.role);
                await interaction.update({ content: `🔮 **${t.name}** ${isWolfSide ? "🐺 **LÀ SÓI**" : "🧑 **KHÔNG phải Sói**"}.`, embeds: [], components: [] });
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "evilseer") {
                if (player.role !== "evilseer") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                const t = game.players.get(targetId);
                const side = WOLF_TEAM.has(t.role) ? "🐺 **PHE SÓI**" : (t.role === "tanner" ? "🪓 **CÁ NHÂN**" : "🏘️ **PHE LÀNG**");
                await interaction.update({ content: `👁️ **${t.name}** thuộc ${side}.`, embeds: [], components: [] });
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "invest") {
                if (player.role !== "investigator") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                const t = game.players.get(targetId);
                await interaction.update({ content: `🔍 **${t.name}** là **${ROLES[t.role].emoji} ${ROLES[t.role].name}**.`, embeds: [], components: [] });
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "bg") {
                if (player.role !== "bodyguard") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                game.night.bgProtect = targetId;
                const t = game.players.get(targetId);
                await interaction.update({ content: `🛡️ Đã bảo vệ **${t.name}** đêm nay.`, embeds: [], components: [] });
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "witchheal") {
                if (player.role !== "witch") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                if (targetId === "yes") {
                        game.night.witchHeal = game.night.wolfTarget;
                        game.witch.healUsed = true;
                        await interaction.update({ content: `🧪 Bạn đã dùng bình Hồi Sinh.`, embeds: [], components: [] });
                } else {
                        await interaction.update({ content: `🧪 Bạn bỏ qua Hồi Sinh.`, embeds: [], components: [] });
                }
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "witchpoison") {
                if (player.role !== "witch") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                if (targetId === "skip") {
                        await interaction.update({ content: `🧪 Bạn không dùng Đầu Độc.`, embeds: [], components: [] });
                } else {
                        game.night.witchPoison = targetId;
                        game.witch.poisonUsed = true;
                        const t = game.players.get(targetId);
                        await interaction.update({ content: `☠️ Bạn đã đầu độc **${t.name}**.`, embeds: [], components: [] });
                }
                if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                return true;
        }
        if (action === "cupid") {
                if (player.role !== "cupid") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                if (player._cupidStep === 1) {
                        player._cupidPick1 = targetId;
                        player._cupidStep = 2;
                        const t1 = game.players.get(targetId);
                        const targets2 = aliveList(game).filter(p => p.id !== targetId);
                        await interaction.update({
                                content: `💘 Người yêu #1: **${t1.name}**. Giờ chọn người yêu #2.`,
                                embeds: [], components: buildTargetRows("masoi_cupid", game.id, targets2),
                        });
                } else if (player._cupidStep === 2) {
                        player._cupidPick2 = targetId;
                        const t2 = game.players.get(targetId);
                        const t1 = game.players.get(player._cupidPick1);
                        await interaction.update({ content: `💘 Đã ghép cặp **${t1.name}** ❤️ **${t2.name}**.`, embeds: [], components: [] });
                        if (player._actionResolver) { player._actionResolver(); player._actionResolver = null; }
                }
                return true;
        }
        if (action === "vote") {
                if (game.phase !== "vote") return await interaction.reply({ content: "Không phải lúc vote.", ephemeral: true }), true;
                const finalTarget = targetId === "skip" ? null : targetId;
                game.pendingVotes.set(player.id, finalTarget);
                const t = finalTarget ? game.players.get(finalTarget) : null;
                await interaction.update({ content: t ? `🗳️ Bạn vote treo cổ **${t.name}**. (Giữ kín)` : "🗳️ Bạn bỏ qua.", embeds: [], components: [] });

                const voted = game.pendingVotes.size;
                const total = aliveList(game).length;
                const ratio = voted / total;
                const now = Date.now();
                if (voted >= total) game.voteDeadline = now;
                else if (ratio >= 0.75) game.voteDeadline = Math.min(game.voteDeadline, now + 10000);
                else if (ratio >= 0.5)  game.voteDeadline = Math.min(game.voteDeadline, now + 25000);
                return true;
        }
        if (action === "hunter") {
                if (player.role !== "hunter") return await interaction.reply({ content: "Không phải vai của bạn.", ephemeral: true }), true;
                await interaction.update({ content: targetId === "skip" ? "🏹 Bạn không bắn." : `🏹 Bạn nhắm vào **${game.players.get(targetId)?.name}**!`, embeds: [], components: [] });
                if (player._actionResolver) { player._actionResolver(targetId); player._actionResolver = null; }
                return true;
        }

        return true;
}

// ---- !soichat (DM) ----
async function handleDM(message) {
        const content = message.content.trim();
        if (!/^!\s*soichat\b/i.test(content)) return false;
        const text = content.replace(/^!\s*soichat\s*/i, "").trim();
        if (!text) { try { await message.reply("❌ Cú pháp: `!soichat <tin nhắn>`"); } catch (_) {} return true; }

        const gameId = playerGameIndex.get(message.author.id);
        if (!gameId) { try { await message.reply("❌ Bạn không trong ván Ma Sói nào."); } catch (_) {} return true; }
        const game = [...games.values()].find(g => g.id === gameId);
        if (!game) { try { await message.reply("❌ Ván đã kết thúc."); } catch (_) {} return true; }
        const sender = game.players.get(message.author.id);
        if (!sender || !sender.alive) { try { await message.reply("❌ Bạn không thể chat."); } catch (_) {} return true; }
        if (!WOLF_PACK.has(sender.role)) { try { await message.reply("❌ Chỉ Sói / Tiên Tri Ác mới được dùng kênh chat này."); } catch (_) {} return true; }
        if (game.phase !== "night") { try { await message.reply("⚠️ Chỉ trao đổi được vào ban đêm."); } catch (_) {} return true; }

        const others = aliveList(game).filter(p => WOLF_PACK.has(p.role) && p.id !== sender.id);
        if (others.length === 0) { try { await message.reply("❌ Bạn là thành viên duy nhất."); } catch (_) {} return true; }

        const tag = sender.role === "evilseer" ? "👁️" : "🐺";
        for (const w of others) await dmPlayer(w, `${tag} **${sender.name}**: ${text}`);
        try { await message.react("✅"); } catch (_) {}
        return true;
}

module.exports = { startLobby, handleInteraction, handleDM, helpEmbed };
