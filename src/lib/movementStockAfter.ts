export type MovementStockRow = {
  id: string;
  variant_id: string;
  movement_type: string;
  quantity: number | string;
  stock_after: number | null;
  movement_no?: string | null;
  created_at: string;
  product_variants?: { inventory?: { stock_quantity: number } | { stock_quantity: number }[] | null } | null;
};

function currentStock(row: MovementStockRow): number | null {
  const embedded = row.product_variants?.inventory;
  const inventory = Array.isArray(embedded) ? embedded[0] : embedded;
  return inventory ? Number(inventory.stock_quantity) : null;
}

function movementNumber(row: MovementStockRow): number {
  const parsed = Number(String(row.movement_no || '').split('-').pop());
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Older Stock In / Stock Out rows were written with stock_after = 0, so the
 * true stock-after is rebuilt from the variant's live inventory stock by
 * walking the ledger backwards (newest movement = current stock).
 */
export function stockAfterByMovement(rows: MovementStockRow[]): Map<string, number> {
  const result = new Map<string, number>();
  const byVariant = new Map<string, MovementStockRow[]>();
  for (const row of rows) {
    const group = byVariant.get(row.variant_id);
    if (group) group.push(row);
    else byVariant.set(row.variant_id, [row]);
  }

  for (const group of byVariant.values()) {
    group.sort((a, b) => {
      const timeDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return timeDiff !== 0 ? timeDiff : movementNumber(a) - movementNumber(b);
    });

    const latest = group[group.length - 1];
    const current = currentStock(latest);
    if (current == null) {
      for (const row of group) if (row.stock_after != null) result.set(row.id, Number(row.stock_after));
      continue;
    }

    let stock = current;
    for (let index = group.length - 1; index >= 0; index -= 1) {
      const row = group[index];
      result.set(row.id, stock);
      if (row.movement_type === 'Stock In') stock -= Number(row.quantity) || 0;
      else if (row.movement_type === 'Stock Out') stock += Number(row.quantity) || 0;
    }
  }

  return result;
}
