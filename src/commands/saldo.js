const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");

function buildSaldo(targetUser, requesterId, recarregar) {
  let balance = getBalance(targetUser.id);
  let note = "";

  if (recarregar && targetUser.id === requesterId) {
    if (balance < 100) {
      balance = addBalance(targetUser.id, 500);
      note = `\n✅ Você recebeu **+500 ${CURRENCY_NAME}** de recarga grátis!`;
    } else {
      note = `\nℹ️ A recarga grátis libera quando seu saldo estiver abaixo de **100 ${CURRENCY_NAME}**.`;
    }
  }

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${CURRENCY_EMOJI} Saldo de ${CURRENCY_NAME}`)
    .setDescription(`<@${targetUser.id}> tem **${formatPhotons(balance)}**.${note}`);
}

module.exports = {
  aliases: ["atm", "fotons", "fótons", "balance"],
  usage: "v!saldo [@jogador]",
  data: new SlashCommandBuilder()
    .setName("saldo")
    .setDescription(`Mostra seu saldo de ${CURRENCY_NAME} (ou de outro jogador).`)
    .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador para consultar"))
    .addBooleanOption((opt) =>
      opt.setName("recarregar").setDescription("Recarrega +500 Fótons se seu saldo estiver abaixo de 100")
    ),

  async execute(interaction) {
    const target = interaction.options.getUser("usuario") ?? interaction.user;
    const recarregar = interaction.options.getBoolean("recarregar") ?? false;
    return interaction.reply({ embeds: [buildSaldo(target, interaction.user.id, recarregar)] });
  },

  async executePrefix(message, args) {
    const target = message.mentions.users.first() ?? message.author;
    const recarregar = args.some((a) => a.toLowerCase() === "recarregar");
    return message.reply({ embeds: [buildSaldo(target, message.author.id, recarregar)] });
  },
};
