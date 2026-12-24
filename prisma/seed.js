import 'dotenv/config';
import bcrypt from 'bcryptjs';
import db from '../src/lib/prisma.js';
import { all } from '@prisma/orm-mariadb/orm-client';

const User = db.orm.User;
const Product = db.orm.Product;
const Order = db.orm.Order;
const OrderItem = db.orm.OrderItem;
const Payment = db.orm.Payment;

async function main() {
  // Clear tables in dependency order so the seed is safe to re-run
  await Payment.where(all()).deleteAll();
  await OrderItem.where(all()).deleteAll();
  await Order.where(all()).deleteAll();
  await Product.where(all()).deleteAll();
  await User.where(all()).deleteAll();

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const mkUser = (name, email, role) =>
    User.create({ name, email, role, passwordHash, googleId: null });

  const admin = await mkUser('Admin User', 'admin@store.com', 'ADMIN');
  const seller1 = await mkUser('Seller One', 'seller1@store.com', 'SELLER');
  const seller2 = await mkUser('Seller Two', 'seller2@store.com', 'SELLER');
  const customer1 = await mkUser('Customer One', 'customer1@store.com', 'CUSTOMER');
  const customer2 = await mkUser('Customer Two', 'customer2@store.com', 'CUSTOMER');

  const productData = [
    [seller1, 'Wireless Mouse', 'Ergonomic 2.4GHz wireless mouse.', 1999, 'Electronics', 40],
    [seller1, 'Mechanical Keyboard', 'Blue-switch mechanical keyboard.', 5999, 'Electronics', 25],
    [seller1, 'USB-C Hub', '7-in-1 USB-C multiport hub.', 3499, 'Electronics', 30],
    [seller1, 'JavaScript Handbook', 'A practical guide to modern JavaScript.', 2499, 'Books', 50],
    [seller1, 'Node.js in Action', 'Build backends with Node.js.', 2899, 'Books', 20],
    [seller1, 'Desk Lamp', 'LED lamp with adjustable brightness.', 2199, 'Home', 15],
    [seller1, 'Limited Edition Mug', 'Sold out collectible mug.', 999, 'Home', 0],
    [seller2, 'Last Chance Headphones', 'Only one left in stock.', 7999, 'Electronics', 1],
    [seller2, 'Cotton T-Shirt', 'Soft 100% cotton tee.', 1599, 'Fashion', 100],
    [seller2, 'Denim Jacket', 'Classic fit denim jacket.', 6499, 'Fashion', 12],
    [seller2, 'Running Shoes', 'Lightweight running shoes.', 8999, 'Fashion', 18],
    [seller2, 'Ceramic Plant Pot', 'Minimal pot for indoor plants.', 1299, 'Home', 35],
    [seller2, 'Scented Candle', 'Vanilla scented soy candle.', 1499, 'Home', 60],
    [seller2, 'Data Structures Book', 'Learn core data structures.', 3199, 'Books', 22],
  ];

  const products = [];
  for (const [seller, title, description, priceCents, category, stock] of productData) {
    products.push(
      await Product.create({
        sellerId: seller.id,
        title,
        description,
        priceCents,
        category,
        stock,
        isActive: true,
      })
    );
  }

  let n = 0;
  async function makeOrder(customer, status, lines, payStatus,  daysAgo = 0) {
    n += 1;
    const totalCents = lines.reduce((sum, l) => sum + l.product.priceCents * l.qty, 0);

    await Order.create({
      customerId: customer.id,
      status,
      totalCents,
      createdAt: new Date(Date.now() - daysAgo * 86400000),
      paymentRef: payStatus === 'PAID' ? `pi_seed_${n}` : null,
      items: (p) =>
        p.create(
          lines.map((l) => ({
            productId: l.product.id,
            sellerId: l.product.sellerId,
            quantity: l.qty,
            unitPriceCents: l.product.priceCents,
          }))
        ),
      payments: (p) =>
        p.create([
          {
            provider: 'stripe',
            providerSessionId: `cs_test_seed_${n}`,
            amountCents: totalCents,
            status: payStatus,
            rawVerified: payStatus === 'PAID',
          },
        ]),
    });
  }

  await makeOrder(customer1, 'PENDING', [{ product: products[0], qty: 1 }], 'PENDING');
  await makeOrder(customer1, 'PAID', [{ product: products[1], qty: 1 }, { product: products[8], qty: 2 }], 'PAID');
  await makeOrder(customer2, 'APPROVED', [{ product: products[3], qty: 1 }, { product: products[11], qty: 1 }], 'PAID');
  await makeOrder(customer2, 'COMPLETED', [{ product: products[9], qty: 1 }], 'PAID');
  await makeOrder(customer1, 'CANCELLED', [{ product: products[10], qty: 1 }], 'FAILED');

  console.log(`Seed complete: 5 users, ${products.length} products, 5 orders (admin id ${admin.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.close());