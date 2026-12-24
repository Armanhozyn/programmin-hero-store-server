import db from '../lib/prisma.js';
import { ORDER_STATUSES, REVENUE_STATUSES } from '../constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { paging, pageResult } from '../utils/paging.js';
import { buildOrderViews } from '../services/orderView.service.js';

const Order = db.orm.public.Order;
const OrderItem = db.orm.public.OrderItem;
const Product = db.orm.public.Product;

const newestFirst = [(o) => o.createdAt.desc(), (o) => o.id.desc()];

export const customerOrders = asyncHandler(async (req, res) => {
  const { page, limit, offset } = paging(req.query);
  const customerId = req.user.id;

  const counted = await Order.where({ customerId }).aggregate((a) => ({ total: a.count() }));
  const total = Number(counted.total);

  const orders = await Order.where({ customerId })
    .orderBy(newestFirst)
    .limit(limit)
    .offset(offset)
    .all();

  res.json(pageResult(await buildOrderViews(orders), total, page, limit));
});

export const sellerStats = asyncHandler(async (req, res) => {
  const sellerId = req.user.id;

  const items = await OrderItem.where({ sellerId }).limit(5000).all();
  const orderIds = [...new Set(items.map((i) => i.orderId))];
  const orders = orderIds.length ? await Order.where((o) => o.id.in(orderIds)).all() : [];
  const statusById = new Map(orders.map((o) => [o.id, o.status]));

  let revenueCents = 0;
  for (const item of items) {
    if (REVENUE_STATUSES.includes(statusById.get(item.orderId))) {
      revenueCents += item.unitPriceCents * item.quantity;
    }
  }

  const listings = await Product.where({ sellerId })
    .where({ isActive: true })
    .aggregate((a) => ({ total: a.count() }));

  res.json({
    revenueCents,
    activeListings: Number(listings.total),
    pendingApprovals: orders.filter((o) => o.status === 'PAID').length,
    completedOrders: orders.filter((o) => o.status === 'COMPLETED').length,
    totalOrders: orders.filter((o) => o.status !== 'PENDING').length,
  });
});

export const sellerOrders = asyncHandler(async (req, res) => {
  const sellerId = req.user.id;
  const { page, limit, offset } = paging(req.query);
  const statusFilter = ORDER_STATUSES.includes(req.query.status) ? req.query.status : null;

  const myItems = await OrderItem.where({ sellerId }).limit(5000).all();
  const orderIds = [...new Set(myItems.map((i) => i.orderId))];

  if (orderIds.length === 0) {
    return res.json(pageResult([], 0, page, limit));
  }

  const makeQuery = () => {
    let query = Order.where((o) => o.id.in(orderIds)).where((o) =>
      o.status.in(['PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'])
    );
    if (statusFilter) query = query.where({ status: statusFilter });
    return query;
  };

  const counted = await makeQuery().aggregate((a) => ({ total: a.count() }));
  const total = Number(counted.total);

  const orders = await makeQuery().orderBy(newestFirst).limit(limit).offset(offset).all();

  res.json(pageResult(await buildOrderViews(orders, { sellerId }), total, page, limit));
});