<p align="center">
  <img src="assets/ui/logo.webp" alt="Jungle Quest" width="480">
</p>

**Jungle Quest — aventura por mundos** é um jogo de plataforma 3D em terceira pessoa para o navegador. Um explorador atravessa quatro mundos (floresta, deserto, gelo e vulcão) para derrotar os golems que os guardam.

> 🚧 **Em desenvolvimento.** A base do projeto está pronta; o jogo ainda não é jogável.

## Como rodar

Requer [Node.js](https://nodejs.org) 22.12 ou mais novo.

```bash
npm ci
npm run dev
```

Abra http://localhost:5173.

| Comando                  | O que faz                                      |
| ------------------------ | ---------------------------------------------- |
| `npm run check`          | Confere tipos, estilo, camadas, fases e testes |
| `npm run levels:check`   | Confere as fases e mede os pulos               |
| `npm run build`          | Gera a versão de publicação em `dist/`         |
| `npm run preview`        | Abre a versão gerada em `dist/`                |
| `npm run perf`           | Mede o desempenho em um trajeto fixo           |
| `npm run perf:downloads` | Mede o que cada pessoa baixa                   |

## Tecnologias

TypeScript, Vite, Three.js, Rapier e Howler, com Clean Architecture. O que cabe em cada camada está no `README.md` das pastas de `src/`.

## Direitos autorais

**Copyright © 2026 Leankar.dev. Todos os direitos reservados.**

O código está público para consulta e para a publicação do jogo. Isso **não** o torna software livre. Sem autorização prévia e por escrito de Leankar.dev, não é permitido:

- copiar, redistribuir ou republicar o jogo ou o código, no todo ou em parte;
- criar e distribuir versões modificadas;
- vender ou usar o projeto comercialmente;
- usar o nome, o logo ou a identidade visual do Jungle Quest.

Você pode ler o código, jogar a versão oficial e compartilhar o link dela. Permanecem válidos os direitos garantidos por lei e pelos Termos de Serviço do GitHub, como visualizar e fazer fork dentro da plataforma.

### Conteúdo de terceiros

O aviso acima **não se aplica** ao material de terceiros, que segue a licença de cada autor:

| Conteúdo                                                                                                  | Licença                                                                                    |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Céus, texturas e modelos de cenário do [Poly Haven](https://polyhaven.com)                                | CC0                                                                                        |
| Personagem e animações de base do [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | [MIT](assets/models/characters/LICENSE-Rocketbox.md)                                       |
| Fontes Cinzel e Barlow                                                                                    | SIL OFL 1.1 ([Cinzel](assets/fonts/OFL-Cinzel.txt), [Barlow](assets/fonts/OFL-Barlow.txt)) |
| Bibliotecas do `package.json`                                                                             | A licença de cada pacote                                                                   |

Lista completa em [assets/CREDITS.md](assets/CREDITS.md).
