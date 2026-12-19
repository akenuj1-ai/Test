# Baixaí para Android

App de verdade (APK) que baixa vídeos de YouTube, X/Twitter, TikTok (sem marca
d'água), Instagram, Facebook, Reddit, Twitch, Vimeo e [mais de mil sites][sites].
**Tudo roda no celular**: o [yt-dlp], o Python, o ffmpeg e o QuickJS (motor
JavaScript que o YouTube exige) vão dentro do app, sem servidor e sem computador.

<p align="center">
  <img src="docs/inicio.png" width="240" alt="Tela inicial">
  <img src="docs/resultado.png" width="240" alt="Escolha de qualidade">
  <img src="docs/downloads.png" width="240" alt="Downloads">
</p>

## Instalar

1. Baixe o APK no celular:
   - **`Baixai-1.0.0-arm64-v8a.apk`**: quase todos os celulares de 2017 para cá.
   - `Baixai-1.0.0-armeabi-v7a.apk`: só para celulares bem antigos ou muito baratos.
2. Abra o arquivo. O Android vai pedir para **permitir instalar apps desta fonte**:
   permita e toque em **Instalar**.
3. Se aparecer o aviso do Play Protect ("app desconhecido"), toque em **Mais
   detalhes → Instalar assim mesmo**. Esse aviso aparece com todo app instalado
   fora da Play Store.

Requer Android 8 ou mais novo.

## Usar

- **Do jeito mais rápido:** no YouTube, TikTok, X ou Instagram, toque em
  **Compartilhar → Baixaí**. O app abre já com o vídeo.
- Ou copie o link, abra o Baixaí e toque em **Colar**.

Depois escolha a qualidade (de 360p a 4K, ou **Áudio**) e toque em **Baixar**.
Dá para sair do app: o progresso fica na notificação. Os arquivos vão para:

- vídeos: **Filmes/Baixaí**, que aparece na Galeria;
- áudios: **Música/Baixaí**.

Na lista de downloads, toque no item para assistir e no ícone ao lado para
compartilhar (WhatsApp, Telegram…).

**Máxima compatibilidade** (ligado por padrão): na mesma resolução, prefere
MP4 H.264 + AAC, que abre em qualquer app. Desligado, ele pega o codec mais
eficiente (VP9/AV1/HEVC), com arquivo menor e a mesma qualidade, mas que alguns
apps não abrem.

## Erro 403 (Forbidden)

É o site recusando o pedido. Quando isso acontece, o app tenta sozinho mais
duas vezes, cada vez de um jeito diferente:

1. Só IPv4, uma conexão por vez, pedaços menores e informando a página de
   origem (Referer). No YouTube, troca o "cliente" do player (TV, celular, Safari).
2. Atualiza o motor, se a última atualização tiver mais de 1 hora, e repete
   como navegador de celular. No YouTube, usa outro grupo de clientes.

Se mesmo assim der 403, o vídeo provavelmente exige login, é bloqueado no
seu país ou o site mudou há pouco e o yt-dlp ainda não acompanhou.

## Quando um site para de funcionar

Os sites mudam o tempo todo, e o yt-dlp acompanha. O app **atualiza o motor
sozinho uma vez por dia**. Para atualizar na hora: ⚙️ → **Atualizar motor agora**.

## Compilar

Precisa de JDK 17+ e do Android SDK (platform 35).

```bash
./gradlew testDebugUnitTest   # testes + capturas de tela em app/build/screenshots
./gradlew assembleRelease     # APKs em app/build/outputs/apk/release/
```

O GitHub Actions (`.github/workflows/baixai-android.yml`) roda o mesmo processo
a cada push nesta pasta e deixa os APKs para baixar na aba **Actions**, no
artefato `baixai-apk`.

**Assinatura:** os APKs são assinados com `app/baixai.keystore` (senha
`baixai`), que fica no repositório de propósito. Assim, toda compilação sai com
a mesma assinatura e a versão nova instala por cima da antiga sem perder o
histórico. Se for distribuir para muita gente, gere uma chave própria e guarde
fora do repositório.

## Como é feito

| Arquivo | O que faz |
|---|---|
| `Engine.kt` | inicia o yt-dlp/ffmpeg, lê as qualidades disponíveis, monta o comando de download, traduz os erros |
| `Downloads.kt` | fila de downloads (2 ao mesmo tempo), progresso, cópia para a Galeria, histórico |
| `DownloadService.kt` | serviço em primeiro plano + notificações, para continuar com a tela apagada |
| `ui/MainScreen.kt` | a interface (Jetpack Compose) |
| `src/test/` | testes com saídas reais do yt-dlp + capturas de tela (Robolectric/Roborazzi) |

O motor vem da biblioteca [youtubedl-android].

## Uso responsável

Baixe só o que você tem direito de guardar. Respeite os direitos autorais e os
termos de uso de cada site.

[yt-dlp]: https://github.com/yt-dlp/yt-dlp
[sites]: https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md
[youtubedl-android]: https://github.com/JunkFood02/youtubedl-android
