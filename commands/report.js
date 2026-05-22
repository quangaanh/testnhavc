const { EmbedBuilder } = require("discord.js");

async function handleReport(message, args) {
        if (!message.guild) return;
        const reason = args.join(" ").trim();
        const ref = message.reference;
        let reported = null;
        if (ref && ref.messageId) {
                reported = await message.channel.messages.fetch(ref.messageId).catch(() => null);
        }
        if (!reported && !reason) {
                return message.reply(
                        "❌ Cách dùng:\n" +
                        "• **Reply** vào tin nhắn cần báo cáo rồi gõ `!report [lý do]`\n" +
                        "• Hoặc gõ `!report <nội dung báo cáo>` để báo cáo chung"
                );
        }

        const owner = await message.guild.fetchOwner().catch(() => null);
        if (!owner) return message.reply("❌ Không tìm thấy chủ server để gửi báo cáo.");

        const embed = new EmbedBuilder()
                .setColor(0xef4444)
                .setTitle("🚨 Báo cáo mới")
                .setDescription(
                        `**Server:** ${message.guild.name}\n` +
                        `**Kênh:** <#${message.channel.id}> (\`#${message.channel.name}\`)\n` +
                        `**Người báo cáo:** ${message.author.tag} (\`${message.author.id}\`)`
                )
                .setTimestamp();

        if (reason) embed.addFields({ name: "📝 Lý do", value: reason.slice(0, 1024) });

        if (reported) {
                const content = reported.content || "*(không có nội dung text)*";
                embed.addFields(
                        { name: "👤 Người bị báo cáo", value: `${reported.author.tag} (\`${reported.author.id}\`)` },
                        { name: "💬 Nội dung tin nhắn", value: content.slice(0, 1024) },
                        { name: "🔗 Link tin nhắn", value: `[Nhấn để xem](${reported.url})` }
                );
                if (reported.attachments.size > 0) {
                        embed.addFields({
                                name: "📎 Đính kèm",
                                value: reported.attachments.map(a => a.url).join("\n").slice(0, 1024),
                        });
                        const firstImg = reported.attachments.find(a => a.contentType?.startsWith("image/"));
                        if (firstImg) embed.setImage(firstImg.url);
                }
        }

        try {
                await owner.send({ embeds: [embed] });
                const ok = await message.reply("✅ Đã gửi báo cáo đến chủ server. Cảm ơn bạn!");
                setTimeout(() => { ok.delete().catch(() => {}); message.delete().catch(() => {}); }, 8000);
        } catch (e) {
                console.error("[report]", e);
                return message.reply("❌ Không thể gửi DM cho chủ server (có thể họ đã tắt DM).");
        }
}

module.exports = { handleReport };
