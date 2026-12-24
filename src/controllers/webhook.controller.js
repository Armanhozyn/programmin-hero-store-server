import db from '../lib/prisma.js';
import env from '../config/env.js';
import { stripe } from '../lib/stripe.js';
import { cancelOrderAndRestock } from '../services/order.service.js';

async function markPaid(session) {
  await db.transaction(async (tx) => {
    const payment = await tx.orm.public.Payment.first({ providerSessionId: session.id });
    if (!payment) throw new Error(`No payment row for session ${session.id}`);
    if (payment.status === 'PAID') return;

    const sameOrder = String(payment.orderId) === session.metadata?.orderId;
    const sameAmount = session.amount_total === payment.amountCents;
    if (!sameOrder || !sameAmount || session.currency !== 'usd') {
      console.error(`[WEBHOOK] Mismatch on session ${session.id}, not marking paid`);
      return;
    }

    const paidOrder = await tx.orm.public.Order.where({ id: payment.orderId })
      .where({ status: 'PENDING' })
      .updateFirst({
        status: 'PAID',
        paymentRef: typeof session.payment_intent === 'string' ? session.payment_intent : null,
      });

    await tx.orm.public.Payment.where({ id: payment.id }).updateFirst({
      status: 'PAID',
      rawVerified: true,
    });

    if (!paidOrder) {
      console.warn(`[REFUND NEEDED] Order ${payment.orderId} was not pending when payment arrived`);
    }
  });
}

async function failSession(session) {
  const payment = await db.orm.public.Payment.first({ providerSessionId: session.id });
  if (!payment) return;
  await cancelOrderAndRestock(payment.orderId, ['PENDING']);
}

export async function stripeWebhook(req, res) {
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) {
    return res.status(500).json({ message: 'Stripe is not configured' });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({ message: 'Invalid signature' });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.payment_status === 'paid') await markPaid(session);
        break;
      }
      case 'checkout.session.async_payment_succeeded':
        await markPaid(event.data.object);
        break;
      case 'checkout.session.async_payment_failed':
      case 'checkout.session.expired':
        await failSession(event.data.object);
        break;
      default:
        break;
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook handler error:', err);
    res.status(500).json({ message: 'Webhook handler failed' });
  }
}