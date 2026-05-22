// TikTok — dùng API tikwm.com (port từ download_tiktok trong tài liệu Python)
const axios = require("axios");
const { EmbedBuilder, AttachmentBuilder } = require("discord.js");

const TIKWM = "https://www.tikwm.com";
const MAX_DISCORD = 24 * 1024 * 1024; // 24MB safe cho Discord (limit 25MB)

function fmtCount(n) {
        if (n == null) return "0";
        if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
        if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
        return String(n);
}

// Lấy data từ URL TikTok (vt./vm./www. đều được)
async function fetchTikTokByUrl(url) {
        try {
                const r = await axios.post(
                        `${TIKWM}/api/`,
                        new URLSearchParams({ url, hd: "1" }).toString(),
                        {
                                timeout: 30000,
                                headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0" },
                        }
                );
                if (r.data?.code !== 0) return null;
                return r.data.data;
        } catch (e) {
                console.error("[TikTok] fetchByUrl:", e.message);
                return null;
        }
}

// Tìm video TikTok theo từ khoá
async function searchTikTok(keyword, count = 30) {
        try {
                const r = await axios.get(`${TIKWM}/api/feed/search`, {
                        params: { keywords: keyword, count, cursor: Math.floor(Math.random() * 50) },
                        timeout: 20000,
                        headers: { "User-Agent": "Mozilla/5.0" },
                });
                if (r.data?.code !== 0) return [];
                return r.data.data?.videos || [];
        } catch (e) {
                console.error("[TikTok] search:", e.message);
                return [];
        }
}

// Map các category → từ khoá search (random pick 1 keyword mỗi lần)
const CATEGORIES = {
        gai: ["gaixinh", "gaixinhtiktok", "hotgirl", "gaihanquoc", "gaixinhvietnam"],
        trai: ["trai6mui", "traidep", "menfitness", "gymboy", "sixpack"],
        cosplay: ["cosplay", "cosplayer", "cosplaygirl", "anime cosplay", "cosplay vietnam"],
};

function resolveCategory(input) {
        if (!input) return null;
        const s = input.toLowerCase().trim();
        if (["gai", "gái", "gaixinh", "girl", "hotgirl"].includes(s)) return "gai";
        if (["trai", "trai6mui", "boy", "gym", "6mui", "sixpack"].includes(s) || s.includes("6 múi") || s.includes("trai")) return "trai";
        if (["cos", "cosplay", "cos play"].includes(s) || s.includes("cosplay")) return "cosplay";
        return null;
}

// Tải buffer từ URL (giới hạn 50MB)
async function downloadBuffer(url, timeout = 60000) {
        const r = await axios.get(url, {
                responseType: "arraybuffer",
                timeout,
                maxContentLength: 50 * 1024 * 1024,
                headers: { "User-Agent": "Mozilla/5.0", "Referer": "https://www.tiktok.com/" },
        });
        return Buffer.from(r.data);
}

function buildEmbed(data) {
        const author = data.author || {};
        const uname = author.unique_id || "tiktok";
        const e = new EmbedBuilder()
                .setColor(0xff0050)
                .setTitle(`🎵 ${author.nickname || uname}`)
                .setURL(`https://www.tiktok.com/@${uname}/video/${data.id}`)
                .setDescription(data.title ? data.title.slice(0, 500) : "_Không có mô tả_")
                .addFields(
                        { name: "👤 User", value: `@${uname}`, inline: true },
                        { name: "❤️ Likes", value: fmtCount(data.digg_count), inline: true },
                        { name: "💬 Comments", value: fmtCount(data.comment_count), inline: true },
                        { name: "🔄 Shares", value: fmtCount(data.share_count), inline: true },
                        { name: "📥 Downloads", value: fmtCount(data.download_count), inline: true },
                        { name: "👁️ Views", value: fmtCount(data.play_count), inline: true },
                );
        if (author.avatar) e.setThumbnail(author.avatar);
        if (data.music_info?.title) e.setFooter({ text: `🎶 ${data.music_info.title} — ${data.music_info.author || ""}` });
        return e;
}

// Gửi 1 video / album ảnh TikTok lên kênh từ data tikwm
async function sendTikTokData(channel, data, status) {
        const embed = buildEmbed(data);

        // Album ảnh
        if (Array.isArray(data.images) && data.images.length > 0) {
                const files = [];
                for (let i = 0; i < Math.min(data.images.length, 10); i++) {
                        try {
                                const buf = await downloadBuffer(data.images[i], 30000);
                                if (buf.length <= MAX_DISCORD) {
                                        files.push(new AttachmentBuilder(buf, { name: `tiktok_${data.id}_${i + 1}.jpg` }));
                                }
                        } catch (_) {}
                }
                if (files.length === 0) {
                        if (status) await status.edit("❌ Không tải được ảnh từ TikTok.");
                        return false;
                }
                if (status) await status.delete().catch(() => {});
                await channel.send({ embeds: [embed], files });
                return true;
        }

        // Video
        const videoUrl = data.hdplay || data.play || data.wmplay;
        if (!videoUrl) {
                if (status) await status.edit("❌ Không tìm thấy video TikTok.");
                return false;
        }
        try {
                const buf = await downloadBuffer(videoUrl, 90000);
                if (buf.length <= MAX_DISCORD) {
                        if (status) await status.delete().catch(() => {});
                        await channel.send({
                                embeds: [embed],
                                files: [new AttachmentBuilder(buf, { name: `tiktok_${data.id}.mp4` })],
                        });
                        return true;
                }
                // Quá lớn → gửi link
                if (status) await status.edit({ content: `🔗 Video > 24MB, link: ${videoUrl}`, embeds: [embed] });
                return true;
        } catch (e) {
                console.error("[TikTok] download video:", e.message);
                if (status) await status.edit({ content: `🔗 ${videoUrl}`, embeds: [embed] });
                return true;
        }
}

// Lệnh !random — tự random 1 trong 3 loại: gái xinh / trai 6 múi / cosplay
async function sendRandomTikTok(message) {
        const allCats = ["gai", "trai", "cosplay"];
        const cat = allCats[Math.floor(Math.random() * allCats.length)];
        const labels = { gai: "gái xinh", trai: "trai 6 múi", cosplay: "cosplay" };
        const status = await message.channel.send(`⏳ Đang tìm video TikTok **${labels[cat]}** ngẫu nhiên...`);
        try {
                const keywords = CATEGORIES[cat];
                const keyword = keywords[Math.floor(Math.random() * keywords.length)];
                const list = await searchTikTok(keyword, 30);
                if (!list.length) { await status.edit(`❌ Không tìm thấy video ${labels[cat]} lúc này. Thử lại sau nhé!`); return; }
                // Fetch full detail (album/video) qua URL chuẩn để có đủ field
                let data = null;
                const tried = new Set();
                for (let i = 0; i < 4 && !data; i++) {
                        const pick = list[Math.floor(Math.random() * list.length)];
                        const vid = pick.video_id || pick.id || pick.aweme_id;
                        if (!vid || tried.has(vid)) continue;
                        tried.add(vid);
                        const uname = pick.author?.unique_id || pick.author?.uniqueId || "tiktok";
                        const url = `https://www.tiktok.com/@${uname}/video/${vid}`;
                        data = await fetchTikTokByUrl(url);
                }
                if (!data) { await status.edit("❌ Không lấy được chi tiết video TikTok."); return; }
                await sendTikTokData(message.channel, data, status);
        } catch (e) {
                console.error("[TikTok] random:", e.message);
                await status.edit(`❌ Lỗi: ${e.message}`);
        }
}

// Dùng cho !tai <url tiktok>
async function downloadTikTokUrl(message, url) {
        const status = await message.channel.send(`⏳ Đang tải TikTok...`);
        try {
                const data = await fetchTikTokByUrl(url);
                if (!data) { await status.edit("❌ Không tải được video/ảnh TikTok này."); return; }
                await sendTikTokData(message.channel, data, status);
        } catch (e) {
                console.error("[TikTok] url:", e.message);
                await status.edit(`❌ Lỗi: ${e.message}`);
        }
}

module.exports = { sendRandomTikTok, downloadTikTokUrl, fetchTikTokByUrl };
