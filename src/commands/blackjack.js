const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } = require("discord.js");
const { getBalance, addBalance, recordGame, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");
const { COLORS, createEmbed } = require("../utils/embeds");

const SUITS = ["♠️", "♥️", "♦️", "♣️"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const GAME_TTL_MS = 5 * 60 * 1000;
const activeGames = new Map();

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handValue(hand) {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.rank === "A") { total += 11; aces++; }
    else if (["J", "Q", "K"].includes(c.rank)) total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

function formatHand(hand, hideSecond = false) {
  return hand.map((c, idx) => (hideSecond && idx === 1 ? "`[ ?? ]`" : `\`${c.rank}${c.suit}\``)).join(" ");
}

function buildPayload(game, status = "playing") {
  const pVal = handValue(game.player);
  const dVal = handValue(game.dealer);
  const hideDealer = status === "playing";
  const balance = getBalance(game.userId);
  const canDouble = status === "playing" && game.player.length === 2 && balance >= game.bet;

  const meta = {
    playing: { color: COLORS.BRAND, title: "🃏 Blackjack (21)", desc: "Chegue o mais perto de **21** sem estourar." },
    blackjack: { color: COLORS.GOLD, title: "🌟 BLACKJACK!", desc: `<@${game.userId}> fez **21** de primeira e ganhou **+${formatPhotons(game.payout)}**!` },
    win: { color: COLORS.SUCCESS, title: "🎉 Você venceu!", desc: `<@${game.userId}> superou a mesa e levou **+${formatPhotons(game.payout)}**!` },
    push: { color: COLORS.MUTED, title: "🤝 Empate!", desc: `Aposta devolvida para <@${game.userId}> (**${formatPhotons(game.bet)}**).` },
    lose: { color: COLORS.DANGER, title: "💥 A mesa venceu", desc: `<@${game.userId}> perdeu **${formatPhotons(game.bet)}**.` },
  }[status];

  const embed = createEmbed({
    color: meta.color,
    title: meta.title,
    description: meta.desc,
    author: { name: game.userName || "Jogador", iconURL: game.userAvatar || undefined },
    footer: `Saldo atual: ${formatPhotons(balance)} · Vênus Blackjack`,
  }).addFields(
    { name: `🧑 Sua mão · \`${pVal}\``, value: formatHand(game.player), inline: true },
    { name: hideDealer ? "🏦 Mesa · `?`" : `🏦 Mesa · \`${dVal}\``, value: formatHand(game.dealer, hideDealer), inline: true },
    { name: `${CURRENCY_EMOJI} Aposta`, value: `**${formatPhotons(game.bet)}**`, inline: false }
  );

  const finished = status !== "playing";
  const row = finished
    ? new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`blackjack:restart:${game.userId}:${game.initialBet}`)
          .setLabel(`Jogar novamente (${game.initialBet.toLocaleString("pt-BR")})`)
          .setEmoji("🔄")
          .setStyle(ButtonStyle.Primary)
      )
    : new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`blackjack:${game.id}:hit`).setLabel("Pedir").setEmoji("➕").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`blackjack:${game.id}:stand`).setLabel("Parar").setEmoji("✋").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`blackjack:${game.id}:double`).setLabel("Dobrar").setEmoji("2️⃣").setStyle(ButtonStyle.Success).setDisabled(!canDouble)
      );

  return { embeds: [embed], components: [row] };
}

function finishDealerAndScore(game) {
  const pVal = handValue(game.player);
  if (pVal > 21) {
    recordGame(game.userId, false, 10);
    return "lose";
  }
  while (handValue(game.dealer) < 17) game.dealer.push(game.deck.pop());
  const dVal = handValue(game.dealer);
  if (dVal > 21 || pVal > dVal) {
    game.payout = game.bet * 2;
    addBalance(game.userId, game.payout);
    recordGame(game.userId, true, 25);
    return "win";
  }
  if (pVal === dVal) {
    game.payout = game.bet;
    addBalance(game.userId, game.payout);
    recordGame(game.userId, null, 10);
    return "push";
  }
  recordGame(game.userId, false, 10);
  return "lose";
}

function startGame(user, bet) {
  const userId = user.id;
  const safeBet = Math.max(10, Math.floor(bet));
  if (safeBet > getBalance(userId)) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(getBalance(userId))}**.` };
  }
  addBalance(userId, -safeBet);

  const deck = createDeck();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const game = {
    id,
    userId,
    userName: user.displayName || user.globalName || user.username,
    userAvatar: typeof user.displayAvatarURL === "function" ? user.displayAvatarURL({ size: 128 }) : null,
    bet: safeBet,
    initialBet: safeBet,
    deck,
    player: [deck.pop(), deck.pop()],
    dealer: [deck.pop(), deck.pop()],
    payout: 0,
    updatedAt: Date.now(),
  };

  if (handValue(game.player) === 21) {
    if (handValue(game.dealer) === 21) {
      game.payout = game.bet;
      addBalance(userId, game.payout);
      recordGame(userId, null, 15);
      return { payload: buildPayload(game, "push") };
    }
    game.payout = Math.floor(game.bet * 2.5);
    addBalance(userId, game.payout);
    recordGame(userId, true, 40);
    return { payload: buildPayload(game, "blackjack") };
  }

  activeGames.set(id, game);
  return { payload: buildPayload(game, "playing") };
}

setInterval(() => {
  const now = Date.now();
  for (const [id, game] of activeGames.entries()) {
    if (now - game.updatedAt > GAME_TTL_MS) activeGames.delete(id);
  }
}, 60 * 1000).unref?.();

module.exports = {
  aliases: ["bj", "21"],
  usage: "v!blackjack [aposta]",
  data: new SlashCommandBuilder()
    .setName("blackjack")
    .setDescription("Jogue Blackjack (21) contra a mesa valendo Fótons.")
    .addIntegerOption((opt) =>
      opt.setName("aposta").setDescription("Quantidade de Fótons").setMinValue(10).setMaxValue(100000)
    ),

  async execute(interaction) {
    const res = startGame(interaction.user, interaction.options.getInteger("aposta") ?? 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const res = startGame(message.author, Number(args[0]) || 100);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const parts = interaction.customId.split(":");
    if (parts[1] === "restart") {
      const [, , ownerId, betStr] = parts;
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: "Só quem jogou essa partida pode reiniciar!", ephemeral: true });
      }
      const res = startGame(interaction.user, Number(betStr) || 100);
      if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
      return interaction.update(res.payload);
    }

    const [, gameId, action] = parts;
    const game = activeGames.get(gameId);
    if (!game) {
      return interaction.reply({ content: "Essa partida já acabou. Use `/blackjack` ou `v!bj`!", ephemeral: true });
    }
    if (interaction.user.id !== game.userId) {
      return interaction.reply({ content: "Essa partida é de outro jogador!", ephemeral: true });
    }
    game.updatedAt = Date.now();

    if (action === "hit") {
      game.player.push(game.deck.pop());
      if (handValue(game.player) > 21) {
        activeGames.delete(gameId);
        recordGame(game.userId, false, 10);
        return interaction.update(buildPayload(game, "lose"));
      }
      if (handValue(game.player) === 21) {
        activeGames.delete(gameId);
        return interaction.update(buildPayload(game, finishDealerAndScore(game)));
      }
      return interaction.update(buildPayload(game, "playing"));
    }

    if (action === "double") {
      if (game.player.length !== 2 || getBalance(game.userId) < game.bet) {
        return interaction.reply({ content: "Você não pode dobrar agora.", ephemeral: true });
      }
      addBalance(game.userId, -game.bet);
      game.bet *= 2;
      game.player.push(game.deck.pop());
      activeGames.delete(gameId);
      return interaction.update(buildPayload(game, finishDealerAndScore(game)));
    }

    if (action === "stand") {
      activeGames.delete(gameId);
      return interaction.update(buildPayload(game, finishDealerAndScore(game)));
    }
  },
};
