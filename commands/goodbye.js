const { AttachmentBuilder, EmbedBuilder } = require("discord.js");
const path = require("path");

async function sendGoodbye(member, channel) {
        const attachment = new AttachmentBuilder(path.join(__dirname, "../data/goodbye.gif"), { name: "goodbye.gif" });

        const name = member.user?.tag || member.displayName || "Một thành viên";

        const embed = new EmbedBuilder()
                .setColor(0x8b0000)
                .setTitle("👋 GOODBYE 👋")
                .setDescription(
                        `**${name}** đã rời khỏi **${member.guild.name}**.\n` +
                        `Hẹn gặp lại bạn một ngày không xa... 💔`
                )
                .setImage("attachment://goodbye.gif")
                .setFooter({ text: `Server còn ${member.guild.memberCount} thành viên` });

        await channel.send({ embeds: [embed], files: [attachment] });
}

module.exports = { sendGoodbye };
