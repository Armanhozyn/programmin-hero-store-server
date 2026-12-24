import db from '../lib/prisma.js';

const OrderItem = db.orm.public.OrderItem;
const Product = db.orm.public.Product;
const Payment = db.orm.public.Payment;
const User = db.orm.public.User;

export async function buildOrderViews(orders, { sellerId = null } = {}) {
  if (orders.length === 0) return [];

  const orderIds = orders.map((o) => o.id);

  let items = await OrderItem.where((i) => i.orderId.in(orderIds)).all();
  if (sellerId) items = items.filter((i) => i.sellerId === sellerId);

  const productIds = [...new Set(items.map((i) => i.productId))];
  const products = productIds.length
    ? await Product.where((p) => p.id.in(productIds)).all()
    : [];

  const payments = await Payment.where((p) => p.orderId.in(orderIds)).all();

  const customerIds = [...new Set(orders.map((o) => o.customerId))];
  const customers = await User.where((u) => u.id.in(customerIds)).all();

  const titles = new Map(products.map((p) => [p.id, p.title]));
  const customerById = new Map(customers.map((c) => [c.id, c]));

  return orders.map((order) => {
    const lines = items
      .filter((i) => i.orderId === order.id)
      .map((i) => ({
        productId: i.productId,
        title: titles.get(i.productId) || 'Removed product',
        quantity: i.quantity,
        unitPriceCents: i.unitPriceCents,
      }));

    const payment =
      payments.filter((p) => p.orderId === order.id).sort((a, b) => b.id - a.id)[0] || null;
    const customer = customerById.get(order.customerId);

    return {
      id: order.id,
      status: order.status,
      totalCents: order.totalCents,
      createdAt: order.createdAt,
      customerName: customer?.name ?? 'Unknown',
      customerEmail: customer?.email ?? '',
      items: lines,
      sellerSubtotalCents: sellerId
        ? lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0)
        : null,
      payment: payment
        ? {
            status: payment.status,
            provider: payment.provider,
            amountCents: payment.amountCents,
            rawVerified: payment.rawVerified,
          }
        : null,
    };
  });
}