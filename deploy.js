const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const config = require('./config.json');

const commands = [
    new SlashCommandBuilder()
        .setName('상품추가')
        .setDescription('판매 상품 등록 (관리자 전용)')
        .addStringOption(o => o.setName('상품명').setDescription('이름').setRequired(true))
        .addIntegerOption(o => o.setName('가격').setDescription('원화 가격').setRequired(true))
        .addStringOption(o => o.setName('내용').setDescription('DM 발송 내용').setRequired(true)),
    new SlashCommandBuilder()
        .setName('패널소환')
        .setDescription('각종 관리 패널 소환')
        .addStringOption(o => o.setName('타입').setDescription('종류 선택').setRequired(true)
            .addChoices({name: '인증', value: 'verify'}, {name: '티켓', value: 'ticket'}, {name: '자판기', value: 'vending'}))
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(config.token);
(async () => {
    try {
        await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
        console.log('✅ 명령어 통합 등록 성공!');
    } catch (e) { console.error(e); }
})();