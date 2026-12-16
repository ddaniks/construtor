import Fastify, { FastifyRequest, FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import bcrypt from 'bcryptjs';
import { PrismaClient, PaymentMethod, SubOrderStatus, UserRole } from '@prisma/client';
import { simulateMultiStoreCart, CartItemInput } from './services/checkoutService';
import 'dotenv/config';

const app = Fastify({ logger: true });
const prisma = new PrismaClient();

app.register(cors, {
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
});

app.register(jwt, {
  secret: process.env.JWT_SECRET || 'construtor_mvp_super_secret_key_2026',
});

// Middleware de verificação de token
async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    return reply.status(401).send({ error: 'Não autorizado. Faça login para continuar.' });
  }
}

app.get('/health', async () => {
  const storesCount = await prisma.store.count();
  const productsCount = await prisma.product.count();
  return { status: 'ok', database: 'connected', stores: storesCount, products: productsCount };
});

// Cadastro de Cliente ou Lojista
app.post('/auth/register', async (request, reply) => {
  const { name, email, phone, password, role, storeData } = request.body as {
    name: string;
    email: string;
    phone: string;
    password: string;
    role?: UserRole;
    storeData?: {
      name: string;
      cnpj: string;
      cep: string;
      address: string;
      latitude?: number;
      longitude?: number;
    };
  };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return reply.status(400).send({ error: 'Este e-mail já está cadastrado.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const userRole = role === 'MERCHANT' ? 'MERCHANT' : 'CUSTOMER';

  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      role: userRole,
      ...(userRole === 'MERCHANT' && storeData
        ? {
            stores: {
              create: {
                name: storeData.name,
                cnpj: storeData.cnpj,
                cep: storeData.cep,
                address: storeData.address,
                latitude: storeData.latitude ?? -23.48,
                longitude: storeData.longitude ?? -46.65,
                approved: true, // Auto-aprovado no MVP para agilizar testes
              },
            },
          }
        : {}),
    },
    include: { stores: true },
  });

  const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
  return reply.status(201).send({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, store: user.stores[0] ?? null },
  });
});

// Login com e-mail e senha
app.post('/auth/login', async (request, reply) => {
  const { email, password } = request.body as { email: string; password: string };

  const user = await prisma.user.findUnique({
    where: { email },
    include: { stores: true },
  });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return reply.status(401).send({ error: 'E-mail ou senha inválidos.' });
  }

  const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, store: user.stores[0] ?? null },
  };
});

// Retorna dados do usuário logado
app.get('/me', { preHandler: [authenticate] }, async (request) => {
  const payload = request.user as { id: string };
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    include: { stores: true },
  });
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, store: user.stores[0] ?? null };
});

// Lista lojas aprovadas (público)
app.get('/stores', async () => {
  return prisma.store.findMany({
    where: { approved: true },
    orderBy: { name: 'asc' },
  });
});

// Lista ofertas disponíveis (público)
app.get('/offers', async (request) => {
  const { search } = request.query as { search?: string };
  return prisma.storeItem.findMany({
    where: {
      active: true,
      stock: { gt: 0 },
      store: { approved: true },
      ...(search ? { product: { name: { contains: search, mode: 'insensitive' } } } : {}),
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

// Simula carrinho (público)
app.post('/cart/simulate', async (request) => {
  const { latitude, longitude, items } = request.body as {
    latitude: number;
    longitude: number;
    items: CartItemInput[];
  };
  return simulateMultiStoreCart(latitude, longitude, items);
});

// Fecha pedido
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
      passwordHash: await bcrypt.hash('cliente_rapido_123', 10),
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

// Painel Protegido do Lojista: retorna APENAS os pedidos da loja vinculada ao usuário logado
app.get('/my-store/orders', { preHandler: [authenticate] }, async (request, reply) => {
  const payload = request.user as { id: string; role: string };
  if (payload.role !== 'MERCHANT' && payload.role !== 'ADMIN') {
    return reply.status(403).send({ error: 'Acesso restrito a lojistas.' });
  }

  const store = await prisma.store.findFirst({ where: { ownerId: payload.id } });
  if (!store) {
    return reply.status(404).send({ error: 'Nenhuma loja vinculada a esta conta.' });
  }

  const orders = await prisma.subOrder.findMany({
    where: { storeId: store.id },
    include: {
      items: true,
      order: {
        select: {
          deliveryAddress: true,
          deliveryCep: true,
          customer: { select: { name: true, phone: true, email: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return { store, orders };
});

// Painel Protegido do Lojista: atualiza status apenas de pedidos da própria loja
app.patch('/sub-orders/:id/status', { preHandler: [authenticate] }, async (request, reply) => {
  const payload = request.user as { id: string; role: string };
  const { id } = request.params as { id: string };
  const { status } = request.body as { status: SubOrderStatus };

  const subOrder = await prisma.subOrder.findUnique({
    where: { id },
    include: { store: true },
  });

  if (!subOrder) return reply.status(404).send({ error: 'Pedido não encontrado.' });
  if (payload.role !== 'ADMIN' && subOrder.store.ownerId !== payload.id) {
    return reply.status(403).send({ error: 'Você não tem permissão para alterar este pedido.' });
  }

  return prisma.subOrder.update({
    where: { id },
    data: { status },
  });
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
