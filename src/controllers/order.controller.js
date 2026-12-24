import db from '../lib/prisma.js';
import env from '../config/env.js';
import { stripe } from '../lib/stripe.js';
import { ROLES } from '../constants.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cancelOrderAndRestock, unwrapError } from '../services/order.service.js';

const Product = db.orm.public.Product;
const Order = db.orm.public.Order;
const OrderItem = db.orm.public.OrderItem;
const Payment = db.orm.public.Payment;

const RESERVATION_MINUTES = 31;

const TRANSITIONS = {
  [ROLES.CUSTOMER]: { PENDING: ['CANCELLED'] },
  [ROLES.SELLER]: { PAID: ['APPROVED'], APPROVED: ['COMPLETED'] },
  [ROLES.ADMIN]: {
    PENDING: ['CANCELLED'],
    PAID: ['APPROVED', 'COMPLETED', 'CANCELLED'],
    APPROVED: ['COMPLETED', 'CANCELLED'],
  },
};

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid order id');
  return id;
}

async function expireStripeSession(orderId) {
  if (!stripe) return;
  try {
    const payment = await Payment.where({ orderId }).first();
    if (payment) await stripe.checkout.sessions.expire(payment.providerSessionId);
  } catch (err) {
    console.warn('Could not expire Stripe session:', err.message);
  }
}

export const checkout = asyncHandler(async (req, res) => {
  if (!stripe) throw new HttpError(500, 'Payments are not configured');

  const merged = new Map();
  for (const { productId, quantity } of req.body.items) {
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }
  const wanted = [...merged.entries()]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId - b.productId);

  let created;
  try {
    created = await db.transaction(async (tx) => {
      const lines = [];

      for (const { productId, quantity } of wanted) {
        const reserved = await tx.orm.public.Product.where({ id: productId })
          .where({ isActive: true })
          .where((p) => p.stock.gte(quantity))
          .updateFirst((p, { fns }) => ({ stock: fns.subtract(p.stock, quantity) }));

        if (!reserved) {
          const product = await tx.orm.public.Product.first({ id: productId });
          if (!product || !product.isActive) {
            throw new HttpError(409, 'A product in your cart is no longer available');
          }
          throw new HttpError(
            409,
            `Not enough stock for "${product.title}" (only ${product.stock} left)`
          );
        }

        lines.push({
          productId,
          sellerId: reserved.sellerId,
          title: reserved.title,
          quantity,
          unitPriceCents: reserved.priceCents,
        });
      }

      const totalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);

      const order = await tx.orm.public.Order.create({
        customerId: req.user.id,
        status: 'PENDING',
        totalCents,
        paymentRef: null,
        items: (p) =>
          p.create(
            lines.map((l) => ({
              productId: l.productId,
              sellerId: l.sellerId,
              quantity: l.quantity,
              unitPriceCents: l.unitPriceCents,
            }))
          ),
      });

      return { order, lines };
    });
  } catch (err) {
    throw unwrapError(err);
  }

  const { order, lines } = created;
  let session;

  try {
    session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: l.unitPriceCents,
          product_data: { name: l.title },
        },
      })),
      success_url: `${env.CLIENT_URL}/checkout/success?order_id=${order.id}`,
      cancel_url: `${env.CLIENT_URL}/checkout/cancel?order_id=${order.id}`,
      client_reference_id: String(order.id),
      customer_email: req.user.email,
      metadata: { orderId: String(order.id), customerId: String(req.user.id) },
      expires_at: Math.floor(Date.now() / 1000) + RESERVATION_MINUTES * 60,
    });

    await Payment.create({
      orderId: order.id,
      provider: 'stripe',
      providerSessionId: session.id,
      amountCents: order.totalCents,
      status: 'PENDING',
      rawVerified: false,
    });
  } catch (err) {
    console.error('Checkout failed after reservation:', err);
    await cancelOrderAndRestock(order.id);
    if (session) {
      try {
        await stripe.checkout.sessions.expire(session.id);
      } catch {
        // already unusable, nothing more to do
      }
    }
    throw new HttpError(502, 'Could not start the payment. Please try again.');
  }

  res.status(201).json({ orderId: order.id, url: session.url });
});

export const getOrder = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const order = await Order.first({ id });
  if (!order) throw new HttpError(404, 'Order not found');

  const items = await OrderItem.where({ orderId: id }).all();
  const { role, id: userId } = req.user;

  if (role === ROLES.CUSTOMER && order.customerId !== userId) {
    throw new HttpError(403, 'This is not your order');
  }
  if (role === ROLES.SELLER && !items.some((i) => i.sellerId === userId)) {
    throw new HttpError(403, 'This order has none of your products');
  }

  const visible = role === ROLES.SELLER ? items.filter((i) => i.sellerId === userId) : items;

  const productIds = [...new Set(visible.map((i) => i.productId))];
  const products = productIds.length
    ? await Product.where((p) => p.id.in(productIds)).all()
    : [];
  const titles = new Map(products.map((p) => [p.id, p.title]));

  const payments = await Payment.where({ orderId: id }).all();

  res.json({
    order: {
      ...order,
      items: visible.map((i) => ({ ...i, title: titles.get(i.productId) || 'Removed product' })),
      payments: payments.map((p) => ({
        id: p.id,
        provider: p.provider,
        amountCents: p.amountCents,
        status: p.status,
        rawVerified: p.rawVerified,
      })),
    },
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const next = req.body.status;
  const { role, id: userId } = req.user;

  const order = await Order.first({ id });
  if (!order) throw new HttpError(404, 'Order not found');

  if (role === ROLES.CUSTOMER && order.customerId !== userId) {
    throw new HttpError(403, 'This is not your order');
  }
  if (role === ROLES.SELLER) {
    const mine = await OrderItem.where({ orderId: id }).where({ sellerId: userId }).first();
    if (!mine) throw new HttpError(403, 'This order has none of your products');
  }

  const allowed = TRANSITIONS[role]?.[order.status] || [];
  if (!allowed.includes(next)) {
    throw new HttpError(400, `${role} cannot change an order from ${order.status} to ${next}`);
  }

  let updated;
  if (next === 'CANCELLED') {
    updated = await cancelOrderAndRestock(id, [order.status]);
  } else {
    updated = await Order.where({ id }).where({ status: order.status }).updateFirst({ status: next });
  }

  if (!updated) {
    throw new HttpError(409, 'This order was changed by someone else. Refresh and try again.');
  }

  if (next === 'CANCELLED' && order.status === 'PENDING') {
    await expireStripeSession(id);
  }

  if (role === ROLES.ADMIN) {
    console.info(
      `[AUDIT] admin ${req.user.email} changed order ${id}: ${order.status} -> ${next} at ${new Date().toISOString()}`
    );
  }

  res.json({ order: updated });
});