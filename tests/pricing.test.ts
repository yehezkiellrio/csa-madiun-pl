import assert from 'node:assert/strict'
import test from 'node:test'
import { applyCascadingDiscount as discount, getEffectiveProductPricing as quote } from '../lib/pricing'
import type { ProductWithTiers } from '../lib/types'

const item: ProductWithTiers = {
  sku_code: 'T1', sku_alias: null, product_name: 'Tile', brand: 'Salvadore', category: 'Granit',
  division: 'D1', data_status: 'PL Resmi', last_trx_date: null, gp_code: null, brand_report: null,
  unit: 'm2', conversion_unit: 'Dus', conversion_factor: 1.44, packaging_info: null,
  base_pricelist: 100000, reg_discount_formula: '7,5', promo_price: 79500,
  promo_discount_formula: '45+10+3.5', promo_bonus_text: null, promo_min_qty: '1 rit',
  promo_valid_until: '2026-12-07', is_active: true, image_path: null, price_tiers: [],
}
const inWindow = new Date('2026-12-07T16:59:59Z')
test('cascade, comma decimals, percentages, zero and full discounts', () => {
  assert.equal(discount(100000, '45% + 10 + 3,5%'), 47767.5)
  assert.equal(discount(100, '7,5'), 92.5)
  for (const formula of ['0', null, '']) assert.equal(discount(100, formula), 100)
  assert.equal(discount(100, '100+5'), 0)
})
test('malformed components and invalid prices fail closed', () => {
  for (const f of ['101', '-1', '10++2', '7abc', '3.2.1']) assert.throws(() => discount(100, f))
  for (const p of [NaN, -1, Infinity]) assert.throws(() => discount(p, null))
})
test('flat price wins, minimum order travels with quote, and conversion multiplies', () => {
  const q = quote(item, inWindow)
  assert.equal(q.regularNett, 92500)
  assert.equal(q.effectiveDiscountPercent, 20.5)
  assert.equal(q.promoNett, 79500)
  assert.equal(q.convertedUnitPrice, 114480)
  assert.equal(q.minQtyNote, '1 rit')
})
test('promo expires at midnight in Madiun', () => {
  const q = quote(item, new Date('2026-12-07T17:00:00Z'))
  assert.equal(q.effectiveNett, 92500)
  assert.equal(q.promoActive, false)
  assert.equal(q.promoNett, null)
  assert.equal(q.minQtyNote, null)
})
test('open-ended formula replaces the regular discount chain', () => {
  const q = quote({ ...item, promo_price: null, promo_valid_until: null }, inWindow)
  assert.equal(q.effectiveNett, 47767.5)
})
test('bonus-only offer retains regular nett and zero-price offers are valid', () => {
  const q = quote({ ...item, promo_price: null, promo_discount_formula: null, promo_bonus_text: 'Free 1' }, inWindow)
  assert.equal(q.effectiveNett, 92500)
  assert.equal(q.bonusNote, 'Free 1')
  assert.equal(quote({ ...item, promo_price: 0 }, inWindow).effectiveNett, 0)
})
test('missing conversion and zero base do not invent a value', () => {
  const q = quote({ ...item, conversion_factor: null, conversion_unit: null, base_pricelist: 0 }, inWindow)
  assert.equal(q.convertedUnitPrice, null)
  assert.equal(q.effectiveDiscountPercent, null)
  assert.throws(() => quote({ ...item, conversion_factor: 0 }, inWindow))
})
