const { SlashCommandBuilder } = require("discord.js");
const { CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

function buildHelp(prefix) {
  return createEmbed({
    color: COLORS.BRAND,
    title: `${CURRENCY_EMOJI} Central de Ajuda · Vênus`,
    description: `Todos os comandos funcionam com **/** ou com o prefixo **${prefix}**.`,
    footer: `Use /ajuda, /help ou ${prefix}ajuda · Vênus`,
  }).addFields(
    {
      name: "🎮 Minigames",
      value: [
        `• \`/mines\` · \`${prefix}mines [bombas] [aposta]\` — Campo Minado 4×4 com diamantes`,
        `• \`/crash\` · \`${prefix}crash [aposta]\` — Foguete com multiplicador ao vivo`,
        `• \`/blackjack\` · \`${prefix}bj [aposta]\` — Blackjack (21) contra a mesa`,
        `• \`/duelo\` · \`${prefix}duelo @jogador [aposta]\` — X1 valendo Fótons`,
        `• \`/velha\` · \`${prefix}velha @jogador\` — Jogo da Velha 3×3`,
        `• \`/moeda\` · \`${prefix}moeda <cara|coroa> [aposta]\` — Cara ou Coroa (2x)`,
        `• \`/jokenpo\` · \`${prefix}jokenpo [aposta]\` — Pedra, Papel ou Tesoura (2x)`,
        `• \`/roleta\` · \`${prefix}roleta <cor> [aposta]\` — Roleta com histórico (até 14x)`,
        `• \`/slot\` · \`${prefix}slot [aposta]\` — Caça-Níquel 3 rolos (até 25x)`,
      ].join("\n"),
      inline: false,
    },
    {
      name: `${CURRENCY_EMOJI} Economia & Perfil`,
      value: [
        `• \`/perfil\` · \`${prefix}perfil [@jogador]\` — Card de perfil com nível, XP e vitórias`,
        `• \`/fotons\` · \`${prefix}fótons [@jogador]\` — Consulta seu saldo de ${CURRENCY_NAME}`,
        `• \`/diario\` · \`${prefix}diario\` — De 4.000 a 100.000 ${CURRENCY_NAME} a cada 24h`,
        `• \`/pagar\` · \`${prefix}pagar @jogador <valor>\` — Transfere ${CURRENCY_NAME}`,
        `• \`/ranking\` · \`${prefix}ranking [fotons|xp]\` — Top 10 por Fótons ou XP`,
      ].join("\n"),
      inline: false,
    },
    {
      name: "ℹ️ Ajuda",
      value: `• \`/ajuda\` ou \`/help\` — Exibe esta lista completa de comandos`,
      inline: false,
    }
  );
}

module.exports = {
  buildHelp,
  aliases: ["comandos"],
  usage: "v!ajuda",
  data: new SlashCommandBuilder()
    .setName("ajuda")
    .setDescription("Lista todos os comandos e minigames da Vênus com explicação."),

  async execute(interaction) {
    const prefix = process.env.PREFIX || "v!";
    return interaction.reply({ embeds: [buildHelp(prefix)], ephemeral: true });
  },

  async executePrefix(message) {
    const prefix = process.env.PREFIX || "v!";
    return message.reply({ embeds: [buildHelp(prefix)] });
  },
};
