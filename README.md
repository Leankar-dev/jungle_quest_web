<p align="center">
  <img src="assets/ui/logo.webp" alt="Jungle Quest" width="480">
</p>

**Jungle Quest — aventura por mundos** é um jogo de plataforma 3D em terceira pessoa para o navegador. Um explorador atravessa quatro mundos (floresta, deserto, gelo e vulcão) para derrotar os golems que os guardam.

**▶ Jogue em [junglequest.leankar.dev](https://junglequest.leankar.dev)** — grátis, sem cadastro, no computador ou no celular. Depois da primeira visita a um mundo, ele funciona até sem internet.

![Floresta: o explorador diante das ruínas](.github/images/forest.webp)

| Deserto                                        | Gelo                                     | Vulcão                                         |
| ---------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| ![Fase do deserto](.github/images/desert.webp) | ![Fase do gelo](.github/images/ice.webp) | ![Fase do vulcão](.github/images/volcano.webp) |

- **20 fases** em quatro mundos, cada um com três fases, uma especial e um chefe com um ponto fraco próprio.
- **60 estrelas** e 12 conquistas, salvas no próprio aparelho. Nada é enviado: não há conta, anúncio nem rastreador.
- **Para mais gente jogar:** teclas trocáveis, texto maior, menos movimento, mais corações, sem limite de tempo e jogo mais lento.

## Controles

| Ação     | Teclado e mouse              | Controle           | Toque              |
| -------- | ---------------------------- | ------------------ | ------------------ |
| Mover    | WASD, ou setas ↑ e ↓         | Analógico esquerdo | Joystick na tela   |
| Câmera   | Mouse, Q e E, ou setas ← e → | Analógico direito  | Arrastar à direita |
| Pular    | Espaço                       | A / ✕              | Botão              |
| Atacar   | Clique esquerdo ou J         | X / □              | Botão              |
| Disparar | Shift                        | RT / R2            | Joystick até o fim |
| Pausar   | Esc ou P                     | Start              | Botão              |

## Como rodar

Requer [Node.js](https://nodejs.org) 22.12 ou mais novo.

```bash
npm ci
npm run dev
```

Abra http://localhost:5173. Com `/?livre`, todas as fases já vêm abertas.

| Comando                  | O que faz                                                   |
| ------------------------ | ----------------------------------------------------------- |
| `npm run check`          | Confere tipos, estilo, camadas, fases e testes              |
| `npm run test:e2e`       | Joga no Chrome, no Firefox e no WebKit (o motor do Safari)  |
| `npm run test:e2e:ci`    | O mesmo, no contêiner do GitHub Actions (precisa do Docker) |
| `npm run levels:check`   | Confere as fases e mede os pulos                            |
| `npm run build`          | Gera a versão de publicação em `dist/`                      |
| `npm run preview`        | Abre a versão gerada em `dist/`                             |
| `npm run perf`           | Mede o desempenho em um trajeto fixo                        |
| `npm run perf:downloads` | Mede o que cada pessoa baixa                                |

Na primeira vez, `npm run test:e2e` pede os navegadores: `npx playwright install firefox webkit`. O Chrome é o já instalado no computador.

## Arquitetura

As regras do jogo não conhecem as ferramentas que o exibem. As importações sempre apontam para dentro, e o `npm run check` falha se alguém furar uma camada.

```mermaid
flowchart LR
  main["main<br/>monta tudo"] --> infrastructure & presentation
  infrastructure["infrastructure<br/>Three.js, Rapier, Howler"] --> application
  presentation["presentation<br/>telas, HUD e textos"] --> application
  application["application<br/>casos de uso e portas"] --> domain["domain<br/>regras puras"]
```

Por isso um robô consegue jogar as 20 fases em segundos, sem abrir o navegador. O que cabe em cada camada está no `README.md` das pastas de `src/`.

Feito com TypeScript, Vite, Three.js, Rapier e Howler. Todo `push` na `main` que passa nos testes é publicado sozinho pelo [GitHub Actions](.github/workflows/ci.yml).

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
| Bibliotecas do `package.json`                                                                             | A licença de cada pacote, em `licenses.txt` na versão publicada                            |

Lista completa em [assets/CREDITS.md](assets/CREDITS.md).
