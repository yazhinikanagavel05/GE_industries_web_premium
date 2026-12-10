export interface DiscountInfo {
  hasDiscount: boolean;
  fixedPrice: number | null;
  discountPercent: number;
}

/**
 * Computes discount metadata when a higher fixed/original price (`sale_price`)
 * is set alongside the active selling price.
 */
export function getDiscountInfo(currentPrice: number, fixedPrice?: number): DiscountInfo {
  if (!fixedPrice || fixedPrice <= currentPrice) {
    return { hasDiscount: false, fixedPrice: null, discountPercent: 0 };
  }
  const discountPercent = Math.round(((fixedPrice - currentPrice) / fixedPrice) * 100);
  return {
    hasDiscount: discountPercent > 0,
    fixedPrice,
    discountPercent,
  };
}

/**
 * Computes the dimmed fixed price from a selling price and discount percentage (1..99).
 */
export function computeFixedPrice(sellingPrice: number, discountPercent: number): number | undefined {
  if (sellingPrice <= 0 || discountPercent <= 0 || discountPercent >= 100) {
    return undefined;
  }
  return Math.round(sellingPrice / (1 - discountPercent / 100));
}

/**
 * Computes the selling price from a fixed price and discount percentage (1..99).
 */
export function computeSellingPrice(fixedPrice: number, discountPercent: number): number {
  if (fixedPrice <= 0) return 0;
  if (discountPercent <= 0) return fixedPrice;
  if (discountPercent >= 100) return 0;
  return Math.round(fixedPrice * (1 - discountPercent / 100));
}
