# Baixaí: baixador de vídeos para iPhone

Copie o link de um vídeo, cole no Baixaí, escolha a qualidade e salve direto no
app **Fotos**. Funciona com YouTube, X/Twitter, TikTok (sem marca d'água),
Instagram, Facebook, Reddit, Twitch, Vimeo e [mais de mil sites][sites]. Por
baixo, quem baixa é o [yt-dlp] e quem converte é o ffmpeg.

<p align="center">
  <img src="docs/inicio.png" width="240" alt="Tela inicial">
  <img src="docs/resultado.png" width="240" alt="Escolha de qualidade">
  <img src="docs/pronto.png" width="240" alt="Download concluído">
</p>

## Como funciona

A Apple não deixa instalar no iPhone um app que fique fora da App Store, e
nenhum app de baixar vídeo é aceito lá. Por isso o Baixaí tem duas partes:

| Parte | Onde roda | O que faz |
|---|---|---|
| **Servidor** | no seu computador (Windows, Mac ou Linux) | baixa o vídeo, junta áudio e vídeo e converte para um formato que o iPhone aceita |
| **App** | no iPhone, pelo Safari, com ícone na Tela de Início | onde você cola o link, escolhe a qualidade e salva no Fotos |

O computador precisa estar ligado e com o Baixaí aberto quando você for baixar.

## 1. Instalar no computador (uma vez só)

1. Instale o **Python 3.10 ou mais novo**: <https://www.python.org/downloads/>.
   No Windows, marque a opção **"Add python.exe to PATH"** no instalador.
2. Baixe esta pasta `baixai` (no GitHub: **Code → Download ZIP**, depois descompacte).
3. Abra o Baixaí:
   - **Windows:** dê dois cliques em `iniciar.bat`.
   - **Mac:** dê dois cliques em `iniciar.command`. Se o Mac bloquear, clique com
     o botão direito → **Abrir**.
   - **Linux:** rode `./iniciar.sh`.

Na primeira vez ele instala tudo sozinho (yt-dlp, ffmpeg, etc.), o que leva
alguns minutos. Depois aparecem na tela um **link HTTPS**, uma **senha** e um
**QR code**.

## 2. Instalar no iPhone

1. Aponte a câmera do iPhone para o **QR code** que apareceu no computador e
   abra o link no Safari. A senha já entra junto.
2. No Safari, toque em **Compartilhar** (⬆︎) e depois em **Adicionar à Tela de Início**.

Pronto: o Baixaí aparece como um app, com ícone próprio, e abre em tela cheia.

## 3. Usar

1. No YouTube, TikTok, X, Instagram ou outro app, toque em **Compartilhar → Copiar link**.
2. Abra o Baixaí e toque em **Colar**.
3. Escolha a qualidade (1080p, 4K, só áudio…) e toque em **Baixar**.
4. Quando terminar, toque em **Salvar no Fotos** e depois em **Salvar Vídeo**.

Outras coisas que o app faz:

- **Sem marca d'água no TikTok:** ele pega a versão original, sem marca.
- **Compatível com iPhone** (ligado por padrão): entrega MP4 H.264/AAC, que o
  Fotos aceita. Vídeos 4K do YouTube vêm em VP9/AV1, que o iPhone não salva;
  nesse caso o servidor converte, e por isso essas qualidades aparecem marcadas
  como **CONVERTE** (levam mais tempo).
- **Posts com vários vídeos** (X, Instagram): você escolhe qual baixar.
- **Recentes:** guarda os últimos links para baixar de novo.
- Vídeos acima de ~450 MB vão por **Salvar em Arquivos**. Depois, no app
  Arquivos: Compartilhar → Salvar Vídeo.

## Sobre o link HTTPS e a senha

Para o botão **Colar** e o **Salvar no Fotos** funcionarem, o iPhone exige
HTTPS. O Baixaí cria esse link sozinho, com um túnel gratuito da Cloudflare
(`*.trycloudflare.com`). Com ele, o app funciona também **fora de casa, no 4G**.

- O link **muda toda vez** que você abre o Baixaí no computador. Escaneie o QR
  code de novo e, se quiser, recrie o ícone na Tela de Início.
- Como o link é público, o servidor **sempre pede senha**. Ela é gerada na
  primeira vez, fica salva no arquivo `.senha` e não muda depois. Para escolher
  a sua, apague o `.senha` e defina a variável `BAIXAI_PASSWORD`.
- Para usar só no Wi-Fi de casa, sem túnel: `iniciar.bat --local` (ou
  `./iniciar.sh --local`). Nesse modo o app funciona, mas o vídeo vai para
  **Arquivos** em vez de direto para o Fotos.

## YouTube

O YouTube bloqueia servidores na nuvem ("Sign in to confirm you're not a bot").
**No computador de casa isso costuma não acontecer.** Se acontecer:

1. Exporte os cookies do YouTube do seu navegador para um arquivo `cookies.txt`
   (por exemplo, com a extensão "Get cookies.txt LOCALLY").
2. Coloque o arquivo na pasta `baixai` e defina `BAIXAI_COOKIES_FILE=cookies.txt`.

Quando um site muda e para de funcionar, basta fechar e abrir o Baixaí de novo:
o `iniciar` atualiza o yt-dlp a cada vez que roda.

## Erro 403 (Forbidden)

Quando um site recusa o download, o servidor tenta mais duas vezes, de jeitos
diferentes: só IPv4, uma conexão por vez, informando a página de origem e se
passando por um navegador de verdade. Esse disfarce vem do pacote
`curl-cffi`, instalado pelo `iniciar`. No YouTube, ele troca o cliente do
player. Se ainda assim der 403, feche e abra o Baixaí, que atualiza o yt-dlp,
ou configure cookies (veja acima).

## Configurações (variáveis de ambiente)

| Variável | Padrão | Para que serve |
|---|---|---|
| `BAIXAI_PASSWORD` | gerada (com túnel) / nenhuma (`--local`) | senha do servidor |
| `BAIXAI_TUNNEL` | `1` | `0` desliga o túnel HTTPS |
| `PORT` | `8000` | porta do servidor (ou `--porta 9000`) |
| `BAIXAI_COOKIES_FILE` | nenhum | arquivo de cookies para sites que pedem login |
| `BAIXAI_MAX_CONCURRENT` | `2` | quantos downloads rodam ao mesmo tempo |
| `BAIXAI_MAX_FILESIZE_MB` | `0` (sem limite) | tamanho máximo por arquivo |
| `BAIXAI_JOB_TTL` | `3600` | segundos até apagar o arquivo baixado do servidor |
| `BAIXAI_DATA_DIR` | pasta temporária | onde os arquivos ficam enquanto você salva |

## Hospedar na nuvem (opcional)

Tem um `Dockerfile` pronto, que serve para Render, Railway, Fly.io, uma VPS etc.:

```bash
docker build -t baixai .
docker run -p 8000:8000 -e BAIXAI_PASSWORD=sua-senha baixai
```

Na nuvem, coloque o serviço atrás de HTTPS, que essas plataformas já dão, e
**sempre** defina uma senha. Lembre que o YouTube costuma bloquear servidores de
nuvem; os outros sites geralmente funcionam.

## Estrutura

```
baixai/
├── run.py              # inicia servidor + túnel + QR code
├── server/
│   ├── app.py          # API (FastAPI) e entrega do app web
│   └── downloader.py   # yt-dlp, escolha de formato, conversão p/ iPhone, limpeza
├── web/                # o app (PWA): HTML, CSS, JS, ícones, service worker
├── iniciar.bat / iniciar.command / iniciar.sh
└── Dockerfile
```

API, caso queira integrar com outra coisa: `POST /api/analyze {url}`,
`POST /api/jobs {url, quality, ios_compat, item}`, `GET /api/jobs/{id}`,
`GET /api/jobs/{id}/file`, `DELETE /api/jobs/{id}`. A senha vai no cabeçalho
`X-Baixai-Key` ou em `?key=`.

## Uso responsável

Baixe só o que você tem direito de guardar: seus próprios vídeos, conteúdo
liberado ou cópias para uso pessoal onde a lei permite. Respeite os direitos
autorais e os termos de uso de cada site.

[yt-dlp]: https://github.com/yt-dlp/yt-dlp
[sites]: https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md
