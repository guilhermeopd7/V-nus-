const { ActionRowBuilder, ActivityType, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const {
  addBalance,
  setBalance,
  giveAllBalance,
  resetDaily,
  formatPhotons,
  CURRENCY_EMOJI,
  CURRENCY_NAME,
} = require("../utils/balances");
const {
  getOwnerIds,
  isOwner,
  isMaintenance,
  setMaintenance,
  getMaintenanceGuilds,
  setStatusText,
} = require("../utils/config");
const { COLORS, createEmbed } = require("../utils/embeds");

const activeGiveaways = new Map();

function checkOwner(userId) {
  const owners = getOwnerIds();
  if (owners.length === 0) {
    return {
      ok: false,
      message: [
        "Nenhum `OWNER_ID` está configurado no `.env` ainda.",
        `Adicione esta linha no seu \`.env\` e reinicie o bot:`,
        `\`\`\`\nOWNER_ID=${userId}\n\`\`\``,
      ].join("\n"),
    };
  }
  if (!isOwner(userId)) {
    return { ok: false, message: "Esse comando é exclusivo do dono da Vênus." };
  }
  return { ok: true };
}

function formatUptime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${m}m ${s}s`;
}

function buildPanel(client, prefix, guildId) {
  const memMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
  const maintList = getMaintenanceGuilds();
  const hereMaint = guildId && isMaintenance(guildId) ? "🛠️ Ligada" : "✅ Desligada";

  return createEmbed({
    color: COLORS.GOLD,
    title: "👑 Painel do Dono · Vênus",
    description: "Comandos privados (invisíveis nos outros servidores quando `OWNER_GUILD_ID` está definido).",
    footer: `Donos configurados: ${getOwnerIds().length} · Vênus`,
  }).addFields(
    {
      name: "🛠️ Comandos exclusivos",
      value: [
        `• \`/dono dar @usuario <qtd>\` · Adiciona ${CURRENCY_NAME}`,
        `• \`/dono remover @usuario <qtd>\` · Remove ${CURRENCY_NAME}`,
        `• \`/dono definir @usuario <qtd>\` · Define saldo exato`,
        `• \`/dono resetardiario @usuario\` · Libera o diário na hora`,
        `• \`/dono evento <qtd>\` · Distribui ${CURRENCY_NAME} para todos`,
        `• \`/dono sorteio <premio> <minutos>\` · Abre sorteio com botão`,
        `• \`/dono status <texto>\` · Troca a atividade da Vênus`,
        `• \`/dono manutencao <ligar|desligar> [servidor_id]\` · Pausa jogos só num servidor`,
      ].join("\n"),
      inline: false,
    },
    { name: "💾 RAM", value: `\`${memMb} MB\``, inline: true },
    { name: "⏱️ Online há", value: `\`${formatUptime(client.uptime || 0)}\``, inline: true },
    { name: "🌐 Servidores", value: `\`${client.guilds.cache.size}\``, inline: true },
    { name: "🛠️ Manutenção aqui", value: hereMaint, inline: true },
    { name: "📋 Em manutenção", value: `\`${maintList.length}\` servidor(es)`, inline: true }
  );
}

function buildGiveawayPayload(g) {
  const embed = createEmbed({
    color: g.ended ? COLORS.SUCCESS : COLORS.GOLD,
    title: g.ended ? "🎉 Sorteio encerrado!" : `🎉 SORTEIO DE ${CURRENCY_NAME.toUpperCase()}!`,
    description: g.ended
      ? g.winnerId
        ? `🏆 Parabéns <@${g.winnerId}>! Você ganhou **${CURRENCY_EMOJI} ${formatPhotons(g.prize)}**!\nTotal de participantes: **${g.participants.size}**`
        : `Ninguém participou do sorteio de **${formatPhotons(g.prize)}**.`
      : `Clique no botão abaixo para participar!\n\n🎁 Prêmio: **${CURRENCY_EMOJI} ${formatPhotons(g.prize)}**\n⏳ Termina <t:${g.endUnix}:R>\n👥 Participantes: **${g.participants.size}**`,
    footer: `Vênus · Sorteio (${g.ended ? "finalizado" : "aberto"})`,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`dono:join:${g.id}`)
      .setLabel(g.ended ? "Encerrado" : `Participar (${g.participants.size})`)
      .setEmoji("🎉")
      .setStyle(g.ended ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(g.ended)
  );
  return { embeds: [embed], components: [row] };
}

async function launchGiveaway(targetChannel, prize, minutes, hostId) {
  const safePrize = Math.max(100, Math.floor(prize));
  const safeMin = Math.max(1, Math.min(120, Math.floor(minutes)));
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const g = {
    id,
    prize: safePrize,
    hostId,
    endUnix: Math.floor((Date.now() + safeMin * 60 * 1000) / 1000),
    participants: new Set(),
    ended: false,
    winnerId: null,
  };
  activeGiveaways.set(id, g);
  const msg = await targetChannel.send(buildGiveawayPayload(g));

  setTimeout(async () => {
    g.ended = true;
    activeGiveaways.delete(id);
    const list = Array.from(g.participants);
    if (list.length > 0) {
      g.winnerId = list[Math.floor(Math.random() * list.length)];
      addBalance(g.winnerId, g.prize);
    }
    await msg.edit(buildGiveawayPayload(g)).catch(() => {});
    if (g.winnerId) {
      await targetChannel
        .send(`🎉 Parabéns <@${g.winnerId}>! Você levou **${CURRENCY_EMOJI} ${formatPhotons(g.prize)}** no sorteio!`)
        .catch(() => {});
    }
  }, safeMin * 60 * 1000).unref?.();
}

module.exports = {
  ownerOnly: true,
  aliases: ["owner", "admin"],
  usage: "v!dono [painel|dar|remover|definir|resetardiario|evento|sorteio|status|manutencao]",
  data: new SlashCommandBuilder()
    .setName("dono")
    .setDescription("Painel e comandos exclusivos do dono da Vênus.")
    .addSubcommand((sub) => sub.setName("painel").setDescription("Mostra comandos do dono e status do bot."))
    .addSubcommand((sub) =>
      sub
        .setName("dar")
        .setDescription(`Adiciona ${CURRENCY_NAME} a um jogador.`)
        .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador").setRequired(true))
        .addIntegerOption((opt) => opt.setName("quantidade").setDescription("Quantidade").setMinValue(1).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("remover")
        .setDescription(`Remove ${CURRENCY_NAME} de um jogador.`)
        .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador").setRequired(true))
        .addIntegerOption((opt) => opt.setName("quantidade").setDescription("Quantidade").setMinValue(1).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("definir")
        .setDescription(`Define o saldo exato de ${CURRENCY_NAME} de um jogador.`)
        .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador").setRequired(true))
        .addIntegerOption((opt) => opt.setName("quantidade").setDescription("Novo saldo").setMinValue(0).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("resetardiario")
        .setDescription("Reseta o cooldown do diário de um jogador.")
        .addUserOption((opt) => opt.setName("usuario").setDescription("Jogador").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("evento")
        .setDescription(`Distribui ${CURRENCY_NAME} bônus para todos os jogadores registrados.`)
        .addIntegerOption((opt) => opt.setName("quantidade").setDescription("Valor para cada jogador").setMinValue(1).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("sorteio")
        .setDescription(`Cria um sorteio de ${CURRENCY_NAME} com botão Participar no canal atual.`)
        .addIntegerOption((opt) => opt.setName("premio").setDescription("Prêmio em Fótons").setMinValue(100).setRequired(true))
        .addIntegerOption((opt) => opt.setName("minutos").setDescription("Duração em minutos (1 a 120)").setMinValue(1).setMaxValue(120).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("status")
        .setDescription("Troca o status de atividade da Vênus ao vivo.")
        .addStringOption((opt) => opt.setName("texto").setDescription("Ex.: Mines & Crash | /ajuda").setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName("manutencao")
        .setDescription("Liga/desliga manutenção em um servidor específico.")
        .addStringOption((opt) =>
          opt
            .setName("modo")
            .setDescription("Ligar ou desligar")
            .setRequired(true)
            .addChoices({ name: "Ligar", value: "on" }, { name: "Desligar", value: "off" })
        )
        .addStringOption((opt) => opt.setName("servidor_id").setDescription("ID do servidor (vazio = servidor atual)"))
    ),

  async execute(interaction) {
    const perm = checkOwner(interaction.user.id);
    if (!perm.ok) return interaction.reply({ content: perm.message, ephemeral: true });

    const prefix = process.env.PREFIX || "v!";
    const sub = interaction.options.getSubcommand();

    if (sub === "painel") {
      return interaction.reply({ embeds: [buildPanel(interaction.client, prefix, interaction.guildId)], ephemeral: true });
    }

    if (sub === "status") {
      const text = interaction.options.getString("texto");
      setStatusText(text);
      interaction.client.user.setActivity(text, { type: ActivityType.Playing });
      return interaction.reply({ content: `✅ Status alterado para: **Jogando ${text}**`, ephemeral: true });
    }

    if (sub === "manutencao") {
      const enabled = interaction.options.getString("modo") === "on";
      const gid = interaction.options.getString("servidor_id")?.trim() || interaction.guildId;
      if (!gid) return interaction.reply({ content: "Informe um ID de servidor válido.", ephemeral: true });
      setMaintenance(gid, enabled);
      return interaction.reply({
        content: enabled
          ? `🛠️ Manutenção **ligada** no servidor \`${gid}\`.`
          : `✅ Manutenção **desligada** no servidor \`${gid}\`.`,
        ephemeral: true,
      });
    }

    if (sub === "evento") {
      const qty = interaction.options.getInteger("quantidade");
      const count = giveAllBalance(qty);
      await interaction.reply({
        embeds: [
          createEmbed({
            color: COLORS.GOLD,
            title: "🎊 Evento de Fótons!",
            description: `Todos os **${count}** jogadores registrados receberam **+${CURRENCY_EMOJI} ${formatPhotons(qty)}**!`,
            footer: "Evento oficial · Vênus",
          }),
        ],
      });
      return;
    }

    if (sub === "sorteio") {
      const prize = interaction.options.getInteger("premio");
      const minutes = interaction.options.getInteger("minutos");
      await interaction.reply({ content: `🎉 Sorteio de **${formatPhotons(prize)}** aberto por **${minutes} min**!`, ephemeral: true });
      await launchGiveaway(interaction.channel, prize, minutes, interaction.user.id);
      return;
    }

    const target = interaction.options.getUser("usuario");
    if (sub === "resetardiario") {
      resetDaily(target.id);
      return interaction.reply({ content: `✅ Diário de <@${target.id}> liberado na hora.`, ephemeral: true });
    }
    const qty = interaction.options.getInteger("quantidade");
    if (sub === "dar") {
      const next = addBalance(target.id, qty);
      return interaction.reply({ content: `${CURRENCY_EMOJI} +**${formatPhotons(qty)}** para <@${target.id}> (novo: **${formatPhotons(next)}**).`, ephemeral: true });
    }
    if (sub === "remover") {
      const next = addBalance(target.id, -qty);
      return interaction.reply({ content: `➖ -**${formatPhotons(qty)}** de <@${target.id}> (novo: **${formatPhotons(next)}**).`, ephemeral: true });
    }
    if (sub === "definir") {
      const next = setBalance(target.id, qty);
      return interaction.reply({ content: `✏️ Saldo de <@${target.id}> definido para **${formatPhotons(next)}**.`, ephemeral: true });
    }
  },

  async executePrefix(message, args) {
    // Non-owners are silently ignored in index.js; owners can use v!dono directly.
    const prefix = process.env.PREFIX || "v!";
    const action = (args[0] || "painel").toLowerCase();

    if (action === "painel" || action === "help" || action === "lista") {
      return message.reply({ embeds: [buildPanel(message.client, prefix, message.guildId)] });
    }
    if (action === "status") {
      const text = args.slice(1).join(" ").trim();
      if (!text) return message.reply(`Use: \`${prefix}dono status <texto>\``);
      setStatusText(text);
      message.client.user.setActivity(text, { type: ActivityType.Playing });
      return message.reply(`✅ Status alterado para: **Jogando ${text}**`);
    }
    if (action === "evento") {
      const qty = Number(args[1]);
      if (!Number.isFinite(qty) || qty < 1) return message.reply(`Use: \`${prefix}dono evento <quantidade>\``);
      const count = giveAllBalance(qty);
      return message.channel.send({
        embeds: [
          createEmbed({
            color: COLORS.GOLD,
            title: "🎊 Evento de Fótons!",
            description: `Todos os **${count}** jogadores registrados receberam **+${CURRENCY_EMOJI} ${formatPhotons(qty)}**!`,
            footer: "Evento oficial · Vênus",
          }),
        ],
      });
    }
    if (action === "sorteio") {
      const prize = Number(args[1]);
      const minutes = Number(args[2]) || 5;
      if (!Number.isFinite(prize) || prize < 100) {
        return message.reply(`Use: \`${prefix}dono sorteio <premio> [minutos]\` (ex.: \`${prefix}dono sorteio 50000 5\`)`);
      }
      await launchGiveaway(message.channel, prize, minutes, message.author.id);
      return;
    }
    if (action === "manutencao") {
      const mode = (args[1] || "").toLowerCase();
      const gid = args[2] || message.guildId;
      const enabled = mode === "on" || mode === "ligar" || mode === "true";
      setMaintenance(gid, enabled);
      return message.reply(
        enabled ? `🛠️ Manutenção **ligada** no servidor \`${gid}\`.` : `✅ Manutenção **desligada** no servidor \`${gid}\`.`
      );
    }

    const target = message.mentions.users.first();
    if (!target) return message.reply({ embeds: [buildPanel(message.client, prefix, message.guildId)] });

    if (action === "resetardiario" || action === "reset") {
      resetDaily(target.id);
      return message.reply(`✅ Diário de <@${target.id}> liberado na hora.`);
    }
    const qtyArg = args.find((a) => /^\d+$/.test(a));
    const qty = qtyArg !== undefined ? Number(qtyArg) : NaN;
    if (!Number.isFinite(qty) || qty < 0) return message.reply(`Informe uma quantidade válida!`);

    if (action === "dar" || action === "add") {
      const next = addBalance(target.id, Math.max(1, qty));
      return message.reply(`${CURRENCY_EMOJI} +**${formatPhotons(Math.max(1, qty))}** para <@${target.id}> (novo: **${formatPhotons(next)}**).`);
    }
    if (action === "remover" || action === "remove" || action === "tirar") {
      const next = addBalance(target.id, -Math.max(1, qty));
      return message.reply(`➖ -**${formatPhotons(Math.max(1, qty))}** de <@${target.id}> (novo: **${formatPhotons(next)}**).`);
    }
    if (action === "definir" || action === "set") {
      const next = setBalance(target.id, qty);
      return message.reply(`✏️ Saldo de <@${target.id}> definido para **${formatPhotons(next)}**.`);
    }
    return message.reply({ embeds: [buildPanel(message.client, prefix, message.guildId)] });
  },

  async handleButton(interaction) {
    const [, action, gid] = interaction.customId.split(":");
    if (action !== "join") return;
    const g = activeGiveaways.get(gid);
    if (!g || g.ended) {
      return interaction.reply({ content: "Esse sorteio já foi encerrado!", ephemeral: true });
    }
    if (g.participants.has(interaction.user.id)) {
      return interaction.reply({ content: "Você já está participando deste sorteio!", ephemeral: true });
    }
    g.participants.add(interaction.user.id);
    await interaction.update(buildGiveawayPayload(g));
    await interaction.followUp({ content: "🎉 Participação confirmada! Boa sorte!", ephemeral: true }).catch(() => {});
  },
};
