require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client, Collection, Events, GatewayIntentBits, ActivityType } = require("discord.js");
const { isMaintenance, isOwner, getStatusText } = require("./utils/config");

const token = process.env.DISCORD_TOKEN;
const PREFIX = process.env.PREFIX || "v!";

if (!token) {
  console.error("DISCORD_TOKEN não encontrado no arquivo .env.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();
client.aliases = new Collection();

const commandsPath = path.join(__dirname, "commands");
const commandFiles = fs.readdirSync(commandsPath).filter((f) => f.endsWith(".js"));

for (const file of commandFiles) {
  const cmd = require(path.join(commandsPath, file));
  if (cmd?.data?.name && typeof cmd.execute === "function") {
    client.commands.set(cmd.data.name, cmd);
    if (Array.isArray(cmd.aliases)) {
      for (const alias of cmd.aliases) {
        client.aliases.set(alias.toLowerCase(), cmd.data.name);
      }
    }
  }
}

client.once(Events.ClientReady, (readyClient) => {
  const customStatus = getStatusText();
  readyClient.user.setActivity(customStatus || `Mines & Crash | /ajuda`, { type: ActivityType.Playing });
  console.log(
    `Vênus online como ${readyClient.user.tag} | ${client.commands.size} comandos | Prefixo: ${PREFIX}`
  );
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.toLowerCase().startsWith(PREFIX.toLowerCase())) return;

  const raw = message.content.slice(PREFIX.length).trim();
  if (!raw) return;
  const parts = raw.split(/\s+/);
  const name = parts.shift().toLowerCase();

  const resolvedName = client.commands.has(name) ? name : client.aliases.get(name);
  const cmd = resolvedName ? client.commands.get(resolvedName) : null;
  if (!cmd || typeof cmd.executePrefix !== "function") return;

  if (cmd.ownerOnly && !isOwner(message.author.id)) return;
  if (isMaintenance(message.guild.id) && !isOwner(message.author.id) && resolvedName !== "dono") {
    return message.reply("🛠️ A Vênus está em manutenção neste servidor no momento. Tente novamente em breve!").catch(() => {});
  }

  try {
    await cmd.executePrefix(message, parts);
  } catch (err) {
    console.error(`[Prefix:${name}] Erro:`, err);
    await message.reply("Ocorreu um erro ao executar esse comando.").catch(() => {});
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const cmd = client.commands.get(interaction.commandName);
      if (!cmd) return;
      if (isMaintenance(interaction.guildId) && !isOwner(interaction.user.id) && interaction.commandName !== "dono") {
        return interaction.reply({
          content: "🛠️ A Vênus está em manutenção neste servidor no momento. Tente novamente em breve!",
          ephemeral: true,
        });
      }
      await cmd.execute(interaction);
      return;
    }

    if (interaction.isButton()) {
      const [prefix] = interaction.customId.split(":");
      const cmd = client.commands.get(prefix);
      if (cmd && typeof cmd.handleButton === "function") {
        await cmd.handleButton(interaction);
      }
    }
  } catch (err) {
    console.error("[InteractionCreate] Erro:", err);
    const payload = { content: "Ocorreu um erro ao processar essa ação.", ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});

client.login(token);
