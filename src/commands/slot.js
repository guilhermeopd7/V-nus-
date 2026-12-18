const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const SYMBOLS = [
  { emoji: "🍒", weight: 32, mult3: 4 },
  { emoji: "🍋", weight: 28, mult3: 5 },
  { emoji: "🔔", weight: 20, mult3: 8 },
  { emoji: "💎", weight: 14, mult3: 12 },
  { emoji: "7️⃣", weight: 6, mult3: 25 },
];
const TOTAL_WEIGHT = SYMBOLS.reduce((acc, s) => acc + s.weight, 0);

function spinReel() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const s of SYMBOLS) {
    if (r < s.weight) return s;
    r -= s.weight;
  }
  return SYMBOLS[0];
}

function playSlot(user, bet) {
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(user.id);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(user.id, -safeBet);

  const [a, b, c] = [spinReel(), spinReel(), spinReel()];
  let mult = 0;
  let title = "🎰 Não deu combinação";
  let color = COLORS.DANGER;

  if (a.emoji === b.emoji && b.emoji === c.emoji) {
    mult = a.mult3;
    title = a.emoji === "7️⃣" ? "🌟 JACKPOT! TRÊS SETES!" : "🎉 TRÊS IGUAIS!";
    color = a.emoji === "7️⃣" ? COLORS.GOLD : COLORS.SUCCESS;
  } else if (a.emoji === b.emoji || b.emoji === c.emoji || a.emoji === c.emoji) {
    mult = 1.5;
    title = "✨ Dois iguais!";
    color = COLORS.SUCCESS;
  }

  const payout = Math.floor(safeBet * mult);
  if (payout > 0) addBalance(user.id, payout);
  recordGame(user.id, payout > 0, payout > 0 ? 25 : 10);

  const embed = createEmbed({
    color,
    title,
    description: `**┃ ${a.emoji} ┃ ${b.emoji} ┃ ${c.emoji} ┃**\n\n${
      payout > 0
        ? `Você ganhou **+${formatPhotons(payout)}** (**${mult}x**)!`
        : `Você perdeu **${formatPhotons(safeBet)}**. Gire de novo!`
    }`,
    author: {
      name: user.displayName || user.globalName || user.username,
      iconURL: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : undefined,
    },
    footer: `Saldo atual: ${formatPhotons(getBalance(user.id))} · Vênus Caça-Níquel`,
  }).addFields(
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(safeBet)}**`, inline: true },
    { name: "✖️ Multiplicador", value: `\`${mult}x\``, inline: true }
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`slot:spin:${user.id}:${safeBet}`)
      .setLabel(`Girar novamente (${safeBet.toLocaleString("pt-BR")})`)
      .setEmoji("🔄")
      .setStyle(ButtonStyle.Primary)
  );

  return { payload: { embeds: [embed], components: [row] } };
}

module.exports = {
  aliases: ["cassino", "cacaniquel", "caçaniquel"],
  usage: "v!slot [aposta]",
  data: new SlashCommandBuilder()
    .setName("slot")
    .setDescription("Gire o caça-níquel 3 rolos valendo Fótons (até 25x!).")
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = playSlot(interaction.user, interaction.options.getInteger("aposta") ?? 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const bet = Number(args[0]) || 100;
    const res = playSlot(message.author, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, action, ownerId, betStr] = interaction.customId.split(":");
    if (action !== "spin") return;
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: "Esse botão é de outro jogador!", ephemeral: true });
    }
    const res = playSlot(interaction.user, Number(betStr) || 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.update(res.payload);
  },
};
