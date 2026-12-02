# Snake clássico

Snake no estilo dos celulares de teclas dos anos 2000, feito com HTML, CSS e
JavaScript puros. A página é o próprio aparelho: tela de LCD monocromática,
teclado numérico, estática na tela e bipes de onda quadrada.

- **5 modos:** Clássico, Labirinto (3 mapas), Acelerando, Cronômetro e Portais
- **Bordas:** com paredes ou sem paredes (atravessa para o outro lado)
- **6 temas** de LCD e carcaça, efeito de estática opcional
- **Controles:** setas, WASD, teclado numérico, teclas do aparelho ou deslize na tela
- **Recorde por modo**, salvo no navegador
- Funciona em celular (em pé ou deitado), tablet e computador, com tela cheia

## Como jogar

| Ação | Teclado | Aparelho / toque |
| --- | --- | --- |
| Mover | Setas, `W A S D` ou `8 4 6 2` do teclado numérico | Teclas `2 4 6 8` ou deslize na tela |
| Pausar | `Espaço`, `Enter` ou `P` | `5`, OK ou Pausa |
| Continuar | `Enter` e depois uma direção | Toque na tela e depois uma direção |
| Menu | `Esc` (1º pausa, 2º abre o menu) | `*` ou Menu |
| Tela cheia | `F` | Botão no canto do aparelho |

No menu, `2`/`8` (ou ↑/↓) escolhem a opção, `4`/`6` (ou ←/→) mudam o valor e
`5` (ou Enter) confirma.

## Desenvolvimento

Requer apenas [Node.js](https://nodejs.org) 20 ou mais novo. **Não há
dependências** para instalar.

```bash
npm run dev       # servidor local com o código-fonte → http://127.0.0.1:8000
npm test          # testes unitários (node --test)
npm run build     # gera dist/index.html (arquivo único, minificado)
npm run preview   # gera o build e serve dist/
```

Os módulos ES não carregam abrindo o `index.html` direto do disco
(`file://`); use `npm run dev`. Já o `dist/index.html` é autossuficiente e
abre em qualquer lugar.

### Estrutura

```text
index.html          marcação da página (aparelho + tutorial)
css/styles.css      estilos (mobile first, temas por variáveis CSS)
js/
  main.js           ponto de entrada: cria as peças e liga uma à outra
  config.js         constantes, temas, modos, teclas e estados
  settings.js       preferências e recordes (localStorage)
  board.js          grade, mapas do Labirinto, largada, casas livres
  snake.js          a cobra como buffer circular
  game.js           regras, máquina de estados e laço de animação
  renderer.js       desenho no canvas
  hud.js            placar, menus, tema e teclado (DOM)
  menu.js           menu e ajuda
  controller.js     o que cada tecla faz em cada estado
  input.js          teclado físico, teclado do aparelho e deslize
  sound.js          bipes (Web Audio)
  fullscreen.js     tela cheia
  effects.js        estática em rajadas
scripts/
  build.js          build de produção sem dependências
  serve.js          servidor estático local
tests/              testes unitários da lógica do jogo
```

### Arquitetura

O `Game` concentra as regras e a máquina de estados
(`menu → play ⇄ pause → ready → play → dying → over`). Ele não conhece o DOM:
recebe por injeção o `Renderer` (canvas), o `Hud` (DOM) e os sons. Por isso
as regras são testadas no Node com dublês (`tests/helpers.js`).

### Desempenho

- **Sem alocação durante a partida:** a cobra é um buffer circular em
  `Int32Array`; ocupação e blocos são `Uint8Array`. Andar, crescer e checar
  colisão são O(1).
- **Canvas barato:** escala inteira (pixels nítidos), moldura e blocos
  pré-desenhados numa camada fora da tela, e todos os sprites num único
  `fill()` por quadro.
- **Redesenho sob demanda:** cada quadro tem uma assinatura numérica do que
  está visível; se não mudou, nada é desenhado. O laço de animação para nos
  menus.
- **DOM mínimo:** o placar só é escrito quando o texto muda; navegar no menu
  só troca uma classe.
- **Efeitos no compositor:** o ruído da tela anima só `transform`; a faixa
  de estática só anima durante as rajadas.
- **Produção em um arquivo:** `npm run build` embute CSS e JS minificados no
  HTML (18 KB com gzip), uma única requisição além das fontes.

## Publicação

### GitHub Pages

O workflow `.github/workflows/pages.yml` roda os testes e o build em todo
push e pull request, e publica `dist/` no GitHub Pages a cada push na `main`.

1. Crie o repositório no GitHub e envie o código:

   ```bash
   git remote add origin https://github.com/<usuario>/<repositorio>.git
   git push -u origin main
   ```

2. No GitHub: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.

O jogo fica em `https://<usuario>.github.io/<repositorio>/`.

### Artifact (claude.ai)

`npm run build` também gera `dist/artifact.html`: o mesmo jogo sem as tags
`<html>`, `<head>` e `<body>`, que o claude.ai acrescenta ao publicar.

### Qualquer host estático

Basta enviar `dist/index.html` (Netlify, Vercel, Cloudflare Pages, S3...).

## Créditos

A paleta do tema "Original" vem da Nokia 3310 Jam (itch.io). Fontes VT323 e
Rubik pelo Google Fonts.
