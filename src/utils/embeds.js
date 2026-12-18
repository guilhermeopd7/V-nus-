const { EmbedBuilder } = require("discord.js");

const COLORS = {
  BRAND: 0x8b5cf6,   // Roxo cósmico Vênus
  SUCCESS: 0x22c55e, // Verde vitória
  DANGER: 0xef4444,  // Vermelho derrota/bomba
  GOLD: 0xf59e0b,    // Dourado destaque/ranking/dono
  MUTED: 0x64748b,   // Neutro/empate
};

function createEmbed({ color = COLORS.BRAND, title, description, author, thumbnail, footer, timestamp = true } = {}) {
  const embed = new EmbedBuilder().setColor(color);
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (author?.name) embed.setAuthor(author);
  if (thumbnail) embed.setThumbnail(thumbnail);
  embed.setFooter({ text: footer || "✨ Vênus · Economia em Fótons" });
  if (timestamp) embed.setTimestamp();
  return embed;
}

module.exports = { COLORS, createEmbed };
