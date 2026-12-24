import db from '../lib/prisma.js';
import { or } from '@prisma/orm-postgres/orm-client';
import { ORDER_STATUSES, REVENUE_STATUSES, ROLES } from '../constants.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toSafeUser } from '../utils/safeUser.js';
import { escapeLike } from '../utils/like.js';
import { paging, pageResult } from '../utils/paging.js';
import { buildOrderViews } from '../services/orderView.service.js';

const Order = db.orm.public.Order;
const Payment = db.orm.public.Payment;
const User = db.orm.public.User;
const Product = db.orm.public.Product;

const newestFirst = [(r) => r.createdAt.desc(), (r) => r.id.desc()];
const count = (a) => ({ total: a.count() });

export const adminStats = asyncHandler(async (req, res) => {
  const money = await Order.where((o) => o.status.in(REVENUE_STATUSES)).aggregate((a) => ({
    gmvCents: a.sum('totalCents'),
    paidOrders: a.count(),
  }));

  const allOrders = await Order.aggregate(count);
  const allUsers = await User.aggregate(count);
  const blocked = await User.where({ isBlocked: true }).aggregate(count);
  const listings = await Product.where({ isActive: true }).aggregate(count);

  const usersByRole = {};
  for (const role of Object.values(ROLES)) {
    const r = await User.where({ role }).aggregate(count);
    usersByRole[role] = Number(r.total);
  }

  const days = 7;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  const buckets = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }

  const recent = await Order.where((o) => o.status.in(REVENUE_STATUSES))
    .orderBy(newestFirst)
    .limit(5000)
    .select('totalCents', 'createdAt')
    .all();

  for (const row of recent) {
    const key = new Date(row.createdAt).toISOString().slice(0, 10);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + row.totalCents);
  }

  res.json({
    gmvCents: Number(money.gmvCents || 0),
    paidOrders: Number(money.paidOrders),
    totalOrders: Number(allOrders.total),
    totalUsers: Number(allUsers.total),
    blockedUsers: Number(blocked.total),
    activeListings: Number(listings.total),
    usersByRole,
    series: [...buckets].map(([date, gmvCents]) => ({ date, gmvCents })),
  });
});

export const adminOrders = asyncHandler(async (req, res) => {
  const { page, limit, offset } = paging(req.query);
  const status = ORDER_STATUSES.includes(req.query.status) ? req.query.status : null;

  const makeQuery = () => (status ? Order.where({ status }) : Order.where((o) => o.id.gt(0)));

  const counted = await makeQuery().aggregate(count);
  const orders = await makeQuery().orderBy(newestFirst).limit(limit).offset(offset).all();

  res.json(pageResult(await buildOrderViews(orders), Number(counted.total), page, limit));
});

export const adminPayments = asyncHandler(async (req, res) => {
  const { page, limit, offset } = paging(req.query);

  const counted = await Payment.aggregate(count);
  const payments = await Payment.orderBy(newestFirst).limit(limit).offset(offset).all();

  const orderIds = [...new Set(payments.map((p) => p.orderId))];
  const orders = orderIds.length ? await Order.where((o) => o.id.in(orderIds)).all() : [];
  const customerIds = [...new Set(orders.map((o) => o.customerId))];
  const customers = customerIds.length ? await User.where((u) => u.id.in(customerIds)).all() : [];

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const customerById = new Map(customers.map((c) => [c.id, c]));

  const items = payments.map((p) => {
    const order = orderById.get(p.orderId);
    const customer = order ? customerById.get(order.customerId) : null;
    return {
      id: p.id,
      orderId: p.orderId,
      orderStatus: order?.status ?? 'UNKNOWN',
      customerName: customer?.name ?? 'Unknown',
      customerEmail: customer?.email ?? '',
      provider: p.provider,
      amountCents: p.amountCents,
      status: p.status,
      rawVerified: p.rawVerified,
      createdAt: p.createdAt,
    };
  });

  res.json(pageResult(items, Number(counted.total), page, limit));
});

export const adminUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = paging(req.query);
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';

  const makeQuery = () => {
    if (!q) return User.where((u) => u.id.gt(0));
    const pattern = `%${escapeLike(q)}%`;
    return User.where((u) => or(u.name.ilike(pattern), u.email.ilike(pattern)));
  };

  const counted = await makeQuery().aggregate(count);
  const users = await makeQuery()
    .orderBy([(u) => u.id.asc()])
    .limit(limit)
    .offset(offset)
    .all();

  res.json(pageResult(users.map(toSafeUser), Number(counted.total), page, limit));
});

export const updateUser = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid user id');

  if (id === req.user.id) {
    throw new HttpError(400, 'You cannot change your own role or block status');
  }

  const target = await User.first({ id });
  if (!target) throw new HttpError(404, 'User not found');

  const updated = await User.where({ id }).updateFirst(req.body);

  console.info(
    `[AUDIT] admin ${req.user.email} updated user ${target.email}: ${JSON.stringify(req.body)} at ${new Date().toISOString()}`
  );

  res.json({ user: toSafeUser(updated) });
});