type Attribute = string | number | boolean | undefined;
export type Child = Node | string | null;

/**
 * Cria um elemento em uma linha. Textos entram como texto, nunca como HTML: o nome de uma fase
 * não tem como virar código. `true` liga um atributo sem valor; `false` e `undefined` o omitem.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, Attribute>> = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? '' : String(value));
  }
  element.append(...children.filter((child) => child !== null));
  return element;
}

let nextId = 0;
export const uniqueId = (prefix: string): string => `${prefix}-${String(nextId++)}`;
