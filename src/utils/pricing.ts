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
