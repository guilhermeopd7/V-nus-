require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { REST, Routes } = require("discord.js");

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;

if (!token || !clientId) {
  console.error("Preencha DISCORD_TOKEN e CLIENT_ID no arquivo .env antes de registrar os comandos.");
  process.exit(1);
}

const commandsPath = path.join(__dirname, "commands");
const commandFiles = fs.readdirSync(commandsPath).filter((f) => f.endsWith(".js"));
const commands = commandFiles.map((file) => require(path.join(commandsPath, file)).data.toJSON());

const rest = new REST({ version: "10" }).setToken(token);

(async () => {
  try {
    console.log(`Registrando ${commands.length} comando(s) slash da Vênus...`);
    if (guildId) {
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
      console.log(`Comandos registrados no servidor (${guildId})!`);
    } else {
      await rest.put(Routes.applicationCommands(clientId), { body: commands });
      console.log("Comandos registrados globalmente!");
    }
  } catch (err) {
    console.error("Erro ao registrar comandos:", err);
    process.exit(1);
  }
})();
