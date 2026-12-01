# Motion Engine

Engine de motion graphics em código para Reels e vídeos curtos: cada filme é um `<canvas>` cujo quadro é uma função pura do tempo (`window.seek(t)`), renderizado quadro a quadro em H.264 nos formatos 9:16, 1:1 e 16:9.

**Stack:** JavaScript (Canvas 2D) · Node.js + Playwright (render headless) · ffmpeg · Python/librosa (detecção de batidas) · áudio sintetizado em código  
**Status:** em uso; base do [Notícias Diárias](https://github.com/fvidal7/noticias-diarias)

## Como funciona
1. `beats.py` mede a grade de batidas da música (`beats.json`).
2. `score.mjs` sintetiza uma trilha (piseiro, 128 bpm) e `sfx.mjs` os efeitos sonoros, alinhados às batidas (`cues.json`).
3. `render.mjs` abre o filme no navegador sem interface, chama `seek(t)` a cada quadro e encoda o vídeo em todos os formatos.
4. `mix.mjs` mixa música, efeitos e voz em −14 LUFS, com a música abaixando sob a voz.
5. `check.mjs` faz o controle de qualidade: folha de contato, leitura em tela de celular, emenda do loop e teste de determinismo (o mesmo quadro tem que dar o mesmo hash).

Regras do render: sem transições CSS, `setTimeout` ou `requestAnimationFrame`; ruído só com semente (mulberry32), para que qualquer quadro possa ser refeito de forma idêntica. O layout usa `stage()` de `lib/motion.js`, então o mesmo filme serve para todos os formatos.

## Rodar
```bash
npm install
python beats.py audio/track.wav beats.json
node sfx.mjs cues.json audio/sfx.wav
node render.mjs --format 9:16,1:1,16:9 --audio none
node mix.mjs --video out/film_9x16.mp4 --final out/final.mp4
```
`index.html` é um filme de exemplo de 15 s. `capture.mjs <URL>` captura cores, fontes e imagens de um site para usar como referência.

> Os filmes feitos para clientes ficam fora do repositório.
