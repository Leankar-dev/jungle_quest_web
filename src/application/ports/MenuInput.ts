/** O que se faz em um menu sem mouse, venha de seta, direcional ou botão. */
export type MenuDirection = 'up' | 'down' | 'left' | 'right';
export type MenuCommand = MenuDirection | 'confirm' | 'back';
