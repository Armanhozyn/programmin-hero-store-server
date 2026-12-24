import db from '../lib/prisma.js';
import { HttpError } from '../utils/httpError.js';

export function unwrapError(err) {
  let current = err;
  while (current && !(current instanceof HttpError) && current.cause) {
    current = current.cause;
  }
  return current instanceof HttpError ? current : err;
}

export async function restockItems(tx, orderId) {
  const items = await tx.orm.public.OrderItem.where({ orderId }).all();
  for (const item of items) {
    await tx.orm.public.Product.where({ id: item.productId }).updateFirst((p, { fns }) => ({
      stock: fns.add(p.stock, item.quantity),
    }));
  }
}

export async function cancelOrderAndRestock(orderId, allowedFrom = ['PENDING']) {
  return db.transaction(async (tx) => {
    const cancelled = await tx.orm.public.Order.where({ id: orderId })
      .where((o) => o.status.in(allowedFrom))
      .updateFirst({ status: 'CANCELLED' });

    if (!cancelled) return null;

    await restockItems(tx, orderId);

    await tx.orm.public.Payment.where({ orderId })
      .where({ status: 'PENDING' })
      .updateAll({ status: 'FAILED' });

    return cancelled;
  });
}