import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient, PaymentMethod } from '@prisma/client';
import { simulateMultiStoreCart, CartItemInput } from './services/checkoutService';
import 'dotenv/config';

const app = Fastify({ logger: true });
const prisma = new PrismaClient();

app.register(cors, { origin: true });

app.get('/health', async () => {
  const storesCount = await prisma.store.count();
  const productsCount = await prisma.product.count();
  return { status: 'ok', database: 'connected', stores: storesCount, products: productsCount };
});

// Lista ofertas disponíveis por produto com preço e dados da loja
app.get('/offers', async (request) => {
  const { search } = request.query as { search?: string };
  return prisma.storeItem.findMany({
    where: {
      active: true,
      stock: { gt: 0 },
      store: { approved: true },
      ...(search
        ? { product: { name: { contains: search, mode: 'insensitive' } } }
        : {}),
    },
    include: {
      product: true,
      store: {
        select: {
          id: true,
          name: true,
          address: true,
          latitude: true,
          longitude: true,
          deliveryRadiusKm: true,
          allowPickup: true,
        },
      },
    },
    orderBy: { price: 'asc' },
  });
});

// Simula carrinho agrupado por loja + frete automático por porte e km
app.post('/cart/simulate', async (request) => {
  const { latitude, longitude, items } = request.body as {
    latitude: number;
    longitude: number;
    items: CartItemInput[];
  };
  return simulateMultiStoreCart(latitude, longitude, items);
});

// Fecha o pedido gerando subpedidos individuais por fornecedor
app.post('/orders', async (request, reply) => {
  const {
    customerName,
    customerEmail,
    customerPhone,
    deliveryAddress,
    deliveryCep,
    latitude,
    longitude,
    paymentMethod,
    items,
  } = request.body as {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    deliveryAddress: string;
    deliveryCep: string;
    latitude: number;
    longitude: number;
    paymentMethod: PaymentMethod;
    items: CartItemInput[];
  };

  const simulation = await simulateMultiStoreCart(latitude, longitude, items);

  if (simulation.groups.some((g) => !g.withinRadius && g.fulfillmentType !== 'PICKUP')) {
    return reply.status(400).send({
      error: 'Uma ou mais lojas estão fora do raio de entrega para este endereço.',
    });
  }

  const customer = await prisma.user.upsert({
    where: { email: customerEmail },
    update: { name: customerName, phone: customerPhone },
    create: {
      name: customerName,
      email: customerEmail,
      phone: customerPhone,
      passwordHash: 'guest_or_mvp_hash',
      role: 'CUSTOMER',
    },
  });

  const order = await prisma.order.create({
    data: {
      customerId: customer.id,
      deliveryAddress,
      deliveryCep,
      latitude,
      longitude,
      totalAmount: simulation.grandTotal,
      subOrders: {
        create: simulation.groups.map((group) => ({
          storeId: group.storeId,
          vehicleCategory: group.vehicleCategory,
          fulfillmentType: group.fulfillmentType,
          paymentMethod,
          freightCost: group.freightCost,
          subtotal: group.itemsSubtotal,
          items: {
            create: group.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              unitPrice: item.unitPrice,
              quantity: item.quantity,
            })),
          },
        })),
      },
    },
    include: {
      subOrders: {
        include: { store: { select: { name: true } }, items: true },
      },
    },
  });

  return reply.status(201).send(order);
});

const start = async () => {
  try {
    const port = Number(process.env.PORT) || 3333;
    await app.listen({ port, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
