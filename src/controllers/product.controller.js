import db from '../lib/prisma.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { CATEGORIES, ROLES } from '../constants.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const Product = db.orm.public.Product;
const User = db.orm.public.User;
const OrderItem = db.orm.public.OrderItem;

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid product id');
  return id;
}

function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

function buildListQuery({ q, category }) {
  let query = Product.where({ isActive: true });
  if (category) query = query.where({ category });
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    query = query.where((p) => or(p.title.ilike(pattern), p.description.ilike(pattern)));
  }
  return query;
}

function sortFor(sort) {
  if (sort === 'price_asc') return [(p) => p.priceCents.asc(), (p) => p.id.asc()];
  if (sort === 'price_desc') return [(p) => p.priceCents.desc(), (p) => p.id.desc()];
  return [(p) => p.createdAt.desc(), (p) => p.id.desc()];
}

async function withSellerNames(products) {
  const ids = [...new Set(products.map((p) => p.sellerId))];
  if (ids.length === 0) return products;
  const sellers = await User.where((u) => u.id.in(ids)).all();
  const names = new Map(sellers.map((s) => [s.id, s.name]));
  return products.map((p) => ({ ...p, sellerName: names.get(p.sellerId) || 'Unknown seller' }));
}

async function loadOwnedProduct(req) {
  const id = parseId(req.params.id);
  const product = await Product.first({ id });
  if (!product || !product.isActive) throw new HttpError(404, 'Product not found');

  const isOwner = product.sellerId === req.user.id;
  const isAdmin = req.user.role === ROLES.ADMIN;
  if (!isOwner && !isAdmin) {
    throw new HttpError(403, 'You can only change your own products');
  }
  return product;
}

export const listProducts = asyncHandler(async (req, res) => {
  const { q, category, sort, page, limit } = req.validatedQuery;

  const counted = await buildListQuery({ q, category }).aggregate((a) => ({
    total: a.count(),
  }));
  const total = Number(counted.total);

  const rows = await buildListQuery({ q, category })
    .orderBy(sortFor(sort))
    .limit(limit)
    .offset((page - 1) * limit)
    .all();

  res.json({
    items: await withSellerNames(rows),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
});

export const listCategories = (req, res) => {
  res.json({ categories: CATEGORIES });
};

export const myProducts = asyncHandler(async (req, res) => {
  const items = await Product.where({ sellerId: req.user.id })
    .where({ isActive: true })
    .orderBy([(p) => p.createdAt.desc(), (p) => p.id.desc()])
    .limit(200)
    .all();
  res.json({ items });
});

export const getProduct = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const product = await Product.first({ id });
  if (!product || !product.isActive) throw new HttpError(404, 'Product not found');
  const [withSeller] = await withSellerNames([product]);
  res.json({ product: withSeller });
});

export const createProduct = asyncHandler(async (req, res) => {
  const { title, description, priceCents, category, stock } = req.body;
  const product = await Product.create({
    sellerId: req.user.id,
    title,
    description,
    priceCents,
    category,
    stock,
    isActive: true,
  });
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await loadOwnedProduct(req);
  const updated = await Product.where({ id: product.id }).updateFirst(req.body);
  res.json({ product: updated });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await loadOwnedProduct(req);

  const used = await OrderItem.where({ productId: product.id }).first();

  if (used) {
    await Product.where({ id: product.id }).updateFirst({ isActive: false });
    return res.json({ message: 'Product has past orders, so it was hidden instead of deleted' });
  }

  await Product.where({ id: product.id }).deleteFirst();
  res.json({ message: 'Product deleted' });
});