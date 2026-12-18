const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");

function buildHelp(prefix) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${CURRENCY_EMOJI} Comandos da Vênus`)
    .setDescription(
      [
        `Todos os comandos funcionam com **` + `/` + `** ou com o prefixo **` + prefix + `**:`,
        "",
        `**Minigames**`,
        `• \`/mines\` ou \`${prefix}mines [bombas] [aposta]\` — Campo Minado 4×5`,
        `• \`/blackjack\` ou \`${prefix}bj [aposta]\` — Blackjack (21)`,
        `• \`/velha\` ou \`${prefix}velha @jogador\` — Jogo da Velha 3×3`,
        "",
        `**Economia (${CURRENCY_NAME})**`,
        `• \`/saldo\` ou \`${prefix}saldo [@jogador]\` — Ver saldo`,
        `• \`/diario\` ou \`${prefix}diario\` — Resgatar ${CURRENCY_NAME} diários`,
        `• \`/ranking\` ou \`${prefix}ranking\` — Top 10 jogadores`,
      ].join("\n")
    );
}

module.exports = {
  aliases: ["help", "comandos"],
  usage: "v!ajuda",
  data: new SlashCommandBuilder()
    .setName("ajuda")
    .setDescription("Lista todos os comandos e minigames da Vênus."),

  async execute(interaction) {
    const prefix = process.env.PREFIX || "v!";
    return interaction.reply({ embeds: [buildHelp(prefix)], ephemeral: true });
  },

  async executePrefix(message) {
    const prefix = process.env.PREFIX || "v!";
    return message.reply({ embeds: [buildHelp(prefix)] });
  },
};
