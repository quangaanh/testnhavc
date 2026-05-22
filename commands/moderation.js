const { PermissionFlagsBits, EmbedBuilder } = require("discord.js");

function parseUserId(arg) {
        if (!arg) return null;
        const m = arg.match(/^<@!?(\d+)>$/) || arg.match(/^(\d{17,20})$/);
        return m ? m[1] : null;
}

async function resolveTargetId(message, args) {
        const mUser = message.mentions.users.first();
        if (mUser) return mUser.id;
        return parseUserId(args[0]);
}

async function fetchMember(guild, id) {
        if (!id) return null;
        return await guild.members.fetch(id).catch(() => null);
}

async function fetchUser(client, id) {
        if (!id) return null;
        return await client.users.fetch(id).catch(() => null);
}

function getReason(args) {
        const rest = args.slice(1).join(" ").trim();
        return rest || "Không có lý do";
}

async function checkPerms(message, perm, permName) {
        if (message.author.id !== message.guild.ownerId) {
                await message.reply("❌ Chỉ **chủ server** mới được dùng lệnh này.");
                return false;
        }
        const me = message.guild.members.me;
        if (!me.permissions.has(perm)) {
                await message.reply(`❌ Bot không có quyền **${permName}**. Vui lòng cấp quyền cho bot.`);
                return false;
        }
        return true;
}

function validateMember(message, target, action) {
        if (target.id === message.author.id) return `❌ Bạn không thể tự ${action} chính mình.`;
        if (target.id === message.client.user.id) return `❌ Bot không thể tự ${action} chính mình.`;
        if (target.id === message.guild.ownerId) return `❌ Không thể ${action} chủ server.`;
        const me = message.guild.members.me;
        if (target.roles.highest.position >= me.roles.highest.position) {
                return `❌ Bot không thể ${action} người này (vai trò của họ cao hơn hoặc bằng bot).`;
        }
        if (message.author.id !== message.guild.ownerId &&
                target.roles.highest.position >= message.member.roles.highest.position) {
                return `❌ Bạn không thể ${action} người có vai trò cao hơn hoặc bằng bạn.`;
        }
        return null;
}

async function handleKick(message, args) {
        if (!await checkPerms(message, PermissionFlagsBits.KickMembers, "Kick Members")) return;
        const id = await resolveTargetId(message, args);
        if (!id) return message.reply("❌ Dùng: `!kick @user [lý do]` hoặc `!kick <userId> [lý do]`");
        const target = await fetchMember(message.guild, id);
        if (!target) return message.reply("❌ Người này không có trong server (không thể kick).");
        const err = validateMember(message, target, "kick");
        if (err) return message.reply(err);
        if (!target.kickable) return message.reply("❌ Bot không thể kick người này.");
        const reason = getReason(args);
        try {
                await target.send(`👋 Bạn đã bị **kick** khỏi server **${message.guild.name}**.\nLý do: ${reason}`).catch(() => {});
                await target.kick(`[${message.author.tag}] ${reason}`);
                const embed = new EmbedBuilder()
                        .setColor(0xf59e0b)
                        .setTitle("👢 Đã kick thành viên")
                        .setDescription(`**Người bị kick:** ${target.user.tag} (\`${target.id}\`)\n**Người thực hiện:** ${message.author.tag}\n**Lý do:** ${reason}`)
                        .setThumbnail(target.user.displayAvatarURL())
                        .setTimestamp();
                return message.channel.send({ embeds: [embed] });
        } catch (e) {
                console.error("[kick]", e);
                return message.reply("❌ Lỗi khi kick: " + e.message);
        }
}

async function handleBan(message, args) {
        if (!await checkPerms(message, PermissionFlagsBits.BanMembers, "Ban Members")) return;
        const id = await resolveTargetId(message, args);
        if (!id) return message.reply("❌ Dùng: `!ban @user [lý do]` hoặc `!ban <userId> [lý do]`");
        const reason = getReason(args);
        const member = await fetchMember(message.guild, id);

        if (member) {
                const err = validateMember(message, member, "ban");
                if (err) return message.reply(err);
                if (!member.bannable) return message.reply("❌ Bot không thể ban người này.");
                try {
                        await member.send(`🔨 Bạn đã bị **ban** khỏi server **${message.guild.name}**.\nLý do: ${reason}`).catch(() => {});
                        await member.ban({ reason: `[${message.author.tag}] ${reason}`, deleteMessageSeconds: 0 });
                        return sendBanEmbed(message, member.user, reason);
                } catch (e) {
                        console.error("[ban member]", e);
                        return message.reply("❌ Lỗi khi ban: " + e.message);
                }
        }

        // Ban-by-ID for user not in server (hackban)
        if (id === message.author.id) return message.reply("❌ Bạn không thể tự ban chính mình.");
        if (id === message.client.user.id) return message.reply("❌ Bot không thể tự ban chính mình.");
        if (id === message.guild.ownerId) return message.reply("❌ Không thể ban chủ server.");
        try {
                await message.guild.bans.create(id, { reason: `[${message.author.tag}] ${reason}`, deleteMessageSeconds: 0 });
                const user = await fetchUser(message.client, id);
                return sendBanEmbed(message, user || { tag: `Unknown#0000`, id, displayAvatarURL: () => null }, reason, true);
        } catch (e) {
                console.error("[ban by id]", e);
                if (e.code === 10013) return message.reply("❌ Không tìm thấy user với ID này.");
                return message.reply("❌ Lỗi khi ban: " + e.message);
        }
}

function sendBanEmbed(message, user, reason, hack = false) {
        const embed = new EmbedBuilder()
                .setColor(0xdc2626)
                .setTitle(hack ? "🔨 Đã ban (qua ID)" : "🔨 Đã ban thành viên")
                .setDescription(`**Người bị ban:** ${user.tag} (\`${user.id}\`)\n**Người thực hiện:** ${message.author.tag}\n**Lý do:** ${reason}`)
                .setTimestamp();
        const av = user.displayAvatarURL && user.displayAvatarURL();
        if (av) embed.setThumbnail(av);
        return message.channel.send({ embeds: [embed] });
}

async function handleUnban(message, args) {
        if (!await checkPerms(message, PermissionFlagsBits.BanMembers, "Ban Members")) return;
        const id = parseUserId(args[0]);
        if (!id) return message.reply("❌ Dùng: `!unban <userId> [lý do]`");
        const reason = getReason(args);
        try {
                await message.guild.bans.remove(id, `[${message.author.tag}] ${reason}`);
                return message.channel.send(`✅ Đã unban \`${id}\`. Lý do: ${reason}`);
        } catch (e) {
                if (e.code === 10026) return message.reply("❌ Người này không nằm trong danh sách ban.");
                return message.reply("❌ Lỗi khi unban: " + e.message);
        }
}

module.exports = { handleKick, handleBan, handleUnban };
