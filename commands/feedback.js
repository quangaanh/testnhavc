const { EmbedBuilder } = require("discord.js");

const ADMIN_ID = "1135755772127629545";

async function handleFeedback(message, args) {
        const content = args.join(" ").trim();
        if (!content && message.attachments.size === 0) {
                return message.reply(
                        "❌ Cách dùng: `!feedback <nội dung góp ý>`\n" +
                        "Ví dụ: `!feedback bot phát nhạc bị giật, mong khắc phục`\n" +
                        "💡 Có thể đính kèm ảnh để minh hoạ."
                );
        }

        let admin;
        try { admin = await message.client.users.fetch(ADMIN_ID); }
        catch { return message.reply("❌ Không tìm thấy admin bot để gửi feedback."); }

        const embed = new EmbedBuilder()
                .setColor(0x22d3ee)
                .setTitle("💌 Feedback mới")
                .setDescription(content ? content.slice(0, 4000) : "*(không có nội dung text)*")
                .addFields(
                        { name: "👤 Người gửi", value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
                        { name: "🏠 Server", value: message.guild ? `${message.guild.name} (\`${message.guild.id}\`)` : "DM riêng", inline: true },
                )
                .setThumbnail(message.author.displayAvatarURL({ size: 256 }))
                .setTimestamp();

        if (message.channel && message.guild) {
                embed.addFields({ name: "📍 Kênh", value: `<#${message.channel.id}> (\`#${message.channel.name}\`)`, inline: true });
        }

        const files = [];
        if (message.attachments.size > 0) {
                const list = message.attachments.map(a => a.url).join("\n");
                embed.addFields({ name: "📎 Đính kèm", value: list.slice(0, 1024) });
                const firstImg = message.attachments.find(a => a.contentType?.startsWith("image/"));
                if (firstImg) embed.setImage(firstImg.url);
                for (const a of message.attachments.values()) files.push(a.url);
        }

        try {
                await admin.send({ embeds: [embed], files });
                return message.reply("✅ Đã gửi feedback của bạn đến admin bot. Cảm ơn bạn đã đóng góp!");
        } catch (e) {
                console.error("[feedback]", e);
                return message.reply("❌ Không thể gửi DM cho admin bot. Vui lòng thử lại sau.");
        }
}

module.exports = { handleFeedback };
