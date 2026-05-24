const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits } = require('discord.js');
const config = require('./config.json');
const fs = require('fs');

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers]
});

// 데이터베이스 초기화 (상품 및 재고 저장)
let db = { products: {} };
if (fs.existsSync('./products.json')) {
    db = JSON.parse(fs.readFileSync('./products.json'));
}
const saveDB = () => fs.writeFileSync('./products.json', JSON.stringify(db, null, 2));

client.once('ready', () => console.log(`[!] ${client.user.tag} 모든 시스템 가동!`));

// --- [기능 1] 초대링크 감지 및 7일 타임아웃 ---
client.on('messageCreate', async (message) => {
    if (message.content.includes('discord.gg/') && !message.member.permissions.has(PermissionFlagsBits.Administrator)) {
        await message.delete();
        await message.member.timeout(7 * 24 * 60 * 60 * 1000, '초대링크 홍보 금지');
        message.channel.send(`🚨 ${message.author}님, 외부 링크 배포로 인해 **7일간 정지**되었습니다.`);
    }
});

// --- [기능 2] 명령어 및 버튼 처리 ---
client.on('interactionCreate', async (int) => {
    if (int.isChatInputCommand()) {
        const { commandName, options } = int;

        // [상품 추가]
        if (commandName === '상품추가') {
            if (int.user.id !== config.adminId) return int.reply({ content: '❌ 관리자 전용 명령어입니다.', ephemeral: true });
            const name = options.getString('상품명');
            const price = options.getInteger('가격');
            const content = options.getString('내용');
            if (!db.products[name]) db.products[name] = { price, stock: [] };
            db.products[name].stock.push(content);
            saveDB();
            await int.reply({ content: `✅ **${name}** 추가 완료! (재고: ${db.products[name].stock.length}개)`, ephemeral: true });
        }

        // [패널 소환]
        if (commandName === '패널소환') {
            const type = options.getString('타입');
            if (type === 'verify') {
                const embed = new EmbedBuilder().setTitle('🛡️ // 보안 인증').setDescription('인증을 완료하려면 아래 버튼을 클릭하세요.').setColor('#ff2a5f');
                const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('인증 실행').setStyle(ButtonStyle.Link).setURL(config.verifyUrl));
                await int.channel.send({ embeds: [embed], components: [row] });
            } else if (type === 'ticket') {
                const embed = new EmbedBuilder().setTitle('✉️ // 고객 지원').setDescription('1:1 상담이 필요하시면 버튼을 눌러주세요.').setColor('#00f2fe');
                const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('open_ticket').setLabel('문의하기').setStyle(ButtonStyle.Success));
                await int.channel.send({ embeds: [embed], components: [row] });
            } else if (type === 'vending') {
                const embed = new EmbedBuilder().setTitle('🏪 // 무인 자판기').setDescription('현재 판매 중인 상품 목록입니다.').setColor('#7209b7');
                const row = new ActionRowBuilder();
                const items = Object.keys(db.products);
                if (items.length === 0) return int.reply({ content: '등록된 상품이 없습니다.', ephemeral: true });
                items.forEach(name => {
                    embed.addFields({ name: `🎁 ${name}`, value: `가격: ${db.products[name].price}원 | 재고: ${db.products[name].stock.length}개`, inline: true });
                    row.addComponents(new ButtonBuilder().setCustomId(`buy_${name}`).setLabel(`${name} 구매`).setStyle(ButtonStyle.Primary).setDisabled(db.products[name].stock.length === 0));
                });
                await int.channel.send({ embeds: [embed], components: [row] });
            }
            await int.reply({ content: '패널 설치 완료!', ephemeral: true });
        }
    }

    if (int.isButton()) {
        // [티켓 생성]
        if (int.customId === 'open_ticket') {
            const ticket = await int.guild.channels.create({
                name: `티켓-${int.user.username}`,
                type: ChannelType.GuildText,
                permissionOverwrites: [{ id: int.guild.id, deny: [PermissionFlagsBits.ViewChannel] }, { id: int.user.id, allow: [PermissionFlagsBits.ViewChannel] }, { id: config.adminRole, allow: [PermissionFlagsBits.ViewChannel] }]
            });
            const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('close_ticket').setLabel('티켓 닫기').setStyle(ButtonStyle.Danger));
            await ticket.send({ content: `${int.user}님 무엇을 도와드릴까요?`, components: [row] });
            await int.reply({ content: `티켓 생성 완료: ${ticket}`, ephemeral: true });
        }
        if (int.customId === 'close_ticket') await int.channel.delete();

        // [구매 프로세스]
        if (int.customId.startsWith('buy_')) {
            const name = int.customId.split('_')[1];
            const embed = new EmbedBuilder().setTitle('💳 결제 요청').setDescription(`**상품:** ${name}\n**입금액:** ${db.products[name].price}원\n\n계좌: \`${config.bankAccount}\``).setColor('#ffff00');
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('copy_acc').setLabel('계좌복사').setStyle(ButtonStyle.Secondary),
                new ButtonBuilder().setCustomId(`done_${name}`).setLabel('입금완료').setStyle(ButtonStyle.Success)
            );
            await int.reply({ embeds: [embed], components: [row], ephemeral: true });
        }

        if (int.customId === 'copy_acc') await int.reply({ content: `\`${config.bankAccount}\``, ephemeral: true });

        // [입금 확인 요청]
        if (int.customId.startsWith('done_')) {
            const name = int.customId.split('_')[1];
            const adminCh = client.channels.cache.get(config.adminChannelId);
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`approve_${int.user.id}_${name}`).setLabel('승인(DM발송)').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`reject_${int.user.id}`).setLabel('거절').setStyle(ButtonStyle.Danger)
            );
            await adminCh.send({ content: `🔔 입금확인요청: <@${int.user.id}> / 상품: ${name}`, components: [row] });
            await int.update({ content: '✅ 관리자 확인 후 DM으로 상품이 발송됩니다.', embeds: [], components: [] });
        }

        // [최종 승인 및 자동 발송]
        if (int.customId.startsWith('approve_')) {
            const [_, userId, name] = int.customId.split('_');
            const product = db.products[name];
            if (!product || product.stock.length === 0) return int.reply({ content: '재고 없음!', ephemeral: true });
            const itemContent = product.stock.shift();
            saveDB();
            try {
                const user = await client.users.fetch(userId);
                await user.send(`🎁 **구매하신 상품입니다!**\n상품명: ${name}\n내용: \`\`\`${itemContent}\`\`\``);
                await int.update({ content: `✅ 승인 완료 (DM 발송됨)`, components: [] });
            } catch {
                await int.reply({ content: '유저 DM 차단됨!', ephemeral: true });
            }
        }
    }
});

client.login(config.token);