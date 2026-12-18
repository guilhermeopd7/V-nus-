# ✨ Vênus — Bot de Minigames para Discord

Bot modular em **Discord.js v14** com economia em **Fótons**, suporte a **comandos slash (`/`)** e **prefixo `v!`**.

## Comandos

| Slash | Prefixo (`v!`) | Descrição |
|---|---|---|
| `/mines` | `v!mines [bombas] [aposta]` | Campo Minado 4×5 com botões clicáveis e retirada |
| `/blackjack` | `v!bj [aposta]` | Blackjack (21) contra a mesa (Pedir, Parar, Dobrar) |
| `/velha` | `v!velha @jogador` | Jogo da Velha 3×3 com botões |
| `/saldo` | `v!saldo [@jogador]` | Consulta saldo de **Fótons** |
| `/diario` | `v!diario` | Resgata 500–1.000 **Fótons** a cada 24h |
| `/ranking` | `v!ranking` | Top 10 jogadores por **Fótons** |
| `/ajuda` | `v!ajuda` | Lista todos os comandos |

## Importante para o prefixo `v!` funcionar
No **Discord Developer Portal → sua aplicação → Bot**, ative a chave **Message Content Intent** e clique em **Save Changes**.

## Como rodar no Termux
```bash
npm install
cp .env.example .env
# Preencha DISCORD_TOKEN e CLIENT_ID no .env
npm run deploy
npm start
```

## Como hospedar na Discloud
1. Suba os arquivos deste projeto (sem `.env` e sem `node_modules`) para o repositório `guilhermeopd7/V-nus-`.
2. Acesse o painel da [Discloud](https://discloud.com/), conecte sua conta GitHub (ou suba o `.zip`) e configure as variáveis de ambiente:
   - `DISCORD_TOKEN`
   - `CLIENT_ID` (`1575211355840061491`)
   - `PREFIX` (`v!`)
3. O arquivo `discloud.config` já está incluído com `MAIN=src/index.js`, `RAM=256` e `AUTORESTART=true`.
