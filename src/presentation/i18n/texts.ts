import { ptBR } from './pt-BR';

/** Troca cada frase exata por "um texto qualquer", mantendo as chaves e os parâmetros. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { readonly [K in keyof T]: Widen<T[K]> };

/** O que todo idioma precisa ter. Uma frase esquecida em uma tradução não compila. */
export type Texts = Widen<typeof ptBR>;

/** Idioma novo: crie o arquivo ao lado (`en.ts`, do tipo `Texts`) e acrescente-o aqui. */
const LANGUAGES: Readonly<Record<string, Texts>> = { pt: ptBR };

const language = navigator.language.split('-')[0] ?? '';

export const texts: Texts = LANGUAGES[language] ?? ptBR;
