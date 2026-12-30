export type InventoryReconciliationIssueCode =
  | 'stock_total_mismatch'
  | 'ledger_mismatch'
  | 'sales_mismatch'
  | 'negative_stock'
  | 'missing_product'
  | 'unknown_variant'
  | 'reservation_missing_order'
  | 'reservation_state_mismatch'
  | 'reservation_quantity_mismatch'
  | 'expired_reservation'
  | 'missing_reservation'

export type ReconciliationProduct = {
  _id: string
  name: string
  slug: string
  countInStock: number
  numSales?: number | null
  variants?: {
    id: string
    sku?: string | null
    size?: string | null
    color?: string | null
    countInStock: number
  }[]
}

export type ReconciliationReservation = {
  orderId: string
  status: 'held' | 'releasing' | 'committed' | 'released'
  expiresAt?: Date | string | null
  items: {
    product: string
    variantId?: string | null
    quantity: number
  }[]
}

export type ReconciliationOrder = {
  _id: string
  status?: string | null
  isPaid?: boolean | null
  isCancelled?: boolean | null
  items: {
    product: string
    variantId?: string | null
    quantity: number
    restockedQuantity?: number | null
  }[]
}

export type ReconciliationAdjustment = {
  product: string
  variantId?: string | null
  previousStock: number
  newStock: number
  quantityChange: number
  createdAt: Date | string
}

export type InventoryReconciliationIssue = {
  code: InventoryReconciliationIssueCode
  productId: string
  productName: string
  slug: string
  variantId: string
  sku: string
  variantLabel: string
  orderId?: string
  expected?: number
  actual?: number
  quantity?: number
}

export type InventoryReconciliationRow = {
  key: string
  productId: string
  productName: string
  slug: string
  variantId: string
  sku: string
  variantLabel: string
  stock: number
  reserved: number
  sold: number
  expectedStock: number | null
  drift: number
  healthy: boolean
}

export type InventoryReconciliationReport = {
  generatedAt: string
  healthy: boolean
  summary: {
    products: number
    variants: number
    stock: number
    reserved: number
    sold: number
    recordedSales: number
    issues: number
  }
  rows: InventoryReconciliationRow[]
  issues: InventoryReconciliationIssue[]
}

function keyOf(productId: string, variantId?: string | null) {
  return `${String(productId)}:${variantId || ''}`
}

function variantLabel(variant: {
  sku?: string | null
  size?: string | null
  color?: string | null
}) {
  return (
    [variant.size, variant.color].filter(Boolean).join(' / ') ||
    variant.sku ||
    ''
  )
}

function addQuantity(
  map: Map<string, number>,
  key: string,
  quantity: number
) {
  map.set(key, (map.get(key) ?? 0) + quantity)
}

export function buildInventoryReconciliation(input: {
  products: ReconciliationProduct[]
  reservations?: ReconciliationReservation[]
  orders?: ReconciliationOrder[]
  adjustments?: ReconciliationAdjustment[]
  now?: Date | string
}): InventoryReconciliationReport {
  const now =
    input.now instanceof Date ? input.now : new Date(input.now ?? Date.now())
  const products = input.products ?? []
  const reservations = input.reservations ?? []
  const orders = input.orders ?? []
  const adjustments = input.adjustments ?? []

  const issues: InventoryReconciliationIssue[] = []
  const issueRowKeys = new Set<string>()
  const productMap = new Map(
    products.map((product) => [String(product._id), product])
  )
  const ordersById = new Map(
    orders.map((order) => [String(order._id), order])
  )

  type RowState = Omit<
    InventoryReconciliationRow,
    'expectedStock' | 'drift' | 'healthy'
  >
  const rowMap = new Map<string, RowState>()

  for (const product of products) {
    const productId = String(product._id)
    const variants = product.variants ?? []
    if (variants.length === 0) {
      const key = keyOf(productId)
      rowMap.set(key, {
        key,
        productId,
        productName: product.name,
        slug: product.slug,
        variantId: '',
        sku: '',
        variantLabel: '',
        stock: product.countInStock,
        reserved: 0,
        sold: 0,
      })
      continue
    }
    for (const variant of variants) {
      const key = keyOf(productId, variant.id)
      rowMap.set(key, {
        key,
        productId,
        productName: product.name,
        slug: product.slug,
        variantId: variant.id,
        sku: variant.sku ?? '',
        variantLabel: variantLabel(variant),
        stock: variant.countInStock,
        reserved: 0,
        sold: 0,
      })
    }
  }

  const describe = (productId: string, variantId = '') => {
    const row = rowMap.get(keyOf(productId, variantId))
    if (row) {
      return {
        productId: row.productId,
        productName: row.productName,
        slug: row.slug,
        variantId: row.variantId,
        sku: row.sku,
        variantLabel: row.variantLabel,
      }
    }
    const product = productMap.get(productId)
    return {
      productId,
      productName: product?.name ?? '',
      slug: product?.slug ?? '',
      variantId,
      sku: '',
      variantLabel: '',
    }
  }

  const addIssue = (
    issue: Omit<
      InventoryReconciliationIssue,
      'productName' | 'slug' | 'sku' | 'variantLabel'
    > &
      Partial<
        Pick<
          InventoryReconciliationIssue,
          'productName' | 'slug' | 'sku' | 'variantLabel'
        >
      >
  ) => {
    const info = describe(issue.productId, issue.variantId)
    issues.push({ ...info, ...issue })
    issueRowKeys.add(keyOf(issue.productId, issue.variantId))
  }

  // Sold units come from paid orders, net of units already restocked by
  // cancellations or returns. Product.numSales should mirror this total.
  const soldByProduct = new Map<string, number>()
  for (const order of orders) {
    if (!order.isPaid || order.isCancelled) continue
    for (const item of order.items ?? []) {
      const productId = String(item.product)
      const variantId = item.variantId ?? ''
      const quantity = Math.max(
        0,
        (item.quantity ?? 0) - (item.restockedQuantity ?? 0)
      )
      if (quantity === 0) continue

      const key = keyOf(productId, variantId)
      const row = rowMap.get(key)
      if (row) {
        row.sold += quantity
      } else if (!productMap.has(productId)) {
        addIssue({
          code: 'missing_product',
          productId,
          variantId,
          orderId: String(order._id),
          quantity,
        })
      } else if (variantId) {
        addIssue({
          code: 'unknown_variant',
          productId,
          variantId,
          orderId: String(order._id),
          quantity,
        })
      }
      soldByProduct.set(
        productId,
        (soldByProduct.get(productId) ?? 0) + quantity
      )
    }
  }

  for (const reservation of reservations) {
    if (reservation.status !== 'held' && reservation.status !== 'committed')
      continue

    const orderId = String(reservation.orderId)
    const order = ordersById.get(orderId)
    const reservationItems = new Map<string, number>()
    for (const item of reservation.items ?? []) {
      const productId = String(item.product)
      const variantId = item.variantId ?? ''
      const key = keyOf(productId, variantId)
      const row = rowMap.get(key)
      if (row) {
        if (reservation.status === 'held') row.reserved += item.quantity
      } else if (!productMap.has(productId)) {
        addIssue({
          code: 'missing_product',
          productId,
          variantId,
          orderId,
          quantity: item.quantity,
        })
      } else if (variantId) {
        addIssue({
          code: 'unknown_variant',
          productId,
          variantId,
          orderId,
          quantity: item.quantity,
        })
      }
      addQuantity(reservationItems, key, item.quantity)
    }

    if (!order) {
      for (const [key, quantity] of reservationItems) {
        const [productId, variantId] = key.split(':')
        addIssue({
          code: 'reservation_missing_order',
          productId,
          variantId,
          orderId,
          quantity,
        })
      }
      continue
    }

    const mismatch = (code: InventoryReconciliationIssueCode) => {
      for (const item of reservation.items ?? []) {
        const productId = String(item.product)
        addIssue({
          code,
          productId,
          variantId: item.variantId ?? '',
          orderId,
          quantity: item.quantity,
        })
      }
    }

    if (reservation.status === 'held') {
      if (
        !order.isPaid &&
        !order.isCancelled &&
        (order.status ? order.status === 'pending_payment' : true) &&
        reservation.expiresAt &&
        new Date(reservation.expiresAt).getTime() <= now.getTime()
      ) {
        mismatch('expired_reservation')
      }
      if (
        order.isPaid ||
        order.isCancelled ||
        (order.status && order.status !== 'pending_payment')
      ) {
        mismatch('reservation_state_mismatch')
      }
    } else if (!order.isPaid || order.isCancelled) {
      mismatch('reservation_state_mismatch')
    }

    const orderItems = new Map<string, number>()
    for (const item of order.items ?? []) {
      addQuantity(
        orderItems,
        keyOf(String(item.product), item.variantId),
        item.quantity
      )
    }
    for (const key of new Set([
      ...reservationItems.keys(),
      ...orderItems.keys(),
    ])) {
      const reservedQuantity = reservationItems.get(key) ?? 0
      const orderedQuantity = orderItems.get(key) ?? 0
      if (reservedQuantity === orderedQuantity) continue
      const [productId, variantId] = key.split(':')
      addIssue({
        code: 'reservation_quantity_mismatch',
        productId,
        variantId,
        orderId,
        expected: orderedQuantity,
        actual: reservedQuantity,
      })
    }
  }

  const heldOrderIds = new Set(
    reservations
      .filter((reservation) => reservation.status === 'held')
      .map((reservation) => String(reservation.orderId))
  )
  for (const order of orders) {
    if (
      order.status !== 'pending_payment' ||
      order.isPaid ||
      order.isCancelled ||
      heldOrderIds.has(String(order._id))
    )
      continue
    for (const item of order.items ?? []) {
      addIssue({
        code: 'missing_reservation',
        productId: String(item.product),
        variantId: item.variantId ?? '',
        orderId: String(order._id),
        quantity: item.quantity,
      })
    }
  }

  const adjustmentsByKey = new Map<string, ReconciliationAdjustment[]>()
  for (const adjustment of adjustments) {
    const key = keyOf(adjustment.product, adjustment.variantId)
    const list = adjustmentsByKey.get(key) ?? []
    list.push(adjustment)
    adjustmentsByKey.set(key, list)
  }

  const expectedByKey = new Map<string, number>()
  for (const [key, list] of adjustmentsByKey) {
    list.sort(
      (left, right) =>
        new Date(left.createdAt).getTime() -
        new Date(right.createdAt).getTime()
    )
    const expected =
      list[0].previousStock +
      list.reduce((total, entry) => total + entry.quantityChange, 0)
    expectedByKey.set(key, expected)
  }

  for (const product of products) {
    const productId = String(product._id)
    const variants = product.variants ?? []

    if (variants.length > 0) {
      const variantStock = variants.reduce(
        (total, variant) => total + variant.countInStock,
        0
      )
      if (product.countInStock !== variantStock) {
        addIssue({
          code: 'stock_total_mismatch',
          productId,
          variantId: '',
          expected: variantStock,
          actual: product.countInStock,
        })
      }
    }

    const sold = soldByProduct.get(productId) ?? 0
    if ((product.numSales ?? 0) !== sold) {
      addIssue({
        code: 'sales_mismatch',
        productId,
        variantId: '',
        expected: sold,
        actual: product.numSales ?? 0,
      })
    }
  }

  for (const [key, row] of rowMap) {
    if (row.stock < 0) {
      addIssue({
        code: 'negative_stock',
        productId: row.productId,
        variantId: row.variantId,
        actual: row.stock,
      })
    }
    const expected = expectedByKey.get(key)
    if (expected !== undefined && expected !== row.stock) {
      addIssue({
        code: 'ledger_mismatch',
        productId: row.productId,
        variantId: row.variantId,
        expected,
        actual: row.stock,
      })
    }
  }

  const rows: InventoryReconciliationRow[] = Array.from(rowMap.values()).map(
    (row) => {
      const expectedStock = expectedByKey.get(row.key) ?? null
      return {
        ...row,
        expectedStock,
        drift: expectedStock === null ? 0 : row.stock - expectedStock,
        healthy: !issueRowKeys.has(row.key),
      }
    }
  )

  const summary = {
    products: products.length,
    variants: rows.length,
    stock: rows.reduce((total, row) => total + row.stock, 0),
    reserved: rows.reduce((total, row) => total + row.reserved, 0),
    sold: rows.reduce((total, row) => total + row.sold, 0),
    recordedSales: products.reduce(
      (total, product) => total + (product.numSales ?? 0),
      0
    ),
    issues: issues.length,
  }

  return {
    generatedAt: now.toISOString(),
    healthy: issues.length === 0,
    summary,
    rows,
    issues,
  }
}
