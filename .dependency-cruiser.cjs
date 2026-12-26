const layer = (name, from, to) => ({
  name,
  severity: 'error',
  from: { path: from },
  to: { path: to },
});

module.exports = {
  forbidden: [
    { name: 'sem-ciclos', severity: 'error', from: {}, to: { circular: true } },
    layer(
      'dominio-puro',
      '^src/domain',
      '^(src/(application|infrastructure|presentation|main)|node_modules)',
    ),
    layer(
      'aplicacao-so-ve-dominio',
      '^src/application',
      '^(src/(infrastructure|presentation|main)|node_modules)',
    ),
    layer('infra-nao-ve-apresentacao', '^src/infrastructure', '^src/(presentation|main)'),
    layer('apresentacao-nao-ve-infra', '^src/presentation', '^src/(infrastructure|main)'),
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
  },
};
