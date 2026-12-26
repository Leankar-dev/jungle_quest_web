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
