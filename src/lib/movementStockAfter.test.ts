import { describe, expect, it } from 'vitest'
import { stockAfterByMovement, type MovementStockRow } from './movementStockAfter'

function row(overrides: Partial<MovementStockRow>): MovementStockRow {
  return {
    id: 'm',
    variant_id: 'v1',
    movement_type: 'Stock In',
    quantity: 1,
    stock_after: 0,
    movement_no: 'SI-2026-000001',
    created_at: '2026-12-01T00:00:00Z',
    product_variants: { inventory: { stock_quantity: 10 } },
    ...overrides,
  }
}

describe('stockAfterByMovement', () => {
  it('rebuilds stock-after backwards from current stock, even when stored stock_after is 0', () => {
    const result = stockAfterByMovement([
      row({ id: 'new', created_at: '2026-12-03T00:00:00Z', movement_type: 'Stock Out', quantity: 4, movement_no: 'SO-2026-000003' }),
      row({ id: 'mid', created_at: '2026-12-02T00:00:00Z', movement_type: 'Stock In', quantity: 5, movement_no: 'SI-2026-000002' }),
      row({ id: 'old', created_at: '2026-12-01T00:00:00Z', movement_type: 'Stock In', quantity: 9, movement_no: 'SI-2026-000001' }),
    ])

    // current stock 10: after latest Stock Out (-4) = 10, before = 14, before Stock In (+5) = 9, before Stock In (+9) = 0
    expect(result.get('new')).toBe(10)
    expect(result.get('mid')).toBe(14)
    expect(result.get('old')).toBe(9)
  })

  it('handles ties by movement number and array-shaped inventory embeds', () => {
    const result = stockAfterByMovement([
      row({ id: 'second', created_at: '2026-12-01T00:00:00Z', movement_type: 'Stock In', quantity: 3, movement_no: 'SI-2026-000002', product_variants: { inventory: [{ stock_quantity: 8 }] } }),
      row({ id: 'first', created_at: '2026-12-01T00:00:00Z', movement_type: 'Stock In', quantity: 5, movement_no: 'SI-2026-000001', product_variants: { inventory: [{ stock_quantity: 8 }] } }),
    ])

    expect(result.get('first')).toBe(5)
    expect(result.get('second')).toBe(8)
  })

  it('keeps variants independent and falls back to stored stock_after without inventory', () => {
    const result = stockAfterByMovement([
      row({ id: 'a', variant_id: 'v1', quantity: 2 }),
      row({ id: 'b', variant_id: 'v2', stock_after: 7, product_variants: null }),
    ])

    expect(result.get('a')).toBe(10)
    expect(result.get('b')).toBe(7)
  })
})
