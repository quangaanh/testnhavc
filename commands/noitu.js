const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');
const { query } = require('./db');

const WORDS_FILE = path.resolve(__dirname, '../data/words.txt');
const BOT_COLOR = '#7f26fe';

const TEASE_MESSAGES = [
    '😂 <user> ơi, cụm từ đó không có trong từ điển đâu nha!',
    '🤣 <user> nhầm rồi! Thử lại đi!',
    '😏 <user> bị lộ rồi, không biết từ à?',
    '🙈 <user> ơi đọc lại luật chơi đi bạn ơi!',
    '😹 <user> đang cố tình phá game vậy?',
];

// ---- Dictionary ----
let dictionary = null;

function norm(s) {
    return s.normalize('NFC').trim().toLowerCase();
}

function loadDictionary() {
    if (dictionary) return dictionary;
    try {
        const raw = fs.readFileSync(WORDS_FILE, 'utf-8');
        dictionary = new Set(
            raw.split('\n')
                .map(w => norm(w))
                .filter(w => w && w.split(/\s+/).length >= 2)
        );
        console.log(`[NoiTu] Đã tải ${dictionary.size} cụm từ từ từ điển`);
    } catch (e) {
        console.error('[NoiTu] Không thể tải từ điển:', e.message);
        dictionary = new Set();
    }
    return dictionary;
}

function isInDictionary(phrase) {
    return loadDictionary().has(norm(phrase));
}

function getLastWord(phrase) {
    const words = norm(phrase).split(/\s+/);
    return words[words.length - 1];
}

function getFirstWord(phrase) {
    return norm(phrase).split(/\s+/)[0];
}

function hasAnyAnswer(lastWord) {
    const dict = loadDictionary();
    for (const entry of dict) {
        if (entry.split(/\s+/)[0] === lastWord) return true;
    }
    return false;
}

function getRandomStartWord() {
    const dict = loadDictionary();
    const twoWord = [...dict].filter(w => w.split(/\s+/).length === 2);
    if (twoWord.length === 0) return [...dict][0] || 'học sinh';
    // Chỉ chọn cụm mà chữ CUỐI còn có cụm khác bắt đầu bằng nó (để không bí ngay)
    const playable = twoWord.filter(w => hasAnyAnswer(getLastWord(w)));
    const pool = playable.length > 0 ? playable : twoWord;
    return pool[Math.floor(Math.random() * pool.length)];
}

// ---- Persistence (DB-backed) ----
async function saveWinner(guildId, userId, displayName, phraseCount) {
    try {
        await query(
            `INSERT INTO noitu_wins (guild_id, user_id, display_name, phrase_count) VALUES ($1,$2,$3,$4)`,
            [guildId, userId, displayName, phraseCount]
        );
    } catch (e) { console.error('[NoiTu] Lỗi lưu winner:', e.message); }
}

// ---- In-memory game states ----
const gameStates = new Map();

function getState(guildId) {
    return gameStates.get(guildId) || null;
}

function initState(guildId) {
    const state = {
        gameActive: false,
        lastWord: '',
        gameChannelId: null,
        playedWords: new Set(),
        currentRound: 0,
        errorCounts: new Map(),
        currentPlayerId: null,
    };
    gameStates.set(guildId, state);
    return state;
}

// Restore states on startup (from DB)
async function restoreStates() {
    try {
        const r = await query(`SELECT guild_id, data FROM noitu_state`);
        for (const row of r.rows) {
            const s = row.data || {};
            gameStates.set(row.guild_id, {
                gameActive: s.gameActive || false,
                lastWord: s.lastWord || '',
                gameChannelId: s.gameChannelId || null,
                playedWords: new Set(s.playedWords || []),
                currentRound: s.currentRound || 0,
                errorCounts: new Map(Object.entries(s.errorCounts || {})),
                currentPlayerId: s.currentPlayerId || null,
            });
        }
        console.log(`[NoiTu] Đã khôi phục ${r.rows.length} game states từ DB`);
    } catch (e) {
        console.error('[NoiTu] Lỗi khôi phục:', e.message);
    }
}

async function persistState(guildId) {
    const state = gameStates.get(guildId);
    if (!state) return;
    const data = {
        gameActive: state.gameActive,
        lastWord: state.lastWord,
        gameChannelId: state.gameChannelId,
        playedWords: [...state.playedWords],
        currentRound: state.currentRound,
        errorCounts: Object.fromEntries(state.errorCounts),
        currentPlayerId: state.currentPlayerId,
    };
    try {
        await query(
            `INSERT INTO noitu_state (guild_id, data, updated_at) VALUES ($1,$2::jsonb,NOW())
             ON CONFLICT (guild_id) DO UPDATE SET data=EXCLUDED.data, updated_at=NOW()`,
            [guildId, JSON.stringify(data)]
        );
    } catch (e) { console.error('[NoiTu] Lỗi persist:', e.message); }
}

// ---- Embed helpers ----
function makeEmbed(description, color = BOT_COLOR) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description)
        .setFooter({ text: 'Bot Nối Từ' })
        .setTimestamp();
}

// ---- Start / Stop game ----
async function startGame(channel) {
    const guildId = channel.guild.id;
    let state = gameStates.get(guildId) || initState(guildId);

    if (state.gameActive && state.gameChannelId === channel.id) {
        await channel.send({ embeds: [makeEmbed('Trò chơi đã bắt đầu trong kênh này rồi!', '#ff0000')] });
        return false;
    }

    const firstWord = getRandomStartWord();
    state.gameActive = true;
    state.gameChannelId = channel.id;
    state.lastWord = firstWord;
    state.playedWords = new Set([firstWord]);
    state.errorCounts = new Map();
    state.currentPlayerId = null;
    state.currentRound = (state.currentRound || 0) + 1;
    gameStates.set(guildId, state);
    await persistState(guildId);

    const lastW = getLastWord(firstWord);
    await channel.send({
        embeds: [makeEmbed(
            `🎮 Trò chơi nối từ bắt đầu (vòng ${state.currentRound})!\n` +
            `Bot gửi cụm từ đầu tiên: **${firstWord}**\n` +
            `Hãy gửi cụm từ bắt đầu bằng **"${lastW}"**!`
        )]
    });
    return true;
}

async function stopGame(channel, forced = false) {
    const guildId = channel.guild.id;
    const state = gameStates.get(guildId);
    if (!state || !state.gameActive) {
        if (!forced) await channel.send({ embeds: [makeEmbed('Hiện không có trò chơi nào đang diễn ra.', '#ff0000')] });
        return;
    }
    state.gameActive = false;
    state.lastWord = '';
    state.playedWords.clear();
    state.errorCounts.clear();
    state.currentPlayerId = null;
    gameStates.set(guildId, state);
    await persistState(guildId);
    await channel.send({ embeds: [makeEmbed('⏹ Trò chơi đã kết thúc. Dùng `!start` để bắt đầu lại.')] });
}

// ---- Handle direct messages in game channel ----
async function handleGameMessage(message) {
    const guildId = message.guild.id;
    const state = gameStates.get(guildId);
    if (!state || !state.gameActive || state.gameChannelId !== message.channel.id) return false;

    const phrase = norm(message.content);

    // Ignore command-like messages
    if (phrase.startsWith('!')) return false;

    // Must have exactly 2 words to be considered a play attempt
    const words = phrase.split(/\s+/);
    if (words.length !== 2) return false;

    // Bỏ qua tin nhắn chat thường: không bắt đầu bằng chữ yêu cầu → coi như chat, không tính sai
    const required = getLastWord(state.lastWord);
    if (getFirstWord(phrase) !== required) return false;

    // Từ đây trở đi mới coi là LƯỢT CHƠI (đã đúng chữ đầu)
    // Cannot play twice in a row
    if (state.currentPlayerId && message.author.id === state.currentPlayerId) {
        await message.react('❌');
        return true;
    }

    const addError = async () => {
        const count = (state.errorCounts.get(message.author.id) || 0) + 1;
        state.errorCounts.set(message.author.id, count);
        if (count >= 3) {
            state.errorCounts.set(message.author.id, 0);
            const tease = TEASE_MESSAGES[Math.floor(Math.random() * TEASE_MESSAGES.length)]
                .replace('<user>', `<@${message.author.id}>`);
            await message.channel.send({ embeds: [makeEmbed(tease, '#ff9900')] });
        }
        await message.react('❌');
    };

    // Check dictionary
    if (!isInDictionary(phrase)) {
        await addError();
        return true;
    }

    // Check already used
    if (state.playedWords.has(phrase)) {
        await addError();
        return true;
    }

    // Valid!
    state.lastWord = phrase;
    state.playedWords.add(phrase);
    state.errorCounts.set(message.author.id, 0);
    state.currentPlayerId = message.author.id;
    gameStates.set(guildId, state);
    await persistState(guildId);

    await message.react('✅');

    const nextRequired = getLastWord(phrase);

    // Check if any continuation exists → if not, this player wins
    if (!hasAnyAnswer(nextRequired)) {
        const phraseCount = state.playedWords.size - 1;
        const winEmbed = new EmbedBuilder()
            .setColor('#ffd700')
            .setTitle('🏆 Người Thắng Cuộc!')
            .setDescription(
                `${message.author.toString()} đã chiến thắng sau **${phraseCount} cụm từ**!\n` +
                `Không còn cụm từ nào bắt đầu bằng **"${nextRequired}"**!\n\n` +
                `Ván mới sẽ bắt đầu ngay!`
            )
            .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
            .addFields(
                { name: 'Người Chơi', value: message.author.displayName, inline: true },
                { name: 'Cụm Từ', value: `${phraseCount} cụm`, inline: true },
                { name: 'Thời Gian', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true },
            )
            .setFooter({ text: 'Bot Nối Từ - Vòng mới bắt đầu!' })
            .setTimestamp();

        await message.channel.send({ embeds: [winEmbed] });
        await saveWinner(guildId, message.author.id, message.author.displayName, phraseCount);

        // Start new game
        state.gameActive = false;
        gameStates.set(guildId, state);
        await startGame(message.channel);
        return true;
    }

    console.log(`[NoiTu][${message.guild.name}][#${state.playedWords.size}] ${phrase}`);
    return true;
}

// ---- !ranking ----
async function showRanking(message) {
    const guildId = message.guild.id;
    let r;
    try {
        r = await query(
            `SELECT user_id,
                    MAX(display_name) AS display_name,
                    COUNT(*)::int AS wins,
                    COALESCE(SUM(phrase_count),0)::int AS total_phrases
             FROM noitu_wins WHERE guild_id=$1 GROUP BY user_id`,
            [guildId]
        );
    } catch (e) {
        console.error('[NoiTu] showRanking error:', e.message);
        return message.channel.send({ embeds: [makeEmbed('❌ Lỗi đọc bảng xếp hạng. Thử lại sau.', '#ff0000')] });
    }
    const rankings = r.rows.map(row => ({
        userId: row.user_id,
        displayName: row.display_name,
        wins: row.wins,
        totalPhrases: row.total_phrases,
        points: row.wins * 100 + row.total_phrases,
    })).sort((a, b) => b.points - a.points);

    const rankText = rankings.length === 0
        ? '🌟 Chưa có ai trên bảng xếp hạng! Hãy chơi để ghi danh!'
        : rankings.slice(0, 10).map((p, i) => {
            const emoji = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `\`${i + 1}.\``;
            return `${emoji} **${p.displayName}** — ${p.points} điểm (${p.wins} lần thắng, ${p.totalPhrases} cụm từ)`;
        }).join('\n');

    const embed = new EmbedBuilder()
        .setColor('#ffd700')
        .setTitle('🏅 Bảng Xếp Hạng Nối Từ')
        .setDescription(rankText)
        .addFields(
            { name: 'Cách tính điểm', value: '100 điểm/lần thắng + 1 điểm/cụm từ', inline: false }
        )
        .setFooter({ text: 'Bot Nối Từ' })
        .setTimestamp();

    await message.channel.send({ embeds: [embed] });
}

module.exports = { startGame, stopGame, handleGameMessage, showRanking, getState, restoreStates };
