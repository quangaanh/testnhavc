// !help — hướng dẫn sử dụng bot
const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");

const CATEGORIES = {
        overview: {
                label: "📖 Tổng quan",
                color: 0x5865f2,
                title: "📖 Hướng dẫn sử dụng bot",
                desc:
                        "Chào mừng đến với bot! Chọn 1 mục bên dưới để xem chi tiết.\n\n" +
                        "**Mục lục:**\n" +
                        "📌 Kênh chuyên dụng — **đọc trước!** quy định 1 lệnh = 1 kênh\n" +
                        "🎵 Nhạc — phát nhạc YouTube/SoundCloud/Spotify\n" +
                        "🎮 Mini-game — Nối từ, Bầu Cua, Tài Xỉu, Ma Sói, 3 Cây\n" +
                        "🪙 Xu & thống kê — kiếm xu, xem hồ sơ, gifcode\n" +
                        "📥 Tải video — auto-download link 12 nền tảng + TikTok random\n" +
                        "⚙️ Cài đặt — gán kênh chuyên dụng (admin)\n\n" +
                        "➕ `!invite` — mời bot vào server của bạn\n" +
                        "Tiền tố lệnh: `!`",
        },
        channels: {
                label: "📌 Kênh chuyên dụng",
                color: 0xf97316,
                title: "📌 Quy định kênh chuyên dụng",
                desc:
                        "Bot hoạt động theo nguyên tắc **1 lệnh chỉ chạy trong 1 kênh được gán sẵn**. " +
                        "Mục đích: tránh spam, mỗi tính năng có khu vực riêng để dễ theo dõi.\n\n" +
                        "**Cách thức:**\n" +
                        "• Admin server gõ `!kênh <tên>` ngay tại kênh muốn gán → kênh đó trở thành nơi duy nhất chạy được lệnh tương ứng.\n" +
                        "• Người dùng gõ lệnh ở **kênh khác** sẽ bị bot từ chối và tự xoá sau 5 giây.\n" +
                        "• Admin gõ `!bỏ kênh <tên>` để huỷ ràng buộc.\n\n" +
                        "**Bảng ánh xạ lệnh ↔ kênh:**\n" +
                        "🎵 `!play` `!add` `!skip` ... → **kênh nhạc** (`!kênh nhạc`)\n" +
                        "🔤 chơi nối từ (gõ từ không cần `!`) → **kênh nối từ** (`!kênh nối từ`)\n" +
                        "🎲 `!baucua` → **kênh bầu cua** (`!kênh bầu cua`)\n" +
                        "🎰 `!taixiu` → **kênh tài xỉu** (`!kênh tài xỉu`)\n" +
                        "🐺 `!masoi` → **kênh ma sói** (`!kênh ma sói`)\n" +
                        "🃏 `!3cay` → **kênh 3 cây** (`!kênh 3cay`)\n" +
                        "📱 `!random` (TikTok ngẫu nhiên) → **kênh TikTok** (`!kênh tiktok`)\n" +
                        "📊 `!me` (thẻ thống kê PNG) → **kênh check** (`!kênh check`)\n" +
                        "👋 chào thành viên mới (GIF) → **kênh welcome** (`!kênh welcome`)\n" +
                        "👋 tiễn người rời → **kênh bye** (`!kênh bye`)\n\n" +
                        "**Lệnh không bị ràng buộc kênh (chạy ở đâu cũng được):**\n" +
                        "`!help` · `!invite` · `!xu` · `!daily` · `!gifcode` · `!report` · `!feedback` · auto-download (dán link)",
        },
        music: {
                label: "🎵 Nhạc",
                color: 0xff5500,
                title: "🎵 Lệnh nhạc",
                desc:
                        "⚠️ **Chỉ chạy trong kênh nhạc** (admin gán bằng `!kênh nhạc`).\n\n" +
                        "`!play <tên hoặc link>` — phát nhạc (YouTube / SoundCloud / Spotify)\n" +
                        "`!add <link>` — thêm vào hàng đợi\n" +
                        "`!skip` — qua bài kế\n" +
                        "`!pause` / `!resume` — tạm dừng / chạy tiếp\n" +
                        "`!stop` — dừng và xoá hàng đợi\n" +
                        "`!leave` / `!out` — bot tắt nhạc và rời voice\n" +
                        "`!list` — xem hàng đợi\n" +
                        "`!np` — bài đang phát\n" +
                        "`!volume <0-100>` — chỉnh âm lượng\n" +
                        "`!autoplay` — tự phát bài liên quan",
        },
        games: {
                label: "🎮 Mini-game",
                color: 0xa855f7,
                title: "🎮 Mini-game",
                desc:
                        "⚠️ **Mỗi game chỉ chạy trong kênh được gán riêng** — admin gán bằng `!kênh <tên>` (xem mục 📌 Kênh chuyên dụng).\n\n" +
                        "**Nối từ** — kênh nối từ\n" +
                        "`!start` bắt đầu · `!stop` kết thúc · `!rank` xếp hạng\n" +
                        "Chơi: gõ từ ghép theo chữ cuối (không cần `!`)\n\n" +
                        "**Bầu Cua** — kênh bầu cua\n" +
                        "`!baucua` — mở phòng, chọn con và đặt xu\n\n" +
                        "**Tài Xỉu** — kênh tài xỉu\n" +
                        "`!taixiu` — đặt Tài/Xỉu, xem 3 xúc xắc\n\n" +
                        "**Ma Sói** (17 vai) — kênh ma sói\n" +
                        "`!masoi` — mở lobby, vai trò gửi DM riêng\n\n" +
                        "**3 Cây** (poker 3 lá VN) — kênh 3 cây\n" +
                        "`!3cay [tiền]` — tạo phòng (3-6 người, mặc định 1.000 xu)\n" +
                        "`!3cay huỷ` — chủ phòng huỷ, hoàn tiền\n" +
                        "Bài gửi DM riêng — Sáp > Liêng > Điểm",
        },
        coins: {
                label: "🪙 Xu & Hồ sơ",
                color: 0xeab308,
                title: "🪙 Xu, hồ sơ & gifcode",
                desc:
                        "**Chạy ở bất kỳ kênh nào:**\n" +
                        "`!xu` — xem số xu của bạn\n" +
                        "`!xu @user` — xem xu của người khác\n" +
                        "`!daily` — nhận xu hàng ngày\n" +
                        "`!kiemtien` — đi làm kiếm 1.000-10.000 xu (cooldown 6 giờ)\n" +
                        "`!gifcode` — hiện nút nhập mã để nhận xu\n" +
                        "`!report [lý do]` — báo cáo (reply tin nhắn để báo cáo tin nhắn đó)\n" +
                        "`!feedback <nội dung>` — gửi góp ý đến admin bot\n\n" +
                        "**Chỉ chạy trong kênh check** (admin gán `!kênh check`):\n" +
                        "`!me` — xem thẻ thống kê cá nhân (ảnh PNG)\n\n" +
                        "💡 Xu được tính riêng cho từng server.",
        },
        download: {
                label: "📥 Tải video",
                color: 0xff0050,
                title: "📥 Tải video & TikTok",
                desc:
                        "**Auto-download (không bị ràng buộc kênh):**\n" +
                        "Chỉ cần dán link là bot tự tải, không cần gõ lệnh. Hỗ trợ 12 nền tảng:\n" +
                        "TikTok, Facebook, Instagram, Twitter/X, Threads, Pinterest, " +
                        "Douyin, CapCut, Imgur, ZingMP3, NhacCuaTui, Mediafire\n\n" +
                        "**TikTok random:**\n" +
                        "⚠️ **Chỉ chạy trong kênh TikTok** (admin gán `!kênh tiktok`)\n" +
                        "`!random` — lấy 1 video TikTok ngẫu nhiên (gái/trai/cosplay)",
        },
        admin: {
                label: "⚙️ Cài đặt (Admin)",
                color: 0x57f287,
                title: "⚙️ Cài đặt kênh chuyên dụng",
                desc:
                        "Chỉ admin server dùng được. Gõ trong kênh muốn gán:\n\n" +
                        "`!kênh nhạc` / `!bỏ kênh nhạc`\n" +
                        "`!kênh nối từ` / `!bỏ kênh nối từ`\n" +
                        "`!kênh welcome` / `!bỏ kênh welcome` — chào thành viên mới (GIF)\n" +
                        "`!kênh bye` / `!bỏ kênh bye` — tiễn người rời\n" +
                        "`!kênh check` / `!bỏ kênh check` — kênh dùng `!me`\n" +
                        "`!kênh bầu cua` / `!bỏ kênh bầu cua`\n" +
                        "`!kênh tài xỉu` / `!bỏ kênh tài xỉu`\n" +
                        "`!kênh ma sói` / `!bỏ kênh ma sói`\n" +
                        "`!kênh tiktok` / `!bỏ kênh tiktok`\n" +
                        "`!kênh 3cay` / `!bỏ kênh 3cay`\n\n" +
                        "**Quản lý thành viên (chỉ chủ server):**\n" +
                        "`!kick @user [lý do]` — đuổi thành viên\n" +
                        "`!ban @user [lý do]` — cấm thành viên (cũng dùng được với ID người đã rời)\n" +
                        "`!unban <userId> [lý do]` — gỡ ban\n" +
                        "💡 Có thể dùng ID thay cho @mention. Bot phải có vai trò cao hơn người bị xử lý.",
        },
};

function buildEmbed(key) {
        const c = CATEGORIES[key] || CATEGORIES.overview;
        return new EmbedBuilder()
                .setColor(c.color)
                .setTitle(c.title)
                .setDescription(c.desc)
                .setFooter({ text: "Chọn mục khác trong menu bên dưới" });
}

function buildMenu(current = "overview") {
        const select = new StringSelectMenuBuilder()
                .setCustomId("help_select")
                .setPlaceholder("Chọn mục để xem...")
                .addOptions(Object.entries(CATEGORIES).map(([k, v]) => ({
                        label: v.label, value: k, default: k === current,
                })));
        return [new ActionRowBuilder().addComponents(select)];
}

async function sendHelp(message) {
        await message.reply({ embeds: [buildEmbed("overview")], components: buildMenu("overview") });
}

async function handleInteraction(interaction) {
        if (!interaction.isStringSelectMenu() || interaction.customId !== "help_select") return;
        const key = interaction.values[0];
        await interaction.update({ embeds: [buildEmbed(key)], components: buildMenu(key) });
}

module.exports = { sendHelp, handleInteraction };
