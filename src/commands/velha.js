const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
} = require("discord.js");

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const GAME_TTL_MS = 5 * 60 * 1000;
const activeGames = new Map();

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.every(Boolean) ? "draw" : null;
}

function buildPayload(game, result = null) {
  const finished = result !== null;
  const embed = new EmbedBuilder().setTitle("⭕ Vênus · Jogo da Velha");

  if (!finished) {
    const turnUser = game.turn === "X" ? game.playerX : game.playerO;
    embed
      .setColor(0x5865f2)
      .setDescription(`❌ <@${game.playerX}> vs ⭕ <@${game.playerO}>\n\nVez de: <@${turnUser}> (${game.turn === "X" ? "❌" : "⭕"})`);
  } else if (result === "draw") {
    embed.setColor(0x80848e).setDescription(`🤝 **Deu velha!** Empate entre <@${game.playerX}> e <@${game.playerO}>.`);
  } else {
    const winner = result === "X" ? game.playerX : game.playerO;
    embed.setColor(0x23a55a).setDescription(`🏆 <@${winner}> venceu o Jogo da Velha!`);
  }

  const rows = [];
  for (let r = 0; r < 3; r++) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const cell = game.board[idx];
      const btn = new ButtonBuilder().setCustomId(`velha:${game.id}:${idx}`);
      if (cell === "X") {
        btn.setEmoji("❌").setStyle(ButtonStyle.Danger).setDisabled(true);
      } else if (cell === "O") {
        btn.setEmoji("⭕").setStyle(ButtonStyle.Primary).setDisabled(true);
      } else {
        btn.setLabel("\u200b").setStyle(ButtonStyle.Secondary).setDisabled(finished);
      }
      row.addComponents(btn);
    }
    rows.push(row);
  }
  return { embeds: [embed], components: rows };
}

function startGame(playerX, playerO) {
  if (!playerO || playerO.bot) {
    return { error: "Mencione um jogador válido (não pode ser um bot)!" };
  }
  if (playerX.id === playerO.id) {
    return { error: "Você não pode jogar contra si mesmo! Marque outra pessoa." };
  }
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const game = {
    id,
    playerX: playerX.id,
    playerO: playerO.id,
    board: Array(9).fill(null),
    turn: "X",
    updatedAt: Date.now(),
  };
  activeGames.set(id, game);
  return { payload: buildPayload(game, null) };
}

setInterval(() => {
  const now = Date.now();
  for (const [id, game] of activeGames.entries()) {
    if (now - game.updatedAt > GAME_TTL_MS) activeGames.delete(id);
  }
}, 60 * 1000).unref?.();

module.exports = {
  aliases: ["tictactoe", "ttt"],
  usage: "v!velha @jogador",
  data: new SlashCommandBuilder()
    .setName("velha")
    .setDescription("Desafie alguém para um Jogo da Velha 3x3 com botões.")
    .addUserOption((opt) =>
      opt.setName("oponente").setDescription("Quem você quer desafiar").setRequired(true)
    ),

  async execute(interaction) {
    const res = startGame(interaction.user, interaction.options.getUser("oponente"));
    if (res.error) return interaction.reply({ content: res.error, ephemeral: true });
    return interaction.reply(res.payload);
  },

  async executePrefix(message) {
    const opponent = message.mentions.users.first();
    const res = startGame(message.author, opponent);
    if (res.error) return message.reply(res.error);
    return message.reply(res.payload);
  },

  async handleButton(interaction) {
    const [, gameId, idxStr] = interaction.customId.split(":");
    const game = activeGames.get(gameId);
    if (!game) {
      return interaction.reply({ content: "Essa partida já encerrou ou expirou.", ephemeral: true });
    }
    const expectedId = game.turn === "X" ? game.playerX : game.playerO;
    if (interaction.user.id !== expectedId) {
      return interaction.reply({ content: "Não é a sua vez!", ephemeral: true });
    }
    const idx = Number(idxStr);
    if (!Number.isInteger(idx) || idx < 0 || idx > 8 || game.board[idx]) {
      return interaction.deferUpdate();
    }
    game.board[idx] = game.turn;
    game.updatedAt = Date.now();
    const result = checkWinner(game.board);
    if (result) {
      activeGames.delete(gameId);
      return interaction.update(buildPayload(game, result));
    }
    game.turn = game.turn === "X" ? "O" : "X";
    return interaction.update(buildPayload(game, null));
  },
};
