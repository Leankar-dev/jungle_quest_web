import { ptBR } from '@presentation/i18n/pt-BR';

/** Mostra o logo e só termina quando ele estiver pronto; rejeita se a imagem falhar. */
export async function showSplashScreen(root: HTMLElement, logoUrl: string): Promise<void> {
  const logo = document.createElement('img');
  logo.className = 'splash__logo';
  logo.src = logoUrl;
  logo.alt = ptBR.splash.logoAlt;
  // Dimensões reais do arquivo: o navegador reserva o espaço e a tela não "pula" ao carregar.
  logo.width = 1200;
  logo.height = 480;

  const title = document.createElement('h1');
  title.className = 'splash__title';
  title.append(logo);

  const tagline = document.createElement('p');
  tagline.className = 'splash__tagline';
  tagline.textContent = ptBR.splash.tagline;

  const screen = document.createElement('main');
  screen.className = 'screen';
  screen.append(title, tagline);
  root.replaceChildren(screen);

  await logo.decode();
}
