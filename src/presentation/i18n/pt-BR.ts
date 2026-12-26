export const ptBR = {
  splash: {
    logoAlt: 'Jungle Quest',
    tagline: 'Aventura por mundos',
    play: 'Jogar',
  },
  startupError: {
    title: 'Não foi possível abrir o jogo',
    message: 'Verifique sua conexão e tente de novo. Se continuar, atualize o navegador.',
    retry: 'Tentar de novo',
  },
  loading: {
    title: 'Carregando',
    preparing: 'Preparando a cena…',
  },
  loadError: {
    title: 'Não foi possível carregar a fase',
    message: 'Um dos arquivos não chegou. Verifique sua conexão e tente de novo.',
    retry: 'Tentar de novo',
  },
  controls: {
    keyboard:
      'Clique para prender o mouse. WASD: andar · Shift: disparar · Espaço: pular · Clique ou J: atacar · P: pausar',
    gamepad: 'Analógicos: andar e olhar · RT: disparar · A: pular · X: atacar · Start: pausar',
  },
  levels: {
    title: 'Escolha a fase',
    locked: 'Conclua a fase anterior para abrir',
    stars: (count: number) => `${String(count)} de 3 estrelas`,
    invalidTitle: 'Esta fase tem um erro',
  },
  objective: {
    reach_portal: 'Chegue ao portal',
    collect_keys: (keys: number, required: number) =>
      keys < required
        ? `Encontre as chaves: ${String(keys)} de ${String(required)}`
        : 'O portal abriu! Entre nele',
    defeat_enemies: (defeated: number, required: number) =>
      `Derrote os rastejantes: ${String(defeated)} de ${String(required)}`,
    survive: 'Resista até o tempo acabar',
    open_chest: 'Abra o baú',
    defeat_boss: 'Derrote o chefe',
  },
  hud: {
    label: 'Situação da partida',
    hearts: (count: number) => `Corações: ${String(count)}`,
    lives: (count: number) => `Vidas: ${String(count)}`,
    fragments: (count: number, total: number) => `Fragmentos: ${String(count)} de ${String(total)}`,
    time: 'Tempo',
  },
  pause: {
    title: 'Pausa',
    resume: 'Continuar',
    leave: 'Sair para as fases',
  },
  result: {
    title: 'Fase concluída!',
    won: (text: string) => `★ ${text}`,
    missed: (text: string) => `☆ ${text}`,
    completion: 'Conclusão: objetivo cumprido',
    exploration: (fragments: number, total: number) =>
      `Exploração: ${String(fragments)} de ${String(total)} fragmentos`,
    mastery: (time: string, target: string) => `Maestria: ${time} (meta: ${target})`,
    next: 'Próxima fase',
    again: 'Jogar de novo',
    levels: 'Ver as fases',
  },
  gameOver: {
    title: 'Fim de jogo',
    message: 'Suas vidas acabaram, mas as estrelas já ganhas continuam com você.',
    retry: 'Tentar de novo',
  },
  dev: {
    title: 'Painel de desenvolvimento',
    stats: {
      fps: 'FPS',
      drawCalls: 'Draw calls',
      triangles: 'Triângulos',
      geometries: 'Geometrias',
      textures: 'Texturas',
      programs: 'Shaders',
    },
    quality: 'Qualidade',
    qualities: { low: 'Baixa', medium: 'Média', high: 'Alta' },
    features: { occlusion: 'Oclusão', fog: 'Névoa', skyLight: 'Luz do HDRI' },
    reload: 'Trocar de cena',
  },
  playerDemo: {
    paused: 'Pausado. Clique na cena ou aperte P / Start para continuar.',
    tuning: {
      title: 'Ajustes ao vivo',
      reset: 'Voltar ao padrão',
      runSpeed: 'Correr (m/s)',
      sprintSpeed: 'Disparar (m/s)',
      jumpHeight: 'Altura do pulo (m)',
      gravity: 'Gravidade (m/s²)',
      fallGravityScale: 'Peso na queda (×)',
      coyoteSeconds: 'Coyote time (s)',
      jumpBufferSeconds: 'Memória do pulo (s)',
      groundAcceleration: 'Aceleração no chão',
      airAcceleration: 'Aceleração no ar',
      turnRate: 'Rapidez do giro',
      distance: 'Distância da câmera (m)',
      height: 'Altura da câmera (m)',
      followRate: 'Rapidez da câmera',
      sensitivity: 'Sensibilidade (×)',
      invertY: 'Inverter eixo vertical',
    },
    actions: {
      hurt: 'Dano',
      die: 'Morte',
      celebrate: 'Vitória',
      respawn: 'Renascer',
    },
    signs: {
      ramp: 'Rampa',
      gap: 'Vão',
      climb: 'Subida',
      platform: 'Plataforma móvel',
      camera: 'Câmera na parede',
    },
  },
  notice: {
    close: 'Entendi',
  },
  save: {
    corrupted:
      'Não conseguimos ler seu progresso, então o jogo recomeçou do zero. Guardamos uma cópia dos dados antigos.',
    memory:
      'Não foi possível abrir o salvamento neste navegador. Você pode jogar, mas o progresso desta visita some ao fechar a página.',
    failed:
      'Não foi possível salvar seu progresso agora. Tentaremos de novo no fim da próxima fase.',
  },
} as const;
