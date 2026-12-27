import { type AssetUrl } from '@presentation/AssetUrl';
import { h } from '@presentation/components/dom';
import { type ModalOptions } from '@presentation/components/ModalWindow';
import { texts } from '@presentation/i18n/texts';

/** Conforme assets/CREDITS.md. Os avisos de licença precisam continuar acessíveis. */
export function creditsWindow(assetUrl: AssetUrl): ModalOptions {
  const { credits } = texts;
  const link = (href: string, text: string) =>
    h('a', { href, target: '_blank', rel: 'noopener' }, text);
  return {
    title: credits.title,
    wide: true,
    content: [
      h('h3', {}, credits.author),
      h('p', {}, credits.authorName),
      h('h3', {}, credits.assets),
      h(
        'ul',
        { class: 'credits' },
        ...credits.items.map(({ name, url, use, license, licenseFile }) =>
          h(
            'li',
            {},
            link(url, name),
            h('p', {}, use),
            licenseFile === null
              ? h('p', {}, credits.licenseOf(name, license))
              : h('p', {}, link(assetUrl(licenseFile), credits.licenseOf(name, license))),
          ),
        ),
      ),
      h('p', {}, link(assetUrl('licenses.txt'), credits.libraries)),
      h('p', {}, credits.own),
      h('p', {}, credits.copyright),
    ],
  };
}
