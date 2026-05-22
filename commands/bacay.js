// Game 3 Cây (Ba Cây / 3-card poker Vietnam) cho Discord.
// - Lobby + thông báo trong kênh 3cay
// - Bài + nút hành động gửi DM riêng cho từng người
// - Sáp (3 cùng rank) > Liêng (3 liên tiếp) > Điểm (tổng mod 10)
const path = require("path");
const fs = require("fs");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const {
        EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
        ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
} = require("discord.js");
const { getCoins, trySpend, addCoins, formatCoins } = require("./coins");

const CARDS_DIR = path.join(__dirname, "..", "assets", "cards");
const MIN_PLAYERS = 3;
const MAX_PLAYERS = 6;
const DEFAULT_ANTE = 1000;
const TURN_TIMEOUT_MS = 60 * 1000;

const RANK_VAL = { "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, jack: 11, queen: 12, king: 13, ace: 14 };
const SUIT_SYM = { clubs: "♣", diamonds: "♦", hearts: "♥", spades: "♠" };
const RANK_DISP = { 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9", 10: "10", 11: "J", 12: "Q", 13: "K", 14: "A" };

function cardFile(rname, sname) {
        const suffix = ["jack", "queen", "king"].includes(rname) ? "2" : "";
        return path.join(CARDS_DIR, `${rname}_of_${sname}${suffix}.png`);
}

function buildDeck() {
        const deck = [];
        for (const [rname, rval] of Object.entries(RANK_VAL)) {
                for (const [sname] of Object.entries(SUIT_SYM)) {
                        deck.push({
                                rank: rval, rname, sname,
                                disp: `${RANK_DISP[rval]}${SUIT_SYM[sname]}`,
                                file: cardFile(rname, sname),
                        });
                }
        }
        return deck;
}
const FULL_DECK = buildDeck();

function shuffle(a) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function cardPoint(rv) { if (rv === 14) return 1; if (rv >= 10) return 10; return rv; }
function lieRank(rv) { return rv === 14 ? 1 : rv; }

// score = [type, primary, ...tiebreakers]
function handScore(hand) {
        const ranks = hand.map(c => c.rank);
        if (new Set(ranks).size === 1) {
                const r = ranks[0] === 14 ? 1 : ranks[0];
                return [2, r]; // Sáp
        }
        const lr = ranks.map(lieRank).sort((a, b) => a - b);
        if (lr[2] - lr[0] === 2 && new Set(lr).size === 3) return [1, lr[2]]; // Liêng
        return [0, ranks.reduce((s, r) => s + cardPoint(r), 0) % 10]; // Điểm
}
function cmpScore(a, b) { if (a[0] !== b[0]) return a[0] - b[0]; return a[1] - b[1]; }
function handLabel(score, hand) {
        if (score[0] === 2) return `Sáp ${RANK_DISP[hand[0].rank]} 🎯`;
        if (score[0] === 1) return `Liêng 🔗 (tới ${RANK_DISP[hand[0].rank === 14 ? 14 : 0] || score[1]})`;
        return `Điểm ${score[1]}`;
}
function handDisplay(hand) { return hand.map(c => c.disp).join("  "); }

// Vẽ 3 lá bài thành 1 PNG
async function renderHand(hand) {
        const H = 280, gap = 16, pad = 8;
        const imgs = await Promise.all(hand.map(c => loadImage(c.file)));
        const resized = imgs.map(img => ({ w: Math.round(img.width * H / img.height), h: H, img }));
        const totalW = resized.reduce((s, r) => s + r.w, 0) + gap * (resized.length - 1) + pad * 2;
        const totalH = H + pad * 2;
        const canvas = createCanvas(totalW, totalH);
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, totalW, totalH);
        let x = pad;
        for (const r of resized) { ctx.drawImage(r.img, x, pad, r.w, r.h); x += r.w + gap; }
        return canvas.toBuffer("image/png");
}

// ─── State ──────────────────────────────────
// rooms: Map<channelId, room>
const rooms = new Map();
const userActiveGame = new Map(); // userId → channelId
const turnTimers = new Map(); // channelId → Timeout

function fmt(n) { return Number(n).toLocaleString("vi-VN"); }

// ─── Lobby ──────────────────────────────────
async function startLobby(message, anteArg) {
        const chanId = message.channel.id;
        if (rooms.has(chanId)) {
                await message.reply("❌ Đã có 1 phòng 3 cây đang mở ở kênh này.");
                return;
        }
        let ante = DEFAULT_ANTE;
        if (anteArg) {
                const n = parseAmount(anteArg);
                if (n && n > 0) ante = n;
        }
        const bal = await getCoins(message.guild.id, message.author.id);
        if (bal < ante) { await message.reply(`❌ Bạn không đủ **${fmt(ante)}** xu để tạo phòng.`); return; }
        if (userActiveGame.has(message.author.id)) { await message.reply("❌ Bạn đang trong 1 phòng 3 cây khác."); return; }

        const room = {
                channelId: chanId,
                guildId: message.guild.id,
                hostId: message.author.id,
                hostName: message.author.username,
                ante,
                state: "waiting", // waiting | betting | ended
                players: [{ id: message.author.id, name: message.author.username }],
                hands: new Map(), // userId → hand[]
                bets: new Map(),  // userId → coins put into pot
                folded: new Set(),
                needsAction: new Set(),
                activeOrder: [],
                turnIdx: 0,
                currentBet: 0,
                pot: 0,
                lastRaiser: null,
                inviteMsgId: null,
                dmMsgIds: new Map(),  // userId → last interactive DM message id (xoá khi turn xong)
                channelMsgs: [],      // tất cả message id bot gửi trong kênh
                client: message.client,
        };
        rooms.set(chanId, room);
        userActiveGame.set(message.author.id, chanId);
        const sent = await message.channel.send({ embeds: [lobbyEmbed(room)], components: lobbyButtons(room) });
        room.inviteMsgId = sent.id;
        room.channelMsgs.push(sent.id);
}

function lobbyEmbed(room) {
        const lines = room.players.map((p, i) => `${i + 1}. **${p.name}**`).join("\n");
        return new EmbedBuilder()
                .setColor(0xeab308)
                .setTitle("🃏 Phòng 3 Cây")
                .setDescription(
                        `👑 Chủ phòng: **${room.hostName}**\n` +
                        `💰 Cược: **${fmt(room.ante)}** xu/người\n` +
                        `👥 Người chơi: **${room.players.length}/${MAX_PLAYERS}** (tối thiểu ${MIN_PLAYERS})\n\n` +
                        `**Danh sách:**\n${lines}\n\n` +
                        `Cần **bật cho phép DM từ bot** để nhận bài. Chủ phòng bấm **Bắt đầu** khi đủ ${MIN_PLAYERS} người.`
                )
                .setFooter({ text: "Sáp > Liêng > Điểm. Lệnh: !3cay [tiền] | !3cay huỷ" });
}

function lobbyButtons(room) {
        return [new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`bacay_join_${room.channelId}`).setLabel("🙋 Tham gia").setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`bacay_start_${room.channelId}`).setLabel("▶️ Bắt đầu").setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId(`bacay_cancel_${room.channelId}`).setLabel("✖️ Huỷ").setStyle(ButtonStyle.Danger),
        )];
}

function parseAmount(s) {
        s = String(s).toLowerCase().replace(/[.,\s]/g, "");
        if (/^\d+$/.test(s)) return parseInt(s, 10);
        const m = s.match(/^(\d+)(k|m|b)(\d?)$/);
        if (!m) return null;
        const unit = { k: 1e3, m: 1e6, b: 1e9 }[m[2]];
        const base = parseInt(m[1], 10) * unit;
        const dec = m[3] ? parseInt(m[3], 10) * unit / 10 : 0;
        return Math.floor(base + dec);
}

// ─── Interactions ───────────────────────────
async function handleInteraction(interaction) {
        const id = interaction.customId;
        if (id.startsWith("bacay_join_"))   return await onJoin(interaction);
        if (id.startsWith("bacay_start_"))  return await onStart(interaction);
        if (id.startsWith("bacay_cancel_")) return await onCancel(interaction);
        if (id.startsWith("bacay_fold_"))   return await onFold(interaction);
        if (id.startsWith("bacay_call_"))   return await onCall(interaction);
        if (id.startsWith("bacay_raise_"))  return await onRaiseClick(interaction);
}

async function handleModal(interaction) {
        if (interaction.customId.startsWith("bacay_raisemodal_")) return await onRaiseSubmit(interaction);
}

function parseId(id, prefix) {
        const rest = id.slice(prefix.length);
        const parts = rest.split("_");
        return parts;
}

async function onJoin(interaction) {
        const [chanId] = parseId(interaction.customId, "bacay_join_");
        const room = rooms.get(chanId);
        if (!room || room.state !== "waiting") return interaction.reply({ content: "❌ Phòng đã đóng.", ephemeral: true });
        if (room.players.some(p => p.id === interaction.user.id)) return interaction.reply({ content: "Bạn đã trong phòng.", ephemeral: true });
        if (room.players.length >= MAX_PLAYERS) return interaction.reply({ content: "❌ Phòng đầy.", ephemeral: true });
        if (userActiveGame.has(interaction.user.id)) return interaction.reply({ content: "❌ Bạn đang trong 1 phòng khác.", ephemeral: true });
        const bal = await getCoins(room.guildId, interaction.user.id);
        if (bal < room.ante) return interaction.reply({ content: `❌ Bạn không đủ ${fmt(room.ante)} xu.`, ephemeral: true });
        // Test DM mở được không
        try {
                const dm = await interaction.user.createDM();
                await dm.send(`✅ Bạn vừa vào phòng 3 cây ở <#${chanId}>. Khi game bắt đầu, bài sẽ được gửi vào đây.`);
        } catch (e) {
                return interaction.reply({ content: "❌ Bot không gửi được DM cho bạn. Hãy bật **DM từ server** rồi tham gia lại.", ephemeral: true });
        }
        room.players.push({ id: interaction.user.id, name: interaction.user.username });
        userActiveGame.set(interaction.user.id, chanId);
        await interaction.update({ embeds: [lobbyEmbed(room)], components: lobbyButtons(room) });
}

async function onCancel(interaction) {
        const [chanId] = parseId(interaction.customId, "bacay_cancel_");
        const room = rooms.get(chanId);
        if (!room) return interaction.reply({ content: "❌ Không có phòng.", ephemeral: true });
        if (interaction.user.id !== room.hostId) return interaction.reply({ content: "❌ Chỉ chủ phòng huỷ được.", ephemeral: true });
        if (room.state === "betting") {
                // hoàn ante cho người chưa fold
                for (const p of room.players) if (!room.folded.has(p.id)) await addCoins(room.guildId, p.id, room.bets.get(p.id) || 0);
        }
        await closeRoom(room, "🗑️ Phòng đã bị huỷ. Tiền đặt được hoàn lại.");
        try { await interaction.deferUpdate(); } catch (_) {}
}

async function onStart(interaction) {
        const [chanId] = parseId(interaction.customId, "bacay_start_");
        const room = rooms.get(chanId);
        if (!room || room.state !== "waiting") return interaction.reply({ content: "❌ Phòng không sẵn sàng.", ephemeral: true });
        if (interaction.user.id !== room.hostId) return interaction.reply({ content: "❌ Chỉ chủ phòng bắt đầu được.", ephemeral: true });
        if (room.players.length < MIN_PLAYERS) return interaction.reply({ content: `❌ Cần ít nhất ${MIN_PLAYERS} người.`, ephemeral: true });
        // Khoá ngay để tránh double-start
        room.state = "starting";
        await interaction.deferUpdate().catch(() => {});

        // Trừ ante
        const valid = [];
        for (const p of room.players) {
                const ok = await trySpend(room.guildId, p.id, room.ante);
                if (ok !== null) {
                        valid.push(p);
                        room.bets.set(p.id, room.ante);
                        room.pot += room.ante;
                } else {
                        await sendChannel(room, `⚠️ **${p.name}** không đủ xu → bị loại.`);
                        userActiveGame.delete(p.id);
                }
        }
        if (valid.length < MIN_PLAYERS) {
                for (const p of valid) await addCoins(room.guildId, p.id, room.ante);
                await closeRoom(room, "❌ Không đủ người có xu. Đã hoàn tiền.");
                return;
        }
        room.players = valid;
        // Chia bài
        const deck = shuffle(FULL_DECK);
        let idx = 0;
        for (const p of valid) { room.hands.set(p.id, deck.slice(idx, idx + 3)); idx += 3; }
        // Gửi bài DM
        const dealtOk = [];
        for (const p of valid) {
                try {
                        const buf = await renderHand(room.hands.get(p.id));
                        const att = new AttachmentBuilder(buf, { name: "hand.png" });
                        const dm = await room.client.users.cache.get(p.id)?.createDM() || await room.client.users.fetch(p.id).then(u => u.createDM());
                        await dm.send({
                                content: `🃏 **Bài của bạn** trong phòng <#${chanId}>: \`${handDisplay(room.hands.get(p.id))}\`\n💰 Cược: **${fmt(room.ante)}** xu — Hũ: **${fmt(room.pot)}** xu\n\nĐợi đến lượt bạn...`,
                                files: [att],
                        });
                        dealtOk.push(p);
                } catch (e) {
                        console.error("[3cay] DM fail:", e.message);
                        await sendChannel(room, `⚠️ **${p.name}** không nhận được bài → bị loại, hoàn tiền.`);
                        await addCoins(room.guildId, p.id, room.ante);
                        room.pot -= room.ante;
                        room.bets.delete(p.id);
                        userActiveGame.delete(p.id);
                }
        }
        if (dealtOk.length < MIN_PLAYERS) {
                // Hoàn tiền cho tất cả người đã trừ ante nhưng game không chạy được
                for (const p of dealtOk) {
                        await addCoins(room.guildId, p.id, room.ante);
                        room.pot -= room.ante;
                }
                await closeRoom(room, `❌ Không đủ người nhận bài (cần ${MIN_PLAYERS}). Phòng huỷ, hoàn tiền.`);
                return;
        }
        room.players = dealtOk;
        room.activeOrder = dealtOk.map(p => p.id);
        room.needsAction = new Set(room.activeOrder);
        room.currentBet = 0;
        room.state = "betting";

        // Disable lobby buttons
        try {
                const m = await room.client.channels.cache.get(chanId)?.messages.fetch(room.inviteMsgId);
                await m?.edit({ components: [] });
        } catch (_) {}

        await sendChannel(room,
                `🎮 **Bắt đầu game 3 Cây!**\n🏺 Hũ: **${fmt(room.pot)}** xu\n👥 ${dealtOk.length} người chơi: ${dealtOk.map(p => `**${p.name}**`).join(", ")}`
        );
        setTimeout(() => nextTurn(room).catch(e => console.error("[3cay] turn:", e)), 1500);
}

async function sendChannel(room, content, opts = {}) {
        try {
                const ch = await room.client.channels.fetch(room.channelId);
                const m = await ch.send({ content, ...opts });
                room.channelMsgs.push(m.id);
                return m;
        } catch (e) { console.error("[3cay] sendChannel:", e.message); }
}

async function nextTurn(room) {
        if (room.state !== "betting") return;
        const active = room.activeOrder.filter(uid => !room.folded.has(uid));
        if (active.length <= 1) return await endGame(room, "last");
        const needs = [...room.needsAction].filter(uid => !room.folded.has(uid));
        if (needs.length === 0) return await endGame(room, "showdown");

        // Tìm người tiếp theo trong activeOrder
        const n = room.activeOrder.length;
        const start = room.turnIdx % n;
        let current = null;
        for (let i = 0; i < n; i++) {
                const uid = room.activeOrder[(start + i) % n];
                if (!room.folded.has(uid) && room.needsAction.has(uid)) { current = uid; room.turnIdx = (start + i + 1) % n; break; }
        }
        if (!current) return await endGame(room, "showdown");

        const player = room.players.find(p => p.id === current);
        const callAmt = room.currentBet - (room.bets.get(current) || 0);
        await sendChannel(room,
                `⏳ Đến lượt **${player.name}**...\n🏺 Hũ: **${fmt(room.pot)}** xu` +
                (room.currentBet ? ` | Cược cao nhất: **${fmt(room.currentBet)}** xu` : "")
        );

        try {
                const user = await room.client.users.fetch(current);
                const dm = await user.createDM();
                const buttons = new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId(`bacay_fold_${room.channelId}_${current}`).setLabel("🃏 Úp bài").setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder().setCustomId(`bacay_raise_${room.channelId}_${current}`).setLabel("📈 Tố").setStyle(ButtonStyle.Primary),
                );
                if (callAmt > 0) {
                        buttons.addComponents(new ButtonBuilder().setCustomId(`bacay_call_${room.channelId}_${current}`).setLabel(`✅ Theo (${fmt(callAmt)})`).setStyle(ButtonStyle.Success));
                } else {
                        buttons.addComponents(new ButtonBuilder().setCustomId(`bacay_call_${room.channelId}_${current}`).setLabel("✅ Theo (0)").setStyle(ButtonStyle.Success));
                }
                const dmMsg = await dm.send({
                        content: `🎯 **Đến lượt bạn!**\n🃏 Bài: \`${handDisplay(room.hands.get(current))}\`\n🏺 Hũ: **${fmt(room.pot)}** xu` + (callAmt > 0 ? `\n📌 Cần theo: **${fmt(callAmt)}** xu` : "") + `\n\nChọn hành động trong 60 giây:`,
                        components: [buttons],
                });
                room.dmMsgIds.set(current, dmMsg.id);
        } catch (e) {
                // Không DM được → tự fold
                console.error("[3cay] turn DM fail:", e.message);
                room.folded.add(current);
                room.needsAction.delete(current);
                await sendChannel(room, `⚠️ **${player.name}** không nhận được DM → tự úp bài.`);
                return await nextTurn(room);
        }

        // Auto-fold timer
        clearTimeout(turnTimers.get(room.channelId));
        const turnUser = current;
        turnTimers.set(room.channelId, setTimeout(async () => {
                const r = rooms.get(room.channelId);
                if (!r || r.state !== "betting") return;
                if (!r.needsAction.has(turnUser) || r.folded.has(turnUser)) return;
                r.folded.add(turnUser); r.needsAction.delete(turnUser);
                const name = r.players.find(p => p.id === turnUser)?.name || "?";
                await sendChannel(r, `⏰ **${name}** quá 60s → tự úp bài.`);
                await nextTurn(r);
        }, TURN_TIMEOUT_MS));
}

// Guard cho action button: kiểm tra interaction còn hợp lệ với turn hiện tại
function guardAction(interaction, kind) {
        const parts = parseId(interaction.customId, `bacay_${kind}_`);
        const chanId = parts[0]; const uid = parts[1];
        if (interaction.user.id !== uid) { interaction.reply({ content: "❌ Không phải lượt của bạn.", ephemeral: true }).catch(() => {}); return null; }
        const room = rooms.get(chanId);
        if (!room || room.state !== "betting") { interaction.reply({ content: "❌ Game đã kết thúc.", ephemeral: true }).catch(() => {}); return null; }
        if (room.folded.has(uid)) { interaction.reply({ content: "❌ Bạn đã úp bài rồi.", ephemeral: true }).catch(() => {}); return null; }
        if (!room.needsAction.has(uid)) { interaction.reply({ content: "❌ Hiện không phải lượt của bạn (nút cũ).", ephemeral: true }).catch(() => {}); return null; }
        return { chanId, uid, room };
}

// ─── Action handlers (DM buttons) ───────────
async function onFold(interaction) {
        const g = guardAction(interaction, "fold"); if (!g) return;
        const { chanId, uid, room } = g;
        clearTimeout(turnTimers.get(chanId));
        room.folded.add(uid); room.needsAction.delete(uid);
        await interaction.update({ content: "🃏 Bạn đã úp bài.", components: [] });
        const name = room.players.find(p => p.id === uid)?.name || "?";
        await sendChannel(room, `🃏 **${name}** đã úp bài.`);
        setTimeout(() => nextTurn(room).catch(() => {}), 600);
}

async function onCall(interaction) {
        const g = guardAction(interaction, "call"); if (!g) return;
        const { chanId, uid, room } = g;
        clearTimeout(turnTimers.get(chanId));
        const callAmt = room.currentBet - (room.bets.get(uid) || 0);
        if (callAmt <= 0) {
                room.needsAction.delete(uid);
                await interaction.update({ content: "✅ Bạn đã theo (không tốn thêm).", components: [] });
                const name = room.players.find(p => p.id === uid)?.name || "?";
                await sendChannel(room, `✅ **${name}** check.`);
                setTimeout(() => nextTurn(room).catch(() => {}), 600);
                return;
        }
        const ok = await trySpend(room.guildId, uid, callAmt);
        if (ok === null) {
                room.folded.add(uid); room.needsAction.delete(uid);
                await interaction.update({ content: "💸 Không đủ xu → tự úp bài.", components: [] });
                const name = room.players.find(p => p.id === uid)?.name || "?";
                await sendChannel(room, `💸 **${name}** không đủ xu → úp bài.`);
                setTimeout(() => nextTurn(room).catch(() => {}), 600);
                return;
        }
        room.bets.set(uid, (room.bets.get(uid) || 0) + callAmt);
        room.pot += callAmt;
        room.needsAction.delete(uid);
        await interaction.update({ content: `✅ Đã theo **${fmt(callAmt)}** xu.`, components: [] });
        const name = room.players.find(p => p.id === uid)?.name || "?";
        await sendChannel(room, `✅ **${name}** theo **${fmt(callAmt)}** xu. 🏺 Hũ: **${fmt(room.pot)}**`);
        setTimeout(() => nextTurn(room).catch(() => {}), 600);
}

async function onRaiseClick(interaction) {
        const g = guardAction(interaction, "raise"); if (!g) return;
        const { chanId, uid, room } = g;
        const minRaise = Math.max(room.currentBet - (room.bets.get(uid) || 0) + 1, 1);
        const modal = new ModalBuilder()
                .setCustomId(`bacay_raisemodal_${chanId}_${uid}`)
                .setTitle("📈 Tố — Nhập số xu");
        modal.addComponents(new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                        .setCustomId("amount")
                        .setLabel(`Số xu muốn tố (≥ ${fmt(minRaise)})`)
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder("Ví dụ: 5000 hoặc 5k, 1m2")
                        .setRequired(true)
        ));
        await interaction.showModal(modal);
}

async function onRaiseSubmit(interaction) {
        const parts = parseId(interaction.customId, "bacay_raisemodal_");
        const chanId = parts[0]; const uid = parts[1];
        if (interaction.user.id !== uid) return interaction.reply({ content: "❌ Sai user.", ephemeral: true });
        const room = rooms.get(chanId);
        if (!room || room.state !== "betting") return interaction.reply({ content: "❌ Game đã kết thúc.", ephemeral: true });
        if (room.folded.has(uid)) return interaction.reply({ content: "❌ Bạn đã úp bài rồi.", ephemeral: true });
        if (!room.needsAction.has(uid)) return interaction.reply({ content: "❌ Hiện không phải lượt của bạn (modal cũ).", ephemeral: true });
        clearTimeout(turnTimers.get(chanId));
        const raw = interaction.fields.getTextInputValue("amount");
        const amount = parseAmount(raw);
        if (!amount || amount <= 0) return interaction.reply({ content: "❌ Số xu không hợp lệ.", ephemeral: true });
        const minRaise = Math.max(room.currentBet - (room.bets.get(uid) || 0) + 1, 1);
        if (amount < minRaise) return interaction.reply({ content: `❌ Tố tối thiểu **${fmt(minRaise)}** xu (để theo + thêm).`, ephemeral: true });
        const ok = await trySpend(room.guildId, uid, amount);
        if (ok === null) {
                const bal = await getCoins(room.guildId, uid);
                return interaction.reply({ content: `❌ Không đủ xu. Số dư: **${fmt(bal)}**.`, ephemeral: true });
        }
        room.bets.set(uid, (room.bets.get(uid) || 0) + amount);
        room.pot += amount;
        const newBet = room.bets.get(uid);
        if (newBet > room.currentBet) {
                room.currentBet = newBet;
                room.lastRaiser = uid;
                for (const u of room.activeOrder) if (!room.folded.has(u) && u !== uid) room.needsAction.add(u);
        }
        room.needsAction.delete(uid);
        await interaction.reply({ content: `📈 Đã tố **${fmt(amount)}** xu. 🏺 Hũ: **${fmt(room.pot)}**`, ephemeral: true });
        const name = room.players.find(p => p.id === uid)?.name || "?";
        await sendChannel(room, `📈 **${name}** tố **${fmt(amount)}** xu! Cược cao nhất: **${fmt(room.currentBet)}**. 🏺 Hũ: **${fmt(room.pot)}**`);
        setTimeout(() => nextTurn(room).catch(() => {}), 600);
}

// ─── Showdown ───────────────────────────────
async function endGame(room, reason) {
        room.state = "ended";
        clearTimeout(turnTimers.get(room.channelId));
        turnTimers.delete(room.channelId);
        const active = room.activeOrder.filter(uid => !room.folded.has(uid));
        if (reason === "last" && active.length === 1) {
                const winner = active[0];
                const wName = room.players.find(p => p.id === winner)?.name || "?";
                await addCoins(room.guildId, winner, room.pot);
                await sendChannel(room, `🏆 **${wName}** thắng vì là người duy nhất còn lại!\n🏺 Nhận **${fmt(room.pot)}** xu.`);
                cleanup(room);
                return;
        }
        if (active.length === 0) { cleanup(room); return; }

        const scored = active.map(uid => ({ uid, hand: room.hands.get(uid), score: handScore(room.hands.get(uid)) }));
        scored.sort((a, b) => cmpScore(b.score, a.score));
        const winner = scored[0];
        const wName = room.players.find(p => p.id === winner.uid)?.name || "?";
        await addCoins(room.guildId, winner.uid, room.pot);

        const lines = ["🃏 **MỞ BÀI!**", ""];
        for (const s of scored) {
                const name = room.players.find(p => p.id === s.uid)?.name || "?";
                const mark = s.uid === winner.uid ? "🏆 " : "  ";
                lines.push(`${mark}**${name}**: \`${handDisplay(s.hand)}\` — ${handLabel(s.score, s.hand)}`);
        }
        // Hiện cả người fold (chỉ bài, không tính)
        for (const uid of room.activeOrder) {
                if (room.folded.has(uid)) {
                        const name = room.players.find(p => p.id === uid)?.name || "?";
                        const h = room.hands.get(uid);
                        if (h) lines.push(`  ~~**${name}** (úp)~~: \`${handDisplay(h)}\``);
                }
        }
        lines.push("", `🏆 **${wName}** thắng hũ **${fmt(room.pot)}** xu!`);
        await sendChannel(room, lines.join("\n"));
        cleanup(room);
}

function cleanup(room) {
        for (const p of room.players) userActiveGame.delete(p.id);
        rooms.delete(room.channelId);
}

async function closeRoom(room, msg) {
        if (msg) await sendChannel(room, msg);
        try {
                const ch = await room.client.channels.fetch(room.channelId);
                const m = await ch.messages.fetch(room.inviteMsgId).catch(() => null);
                if (m) await m.edit({ components: [] }).catch(() => {});
        } catch (_) {}
        clearTimeout(turnTimers.get(room.channelId));
        cleanup(room);
}

async function cancelCommand(message) {
        const room = rooms.get(message.channel.id);
        if (!room) return message.reply("❌ Không có phòng 3 cây ở kênh này.");
        if (message.author.id !== room.hostId) return message.reply("❌ Chỉ chủ phòng huỷ được.");
        if (room.state === "betting") {
                for (const p of room.players) if (!room.folded.has(p.id)) await addCoins(room.guildId, p.id, room.bets.get(p.id) || 0);
        }
        await closeRoom(room, "🗑️ Phòng đã bị huỷ. Tiền được hoàn lại.");
}

module.exports = { startLobby, handleInteraction, handleModal, cancelCommand };
