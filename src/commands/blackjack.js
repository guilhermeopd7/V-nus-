const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
} = require("discord.js");
const { getBalance, addBalance, formatPhotons, CURRENCY_EMOJI } = require("../utils/balances");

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
    if (c.rank === "A") {
      total += 11;
      aces++;
    } else if (["J", "Q", "K"].includes(c.rank)) {
      total += 10;
    } else {
      total += Number(c.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

function formatHand(hand, hideSecond = false) {
  return hand
    .map((c, idx) => (hideSecond && idx === 1 ? "`[ ?? ]`" : `\`${c.rank}${c.suit}\``))
    .join(" ");
}

function buildPayload(game, status = "playing") {
  const pVal = handValue(game.player);
  const dVal = handValue(game.dealer);
  const hideDealer = status === "playing";
  const balance = getBalance(game.userId);
  const canDouble = status === "playing" && game.player.length === 2 && balance >= game.bet;

  const embed = new EmbedBuilder()
    .setTitle("🃏 Vênus · Blackjack (21)")
    .addFields(
      {
        name: `Sua mão (${pVal})`,
        value: formatHand(game.player),
        inline: true,
      },
      {
        name: hideDealer ? "Mesa (?)" : `Mesa (${dVal})`,
        value: formatHand(game.dealer, hideDealer),
        inline: true,
      }
    )
    .setFooter({ text: `Saldo: ${formatPhotons(balance)}` });

  if (status === "playing") {
    embed.setColor(0x5865f2).setDescription(`Jogador: <@${game.userId}> · Aposta: **${CURRENCY_EMOJI} ${formatPhotons(game.bet)}**`);
  } else if (status === "blackjack") {
    embed.setColor(0xf0b232).setDescription(`🌟 **BLACKJACK!** <@${game.userId}> ganhou **+${formatPhotons(game.payout)}**!`);
  } else if (status === "win") {
    embed.setColor(0x23a55a).setDescription(`🎉 <@${game.userId}> venceu e ganhou **+${formatPhotons(game.payout)}**!`);
  } else if (status === "push") {
    embed.setColor(0x80848e).setDescription(`🤝 **Empate!** <@${game.userId}> recebeu a aposta de volta (**${formatPhotons(game.bet)}**).`);
  } else {
    embed.setColor(0xda373c).setDescription(`💥 <@${game.userId}> perdeu **${formatPhotons(game.bet)}**.`);
  }

  const finished = status !== "playing";
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`blackjack:${game.id}:hit`)
      .setLabel("Pedir")
      .setEmoji("➕")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(finished),
    new ButtonBuilder()
      .setCustomId(`blackjack:${game.id}:stand`)
      .setLabel("Parar")
      .setEmoji("✋")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(finished),
    new ButtonBuilder()
      .setCustomId(`blackjack:${game.id}:double`)
      .setLabel("Dobrar")
      .setEmoji("2️⃣")
      .setStyle(ButtonStyle.Success)
      .setDisabled(!canDouble)
  );

  return { embeds: [embed], components: [row] };
}

function finishDealerAndScore(game) {
  const pVal = handValue(game.player);
  if (pVal > 21) {
    return "lose";
  }
  while (handValue(game.dealer) < 17) {
    game.dealer.push(game.deck.pop());
  }
  const dVal = handValue(game.dealer);
  if (dVal > 21 || pVal > dVal) {
    game.payout = game.bet * 2;
    addBalance(game.userId, game.payout);
    return "win";
  }
  if (pVal === dVal) {
    game.payout = game.bet;
    addBalance(game.userId, game.payout);
    return "push";
  }
  return "lose";
}

function startGame(userId, bet) {
  const safeBet = Math.max(10, Math.floor(bet));
  const balance = getBalance(userId);
  if (safeBet > balance) {
    return { error: `Saldo insuficiente! Você tem **${CURRENCY_EMOJI} ${formatPhotons(balance)}**.` };
  }
  addBalance(userId, -safeBet);

  const deck = createDeck();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const game = {
    id,
    userId,
    bet: safeBet,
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
      return { payload: buildPayload(game, "push") };
    }
    game.payout = Math.floor(game.bet * 2.5);
    addBalance(userId, game.payout);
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
    const res = startGame(interaction.user.id, interaction.options.getInteger("aposta") ?? 100);
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message, args) {
    const bet = Number(args[0]) || 100;
    const res = startGame(message.author.id, bet);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, gameId, action] = interaction.customId.split(":");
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
