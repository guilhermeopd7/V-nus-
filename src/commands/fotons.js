const { SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

function buildFotons(targetUser, requesterId, recarregar) {
  let balance = getBalance(targetUser.id);
  let note = null;

  if (recarregar && targetUser.id === requesterId) {
    if (balance < 100) {
      balance = addBalance(targetUser.id, 500);
      note = `✅ Você recebeu **+500 ${CURRENCY_NAME}** de recarga grátis!`;
    } else {
      note = `ℹ️ A recarga grátis libera quando seu saldo estiver abaixo de **100 ${CURRENCY_NAME}**.`;
    }
  }

  const embed = createEmbed({
    color: COLORS.BRAND,
    author: {
      name: targetUser.displayName || targetUser.globalName || targetUser.username,
      iconURL: typeof targetUser.displayAvatarURL === "function" ? targetUser.displayAvatarURL({ size: 128 }) : undefined,
    },
    thumbnail: typeof targetUser.displayAvatarURL === "function" ? targetUser.displayAvatarURL({ size: 256 }) : undefined,
    description: note || `Use \`/diario\` ou \`v!diario\` para ganhar mais **${CURRENCY_NAME}** todos os dias.`,
    footer: `Carteira de ${CURRENCY_NAME} · Vênus`,
  }).addFields({
    name: `${CURRENCY_EMOJI} Saldo disponível`,
    value: `**${formatPhotons(balance)}**`,
    inline: true,
  });

  return embed;
}

module.exports = {
  aliases: ["fótons", "saldo", "atm", "balance"],
  usage: "v!fotons [@jogador]",
  data: new SlashCommandBuilder()
    .setName("fotons")
    .setDescription(`Mostra seus ${CURRENCY_NAME} (ou de outro jogador).`)
    .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador para consultar"))
    .addBooleanOption((opt) =>
      opt.setName("recarregar").setDescription("Recarrega +500 Fótons se seu saldo estiver abaixo de 100")
    ),

  async execute(interaction) {
    const target = interaction.options.getUser("usuario") ?? interaction.user;
    const recarregar = interaction.options.getBoolean("recarregar") ?? false;
    return interaction.reply({ embeds: [buildFotons(target, interaction.user.id, recarregar)] });
  },

  async executePrefix(message, args) {
    const target = message.mentions.users.first() ?? message.author;
    const recarregar = args.some((a) => a.toLowerCase() === "recarregar");
    return message.reply({ embeds: [buildFotons(target, message.author.id, recarregar)] });
  },
};
