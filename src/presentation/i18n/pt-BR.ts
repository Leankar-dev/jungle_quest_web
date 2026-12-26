export const ptBR = {
  splash: {
    logoAlt: 'Jungle Quest',
    tagline: 'Aventura por mundos',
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
    help: {
      keyboard:
        'Clique para prender o mouse. WASD: andar · Shift: disparar · Espaço: pular · Clique ou J: atacar · P: pausar',
      gamepad: 'Analógicos: andar e olhar · RT: disparar · A: pular · X: atacar · Start: pausar',
    },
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
