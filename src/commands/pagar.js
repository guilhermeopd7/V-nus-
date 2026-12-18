const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, formatPhotons, CURRENCY_EMOJI, CURRENCY_NAME } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const pendingPays = new Map();

function buildConfirm(fromUser, toUser, amount) {
  const safe = Math.floor(Number(amount) || 0);
  if (!toUser || toUser.bot) return { error: "Escolha um jogador válido (não pode ser um bot)!" };
  if (fromUser.id === toUser.id) return { error: "Você não pode pagar a si mesmo!" };
  if (safe < 1) return { error: `Informe um valor válido de ${CURRENCY_NAME}!` };
  if (getBalance(fromUser.id) < safe) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(getBalance(fromUser.id))}**.` };
  }

  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  pendingPays.set(id, { from: fromUser.id, to: toUser.id, amount: safe, createdAt: Date.now() });

  const embed = createEmbed({
    color: COLORS.GOLD,
    title: "💸 Confirmar transferência",
    description: `<@${fromUser.id}> está prestes a enviar **${CURRENCY_EMOJI} ${formatPhotons(safe)}** para <@${toUser.id}>.`,
    footer: "Vênus · Transferência de Fótons",
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`pagar:confirm:${id}`).setLabel("Confirmar").setEmoji("✅").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`pagar:cancel:${id}`).setLabel("Cancelar").setEmoji("✖️").setStyle(ButtonStyle.Secondary)
  );

  return { payload: { embeds: [embed], components: [row] } };
}

module.exports = {
  aliases: ["pay", "transferir"],
  usage: "v!pagar @jogador <valor>",
  data: new SlashCommandBuilder()
    .setName("pagar")
    .setDescription(`Transfira ${CURRENCY_NAME} para outro jogador.`)
    .addUserOption((opt) => opt.setName("usuario").setDescription("Quem vai receber").setRequired(true))
    .addIntegerOption((opt) =>
      opt.setName("valor").setDescription(`Quantidade de ${CURRENCY_NAME}`).setMinValue(1).setRequired(true)
    ),

  async execute(interaction) {
    const res = buildConfirm(
      interaction.user,
      interaction.options.getUser("usuario"),
      interaction.options.getInteger("valor")
    );
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const target = message.mentions.users.first();
    const amountArg = args.find((a) => /^\d+$/.test(a));
    const res = buildConfirm(message.author, target, Number(amountArg));
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, action, id] = interaction.customId.split(":");
    const pay = pendingPays.get(id);
    if (!pay) return interaction.reply({ content: "Essa transferência expirou.", ephemeral: true });
    if (interaction.user.id !== pay.from) {
      return interaction.reply({ content: "Só quem iniciou pode confirmar!", ephemeral: true });
    }
    pendingPays.delete(id);

    if (action === "cancel") {
      return interaction.update({
        embeds: [createEmbed({ color: COLORS.MUTED, title: "Transferência cancelada", description: "Nenhum Fóton foi enviado." })],
        components: [],
      });
    }
    if (getBalance(pay.from) < pay.amount) {
      return interaction.update({
        embeds: [createEmbed({ color: COLORS.DANGER, title: "Saldo insuficiente", description: "Você não tem mais Fótons suficientes." })],
        components: [],
      });
    }

    addBalance(pay.from, -pay.amount);
    addBalance(pay.to, pay.amount);
    return interaction.update({
      embeds: [
        createEmbed({
          color: COLORS.SUCCESS,
          title: "✅ Transferência concluída!",
          description: `<@${pay.from}> enviou **${CURRENCY_EMOJI} ${formatPhotons(pay.amount)}** para <@${pay.to}>.`,
          footer: `Seu novo saldo: ${formatPhotons(getBalance(pay.from))} · Vênus`,
        }),
      ],
      components: [],
    });
  },
};
