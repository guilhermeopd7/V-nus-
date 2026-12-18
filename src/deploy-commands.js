require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { REST, Routes, PermissionFlagsBits } = require("discord.js");

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;
const ownerGuildId = process.env.OWNER_GUILD_ID || guildId || "";

if (!token || !clientId) {
  console.error("Preencha DISCORD_TOKEN e CLIENT_ID no arquivo .env.");
  process.exit(1);
}

const publicCommands = [];
const ownerCommands = [];
const commandsPath = path.join(__dirname, "commands");

for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith(".js"))) {
  const cmd = require(path.join(commandsPath, file));
  if (!cmd?.data?.toJSON) continue;

  if (cmd.ownerOnly) {
    const json = cmd.data.toJSON();
    // Hide from regular members if registered globally as a fallback
    json.default_member_permissions = String(PermissionFlagsBits.Administrator);
    ownerCommands.push(json);
  } else {
    publicCommands.push(cmd.data.toJSON());
  }
}

const rest = new REST({ version: "10" }).setToken(token);

(async () => {
  try {
    if (ownerGuildId) {
      // Public commands globally, /dono ONLY in ownerGuildId (completely invisible in other servers!)
      console.log(`Registrando ${publicCommands.length} comandos públicos globalmente...`);
      await rest.put(Routes.applicationCommands(clientId), { body: publicCommands });

      console.log(`Registrando ${ownerCommands.length} comando(s) de dono APENAS no servidor ${ownerGuildId}...`);
      await rest.put(Routes.applicationGuildCommands(clientId, ownerGuildId), { body: ownerCommands });
    } else {
      console.log(
        `Aviso: OWNER_GUILD_ID vazio. Registrando ${publicCommands.length + ownerCommands.length} comandos globalmente (/dono restrito a Administradores + OWNER_ID).`
      );
      await rest.put(Routes.applicationCommands(clientId), { body: [...publicCommands, ...ownerCommands] });
    }
    console.log("Comandos registrados com sucesso!");
  } catch (err) {
    console.error("Erro ao registrar comandos:", err);
    process.exit(1);
  }
})();
