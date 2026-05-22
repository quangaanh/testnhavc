// baucua_command.js - Command handler for Bầu Cua game
const fs = require('fs');

const DATA_FILE = 'data.json';

// Load data
let data = {};
if (fs.existsSync(DATA_FILE)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
} else {
    data = { users: {} };
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

const animals = ['Bầu', 'Cua', 'Tôm', 'Cá', 'Gà', 'Nai'];
const animalEmojis = {
    'Bầu': '🍉',
    'Cua': '🦀',
    'Tôm': '🦐',
    'Cá': '🐟',
    'Gà': '🐔',
    'Nai': '🦌',
};

module.exports = {
    name: 'baucua',
    description: 'Chơi game Bầu Cua Tôm Cá',
    options: [
        {
            name: 'con',
            description: 'Con vật để cược (bầu, cua, tôm, cá, gà, nai)',
            type: 3, // String
            required: true,
        },
        {
            name: 'tien',
            description: 'Số tiền cược',
            type: 4, // Integer
            required: true,
        }
    ],
    async execute(interaction) {
        const userId = interaction.user.id;
        if (!data.users[userId]) {
            data.users[userId] = { balance: 1000, history: [] };
            saveData();
        }

        const betAnimalInput = interaction.options.getString('con').toLowerCase();
        let betAnimal = betAnimalInput.charAt(0).toUpperCase() + betAnimalInput.slice(1);
        
        // Map common inputs to standard names
        const animalMap = {
            'bầu': 'Bầu', 'gourd': 'Bầu',
            'cua': 'Cua', 'crab': 'Cua',
            'tôm': 'Tôm', 'shrimp': 'Tôm', 'tom': 'Tôm',
            'cá': 'Cá', 'fish': 'Cá',
            'gà': 'Gà', 'chicken': 'Gà', 'ga': 'Gà',
            'nai': 'Nai', 'deer': 'Nai'
        };
        betAnimal = animalMap[betAnimalInput] || betAnimal;

        if (!animals.includes(betAnimal)) {
            return interaction.reply({ content: "❌ Con vật không hợp lệ. Chọn: Bầu, Cua, Tôm, Cá, Gà, Nai", ephemeral: true });
        }

        const betAmount = interaction.options.getInteger('tien');
        if (betAmount <= 0) {
            return interaction.reply({ content: "❌ Số tiền cược phải lớn hơn 0.", ephemeral: true });
        }

        if (betAmount > data.users[userId].balance) {
            return interaction.reply({ content: "❌ Bạn không đủ tiền để cược!", ephemeral: true });
        }

        // Update balance
        data.users[userId].balance -= betAmount;

        // Roll dice
        const dice = [];
        for (let i = 0; i < 3; i++) {
            dice.push(animals[Math.floor(Math.random() * animals.length)]);
        }

        // Count matches
        const matches = dice.filter(d => d === betAnimal).length;
        const winAmount = matches * betAmount;
        data.users[userId].balance += winAmount;

        // Add to history
        data.users[userId].history.push({
            bet: betAmount,
            on: betAnimal,
            result: dice,
            win: winAmount,
            timestamp: new Date().toISOString()
        });

        // Keep only last 10 games per user
        if (data.users[userId].history.length > 10) {
            data.users[userId].history = data.users[userId].history.slice(-10);
        }

        saveData();

        // Create embed
        const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
        const embed = new EmbedBuilder()
            .setColor(matches > 0 ? 0x00FF00 : 0xFF0000)
            .setTitle("🎲 Kết Quả Bầu Cua Tôm Cá")
            .setDescription(`Bạn cược **${betAmount.toLocaleString()}** đồng vào **${betAnimal}** ${animalEmojis[betAnimal]}`)
            .addFields(
                { 
                    name: 'Kết Quả Xúc Xắc', 
                    value: dice.map(d => `${animalEmojis[d]} **${d}**`).join(' | '), 
                    inline: true 
                },
                { 
                    name: 'Thắng/Thua', 
                    value: matches > 0 ? `🎉 Thắng **${winAmount.toLocaleString()}** đồng! (xuất hiện ${matches} lần)` : '😢 Thua cược!', 
                    inline: true 
                },
                { 
                    name: 'Số Dư Hiện Tại', 
                    value: `**${data.users[userId].balance.toLocaleString()}** đồng`, 
                    inline: false 
                }
            )
            .setFooter({ text: `Ván chơi của ${interaction.user.username}` })
            .setTimestamp();

        // Buttons to play again or view history
        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('baucua_play_again')
                    .setLabel('🎲 Chơi Lại')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('baucua_history')
                    .setLabel('📜 Lịch Sử')
                    .setStyle(ButtonStyle.Secondary)
            );

        await interaction.reply({ embeds: [embed], components: [row] });
    }
};

function saveData() {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Export data access functions if needed
module.exports.getUserBalance = (userId) => {
    if (!data.users[userId]) return 0;
    return data.users[userId].balance;
};

module.exports.getUserHistory = (userId) => {
    if (!data.users[userId]) return [];
    return data.users[userId].history;
};