const { SlashCommandBuilder } = require("discord.js");
const { buildHelp } = require("./ajuda");

module.exports = {
  aliases: [],
  usage: "v!help",
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Shows all Vênus commands and minigames."),

  async execute(interaction) {
    const prefix = process.env.PREFIX || "v!";
    return interaction.reply({ embeds: [buildHelp(prefix)], ephemeral: true });
  },

  async executePrefix(message) {
    const prefix = process.env.PREFIX || "v!";
    return message.reply({ embeds: [buildHelp(prefix)] });
  },
};
