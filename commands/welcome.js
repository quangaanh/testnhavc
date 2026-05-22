const { AttachmentBuilder, EmbedBuilder } = require("discord.js");
const path = require("path");

async function sendWelcome(member, channel) {
        const attachment = new AttachmentBuilder(path.join(__dirname, "../data/welcome.gif"), { name: "welcome.gif" });

        const embed = new EmbedBuilder()
                .setColor(0xff69b4)
                .setTitle("💕 WELCOME NEW MEMBERS 💕")
                .setDescription(
                        `Chúc Mừng ${member} Đến với **Private**!\n` +
                        `chúc bạn có thời gian vui vẻ tại server của **${member.guild.name}**\n\n` +
                        `✨ Nói chuyện với mọi người nhé!\n` +
                        `✨ Đọc luật trước khi chat nhé!`
                )
                .setImage("attachment://welcome.gif")
                .setFooter({ text: `Thành viên thứ ${member.guild.memberCount}` });

        await channel.send({ embeds: [embed], files: [attachment] });
}

module.exports = { sendWelcome };
