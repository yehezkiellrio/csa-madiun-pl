import Decimal from 'decimal.js'
import type { ProductWithTiers } from './types'

const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
})
const money = (value: Decimal) => {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  if (rounded.times(100).gt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount exceeds safe precision')
  return rounded.toNumber()
}
function amount(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Expected a nonnegative amount')
  return new Decimal(value)
}
const rate = /^ *([0-9]{1,3}(?:[.,][0-9]{1,4})?) *%? *$/
function discounted(base: Decimal, formula: string | null) {
  if (formula === null || formula.trim() === '') return base
  if (formula.length > 128) throw new RangeError('Discount formula is too long')
  return formula.split('+').reduce((price, part) => {
    const token = rate.exec(part)
    if (!token) throw new RangeError('Invalid discount component')
    const percent = new Decimal(token[1].replace(',', '.'))
    if (percent.gt(100)) throw new RangeError('Discount exceeds 100%')
    return price.times(new Decimal(1).minus(percent.div(100)))
  }, base)
}
export function applyCascadingDiscount(basePrice: number, formula: string | null): number {
  return money(discounted(amount(basePrice), formula))
}

/** Quote per base unit under the displayed promo terms. Never infers tier or order eligibility. */
export function getEffectiveProductPricing(product: ProductWithTiers, referenceDate = new Date()) {
  const today = calendar.format(referenceDate)
  const base = amount(product.base_pricelist)
  const regular = discounted(base, product.reg_discount_formula)
  const hasPromo = product.promo_price !== null || !!product.promo_discount_formula ||
    !!product.promo_bonus_text || !!product.promo_min_qty || product.data_status === 'Promo Aktif'
  const expired = product.promo_valid_until !== null && product.promo_valid_until < today
  const promoActive = product.is_active && hasPromo && !expired
  let promo: Decimal | null = null
  if (promoActive && product.promo_price !== null) promo = amount(product.promo_price)
  else if (promoActive && product.promo_discount_formula) promo = discounted(base, product.promo_discount_formula)
  const effective = promo ?? regular
  const factor = product.conversion_factor
  if ((factor === null) !== (product.conversion_unit === null) ||
      (factor !== null && (!Number.isFinite(factor) || factor <= 0))) {
    throw new RangeError('Expected a positive base-unit count and a matching pack unit')
  }
  return {
    unit: product.unit,
    regularNett: money(regular),
    promoActive,
    promoNett: promo === null ? null : money(promo),
    effectiveNett: money(effective),
    effectiveDiscountPercent: base.isZero() ? null :
      new Decimal(1).minus(effective.div(base)).times(100).toDecimalPlaces(4).toNumber(),
    convertedUnit: product.conversion_unit,
    convertedUnitPrice: factor === null ? null : money(effective.times(factor)),
    minQtyNote: promoActive ? product.promo_min_qty : null,
    bonusNote: promoActive ? product.promo_bonus_text : null,
  }
}
