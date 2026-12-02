# Snake clássico

Snake no estilo dos celulares de teclas dos anos 2000, em HTML, CSS e JavaScript puros.

**Jogar:** https://breno-mourao.github.io/snake-classico/

- 5 modos: Clássico, Labirinto, Acelerando, Cronômetro e Portais
- Bordas com ou sem paredes, 6 temas de tela e recorde por modo
- Teclado, toque ou deslize; vibração nas teclas em celulares Android

## Controles

| Ação | Teclado | Celular |
| --- | --- | --- |
| Mover | Setas ou `W A S D` | Teclas `2 4 6 8` ou deslize na tela |
| Pausar | `Espaço` ou `Enter` | `5` ou Pausa |
| Continuar | `Enter` e uma direção | Toque na tela e uma direção |
| Menu | `Esc` | `*` ou Menu |
| Tela cheia | `F` | Botão no canto do aparelho |

## Desenvolvimento

Requer [Node.js](https://nodejs.org) 22 ou mais novo. Não há dependências para instalar.

```bash
npm run dev       # servidor local em http://127.0.0.1:8000
npm test          # testes
npm run build     # gera dist/index.html (arquivo único e minificado)
```

Cada push na `main` roda os testes e publica o jogo no GitHub Pages.

## Créditos

Paleta do tema "Original": Nokia 3310 Jam (itch.io). Fontes VT323 e Rubik (Google Fonts).
