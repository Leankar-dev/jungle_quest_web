export interface RandomSource {
  /** Número de 0 (incluído) a 1 (não incluído). */
  next(): number;
}
