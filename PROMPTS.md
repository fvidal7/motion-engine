# Modelos de prompt

Copie o modelo, preencha os colchetes e apague o que não se aplica.

- **Peças rápidas** (clipe, comercial): use os modelos abaixo.
- **Produções grandes**, com várias sessões, subagentes e animatic: use [prompts/production-brief.md](prompts/production-brief.md).
- **Comercial a partir do site da loja:** mande `/store-brief https://loja.com.br`. A skill captura o site, preenche o briefing de comercial em `docs/brief.md` e pergunta só o que falta.
Coloque os arquivos em `assets/` antes de pedir. Cada filme fica numa pasta própria: `films/<nome>/index.html`.

## Regras que valem para todo pedido

- **Formato e duração:** 9:16 (Reels/TikTok/Shorts), 4:5 (feed) ou 16:9 (YouTube), com a duração exata.
- **Texto exato:** cole as frases como devem aparecer, com acentos.
- **Arquivos:** logo em SVG ou PNG transparente, fontes em `.ttf` ou `.woff2`, áudio em `.wav` e fotos recortadas.
- **Cores em hex:** uma cor de destaque, mais a cor de fundo e a de texto.
- **Estrutura com tempos:** uma linha por cena. Se não souber, peça que eu proponha antes.
- **Referência:** uma referência e uma proibição ("não quero…").
- **Aprovação em etapas:** primeiro a folha de contato, depois o render final.

---

## Clipe de música

```text
Clipe para a faixa audio/track.wav (é minha / tenho os direitos).
Formato: 9:16, 1080×1920, 60 fps. Duração: a faixa inteira (2:48) | ou só o trecho 0:45–1:15.
Tipo: lyric video | visualizador abstrato | narrativo com ilustração.

Clima: [ex.: noturno, melancólico, que explode no refrão]
Cores: fundo #0E0E10, texto #F2EFE8, destaque #FF4D2E. Fonte: assets/fonts/Display.ttf

Seções (aproximadas, ajuste pelo beats.json):
- 0:00–0:15 intro: só textura e o nome da música
- 0:15–0:45 verso: letra palavra por palavra, câmera lenta
- 0:45–1:05 refrão: cortes a cada batida, cor de destaque domina
- ...

Letra com tempos (se for lyric video):
0:16.2 "primeira linha"
0:19.8 "segunda linha"

Referência de estilo (opcional, ver seção abaixo):
Link: https://... | ou arquivo: refs/clipe.mp4 — trechos que importam: 0:30–0:50
Copiar: [ex.: tipografia gigante cortada pela borda, cortes secos no bumbo, paleta de 2 cores]
NÃO copiar: [ex.: as fotos do artista, o logo da gravadora]

Não quero: partículas genéricas, fade em tudo.
Primeiro analise a faixa (beats.json + seções) e a referência, me mostre a estrutura
proposta e a folha de contato. Render final só depois que eu aprovar.
```

**Dicas:**
- **Tempos da letra:** a librosa acha batidas e mudanças de energia, mas não transcreve a letra. Mande os tempos para um lyric video preciso.
- **Faixas longas:** peça antes uma prévia rápida (`--sub 1 --fps 30`). Com motion blur, cada 15 s levam uns 4 minutos de render.

### Copiando o estilo de um clipe existente

- **Mande o link ou o arquivo.** Com um link, eu baixo o vídeo com o `yt-dlp` para `refs/`. Com um arquivo, coloque-o você mesmo em `refs/`. Nos dois casos, extraio os frames, detecto os cortes e meço quantos cortes caem em cada batida.
- **Se o download falhar** (vídeo privado, login exigido ou site bloqueado), mande o arquivo ou prints em `refs/*.png`, 5 a 10 deles, de momentos diferentes.
- **Uso:** a referência serve só para análise de estilo. Baixe apenas vídeos que você tenha direito de baixar.
- **Diga o que copiar**, porque "copia o estilo" é vago. Pode ser a tipografia, o ritmo dos cortes, a paleta, os movimentos de câmera, as transições ou a textura (grão, VHS, papel).
- **Copio a linguagem visual, não o conteúdo:** não reproduzo personagens, fotos, logos ou artes do clipe original.
- **Se o original foi filmado**, eu traduzo a linguagem dele para motion graphics. Não consigo recriar a filmagem.

---

## Comercial de loja

```text
Comercial para [Nome da loja], [segmento: padaria, ótica, pet shop...].
Formato: 9:16 para Reels/Stories, 15 s. (Opcional: versão 4:5 para o feed.)
Objetivo: [divulgar promoção | inaugurar | lembrar a marca]. Público: [ex.: moradores do bairro, 25–45].

Oferta (texto exato):
- Título: "Pão de queijo em dobro"
- Detalhe: "Toda terça, das 7h às 10h"
- Preço: "R$ 12,90 o kg" — validade: "até 30/11"
- CTA: "Peça pelo WhatsApp (11) 99999-9999" | "@nomedaloja"
- Endereço: "Rua X, 123 – Bairro"
- Texto legal (se houver): "Imagens ilustrativas. Enquanto durarem os estoques."

Marca: assets/logo.svg, cores #1F3A2E e #F4B942, fonte assets/fonts/Marca.ttf
Produtos: assets/produtos/*.png (fundo transparente)
Tom: [acolhedor e de bairro | premium | divertido]
Som: sintetize uma trilha [leve, acústica, 100 bpm] | use audio/voice.wav como locução.

Estrutura:
0–2 s gancho (produto entrando com força, sem logo ainda)
2–9 s oferta e preço
9–13 s prova (fachada / avaliação / "desde 1998")
13–15 s logo + CTA, segurar 2 s legível

Deixe o texto fora das áreas cobertas pela interface do Reels (topo e base).
Mostre a folha de contato antes do render final.
```

**Dicas:**
- **Tempo de leitura:** preço e CTA precisam ficar pelo menos 2 s na tela.
- **Gancho:** o gancho não deve ser o logo.
- **Variações:** peça várias de uma vez ("faça 3 ganchos diferentes"). É barato, porque as cenas são reutilizáveis.

---

## Ajustes depois da primeira versão

- **Seja específico:** aponte o tempo ou o quadro e diga o que mudar. Por exemplo: "No quadro 6 da folha, o preço está pequeno: dobre o tamanho e segure até 9 s."
- **Refazer o ciclo:** depois de mudanças, peça **"refaz o loop"** (folha de contato → notas → correções).
- **Pedidos importantes:** suba o effort para xhigh ou max no seletor de modelo.
