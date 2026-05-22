// Multi-platform downloader — port từ Python autodown
// TikTok: tikwm.com (dùng module commands/tiktok.js)
// FB/IG/Twitter/Threads/CapCut/Douyin/Pinterest/Imgur/ZingMP3/NhacCuaTui: satoru API
// Mediafire: HTML scrape
const axios = require("axios");
const { EmbedBuilder, AttachmentBuilder } = require("discord.js");
const { downloadTikTokUrl } = require("./tiktok");

const MAX_DISCORD = 24 * 1024 * 1024; // ~24MB

const PATTERNS = {
        tiktok:      /https?:\/\/(?:(?:www|vm|vt|m)\.)?tiktok\.com\/\S+/i,
        youtube:     /https?:\/\/(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be)\/\S+/i,
        facebook:    /https?:\/\/(?:(?:www|m|web|fb|mbasic)\.)?(?:facebook|fb)\.(?:com|watch|me)\/\S*/i,
        instagram:   /https?:\/\/(?:www\.)?instagram\.com\/(?:reel|p|stories|tv)\/\S+/i,
        twitter:     /https?:\/\/(?:(?:www|mobile|web)\.)?(?:twitter|x)\.com\/\S+/i,
        threads:     /https?:\/\/(?:www\.)?threads\.(?:net|com)\/\S+/i,
        pinterest:   /https?:\/\/(?:(?:www|in)\.)?pinterest\.[\w.]+\/pin\/\S+|https?:\/\/pin\.it\/\S+/i,
        capcut:      /https?:\/\/(?:www\.)?capcut\.com\/\S+/i,
        douyin:      /https?:\/\/(?:[\w-]+\.)*(?:douyin|iesdouyin)\.com\/\S*/i,
        imgur:       /https?:\/\/(?:(?:www|i)\.)?imgur\.com\/\S+/i,
        zingmp3:     /https?:\/\/(?:(?:www|mp3)\.)?zing(?:mp3)?\.vn\/\S+/i,
        nhaccuatui:  /https?:\/\/(?:www\.)?nhaccuatui\.com\/\S+/i,
        mediafire:   /https?:\/\/(?:(?:www|download)\.)?mediafire\.com\/\S+/i,
};

const NAMES = {
        tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", instagram: "Instagram",
        twitter: "Twitter/X", threads: "Threads", pinterest: "Pinterest", capcut: "CapCut",
        douyin: "Douyin", imgur: "Imgur", zingmp3: "Zing MP3", nhaccuatui: "NhacCuaTui",
        mediafire: "Mediafire", youtube_unsupported: "YouTube",
};

// Platforms hỗ trợ qua Satoru API
const SATORU_PLATFORMS = new Set([
        "facebook", "instagram", "threads", "capcut", "douyin", "pinterest", "imgur", "zingmp3", "nhaccuatui", "twitter",
]);
const SATORU_API = "https://api.satoru.click/api/downall";

function detectPlatform(text) {
        for (const [name, re] of Object.entries(PATTERNS)) {
                const m = text.match(re);
                if (m) return { platform: name, url: m[0] };
        }
        return null;
}

async function downloadBuffer(url, timeout = 90000) {
        const r = await axios.get(url, {
                responseType: "arraybuffer",
                timeout,
                maxContentLength: 60 * 1024 * 1024,
                headers: { "User-Agent": "Mozilla/5.0" },
        });
        return Buffer.from(r.data);
}

// ---- Satoru ----
async function downloadViaSatoru(message, url, platform) {
        const display = NAMES[platform];
        const status = await message.channel.send(`⏳ Đang tải từ ${display}...`);
        try {
                const r = await axios.get(SATORU_API, {
                        params: { url },
                        timeout: 60000,
                        headers: { "User-Agent": "Mozilla/5.0" },
                });
                if (!r.data?.success) {
                        await status.edit(`❌ Lỗi API ${display}: ${r.data?.error || "không rõ"}`);
                        return;
                }
                const data = r.data.data || {};
                const attachments = data.attachment || [];
                if (!attachments.length) { await status.edit(`❌ Không tìm thấy media từ ${display}.`); return; }

                const embed = new EmbedBuilder()
                        .setColor(0x5865f2)
                        .setTitle(`📥 ${display}`)
                        .setURL(url);
                if (data.title && data.title !== "Unknown") embed.setDescription(data.title.slice(0, 500));
                if (data.author && data.author !== "Unknown") embed.addFields({ name: "👤 Author", value: String(data.author).slice(0, 100), inline: true });
                if (data.thumbnail) embed.setThumbnail(data.thumbnail);

                // Gửi từng file ngay khi tải xong để tránh giữ nhiều buffer lớn trong RAM
                const limit = attachments.slice(0, 10);
                const links = [];
                let sentCount = 0;
                let embedSent = false;
                for (let i = 0; i < limit.length; i++) {
                        const a = limit[i];
                        if (!a.url) continue;
                        const type = (a.type || "").toLowerCase();
                        const isVideo = type.includes("video");
                        const isPhoto = type.includes("photo") || type.includes("image");
                        const ext = isVideo ? "mp4" : (isPhoto ? "jpg" : "bin");
                        let buf = null;
                        try {
                                buf = await downloadBuffer(a.url, isVideo ? 120000 : 30000);
                        } catch (_) {
                                links.push(a.url);
                                continue;
                        }
                        if (buf.length > MAX_DISCORD) {
                                links.push(a.url);
                                buf = null;
                                continue;
                        }
                        const payload = {
                                files: [new AttachmentBuilder(buf, { name: `${platform}_${i + 1}.${ext}` })],
                        };
                        if (!embedSent) { payload.embeds = [embed]; embedSent = true; }
                        try { await message.channel.send(payload); sentCount++; } catch (e) { console.error("[Downloader] send:", e.message); }
                        buf = null; // release ngay
                }

                if (sentCount === 0 && links.length === 0) {
                        await status.edit(`❌ Không tải được file từ ${display}.`);
                        return;
                }
                if (links.length > 0) {
                        await status.edit({ content: "📎 File lớn (>24MB), link trực tiếp:\n" + links.map(l => `<${l}>`).join("\n") });
                } else {
                        await status.delete().catch(() => {});
                }
        } catch (e) {
                console.error("[Downloader] satoru:", e.message);
                try { await status.edit(`❌ Lỗi khi tải ${display}: ${e.message}`); } catch (_) {}
        }
}

// ---- Mediafire ----
async function downloadMediafire(message, url) {
        const status = await message.channel.send("⏳ Đang tải từ Mediafire...");
        try {
                const page = await axios.get(url, { timeout: 30000, headers: { "User-Agent": "Mozilla/5.0" } });
                const m = page.data.match(/href="(https?:\/\/download\d*\.mediafire\.com\/[^"]+)"/);
                if (!m) { await status.edit("❌ Không tìm thấy link tải trực tiếp Mediafire."); return; }
                const directUrl = m[1];
                const filename = decodeURIComponent(directUrl.split("?")[0].split("/").pop() || "mediafire_file");
                const buf = await downloadBuffer(directUrl, 180000);
                if (buf.length > MAX_DISCORD) {
                        await status.edit(`📎 File quá lớn (>24MB), link: <${directUrl}>`);
                        return;
                }
                await status.delete().catch(() => {});
                await message.channel.send({
                        content: `📥 **${filename}** (${(buf.length / 1024 / 1024).toFixed(2)} MB)`,
                        files: [new AttachmentBuilder(buf, { name: filename })],
                });
        } catch (e) {
                console.error("[Downloader] mediafire:", e.message);
                try { await status.edit(`❌ Lỗi Mediafire: ${e.message}`); } catch (_) {}
        }
}

// ---- Dispatcher ----
async function handleDownload(message, rawArg) {
        const text = (rawArg || message.content).trim();
        const detected = detectPlatform(text);
        if (!detected) {
                await message.reply("❌ Không nhận diện được link. Hỗ trợ: TikTok, Facebook, Instagram, Twitter/X, Threads, Pinterest, CapCut, Douyin, Imgur, Zing MP3, NhacCuaTui, Mediafire.");
                return;
        }
        const { platform, url } = detected;

        if (platform === "tiktok") return await downloadTikTokUrl(message, url);
        if (platform === "mediafire") return await downloadMediafire(message, url);
        if (platform === "youtube") {
                await message.reply("⚠️ Tạm thời chưa hỗ trợ YouTube (cần cài thêm yt-dlp). Đã có: TikTok, FB, IG, Twitter, Threads, Pinterest, Douyin, CapCut, Imgur, ZingMP3, NhacCuaTui, Mediafire.");
                return;
        }
        if (SATORU_PLATFORMS.has(platform)) return await downloadViaSatoru(message, url, platform);

        await message.reply(`⚠️ Nền tảng ${NAMES[platform] || platform} chưa được hỗ trợ.`);
}

module.exports = { handleDownload, detectPlatform, PATTERNS, NAMES };
