import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function adminDiagnosticsRoutes(app: FastifyInstance) {
  app.addHook('onResponse', async (request, reply) => {
    const url = request.url || '';
    if (
      url.startsWith('/api/admin') ||
      !url.startsWith('/api/') ||
      request.method === 'OPTIONS' ||
      request.method === 'GET'
    ) {
      return;
    }

    let moduleName = 'API';
    if (url.includes('/auth')) moduleName = 'AUTH';
    else if (url.includes('/checkout')) moduleName = 'CHECKOUT';
    else if (url.includes('/notify-pix') || url.includes('/confirm-pix')) moduleName = 'PIX';
    else if (url.includes('/merchant')) moduleName = 'LOJISTA';
    else if (url.includes('/projects') || url.includes('/quotes')) moduleName = 'OBRAS';

    const status = reply.statusCode >= 200 && reply.statusCode < 400 ? 'SUCCESS' : 'ERROR';
    const durationMs = Math.round(reply.elapsedTime || 0);

    try {
      await prisma.auditLog.create({
        data: {
          module: moduleName,
          action: `${request.method} ${url}`,
          status,
          durationMs,
          details: `HTTP ${reply.statusCode}`,
          metadata: request.body ? JSON.stringify(request.body).slice(0, 600) : null,
        },
      });
    } catch (_) {}
  });

  app.get('/api/admin/logs', async (_request, reply) => {
    const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 80 });
    return reply.send(logs);
  });

  app.delete('/api/admin/logs', async (_request, reply) => {
    await prisma.auditLog.deleteMany({});
    return reply.send({ ok: true });
  });

  app.get('/api/admin/summary', async (_request, reply) => {
    const [users, stores, products, storeItems, orders, subOrders, projects, quotes, logs] = await Promise.all([
      prisma.user.count(),
      prisma.store.count(),
      prisma.product.count(),
      prisma.storeItem.count(),
      prisma.order.count(),
      prisma.subOrder.count(),
      prisma.project.count(),
      prisma.quote.count(),
      prisma.auditLog.count(),
    ]);
    return reply.send({ users, stores, products, storeItems, orders, subOrders, projects, quotes, logs });
  });

  app.post('/api/admin/run-tests', async (request, reply) => {
    const { suite } = (request.body as { suite?: string }) || {};
    const target = suite || 'ALL';
    const results: any[] = [];

    const runTest = async (
      id: string,
      name: string,
      module: string,
      fn: () => Promise<{ message: string; checkedFields: Record<string, any> }>
    ) => {
      if (target !== 'ALL' && target !== id) return;
      const start = Date.now();
      try {
        const out = await fn();
        const durationMs = Date.now() - start;
        results.push({ id, name, module, passed: true, durationMs, ...out });
        await prisma.auditLog.create({
          data: {
            module: `TEST:${module}`,
            action: name,
            status: 'SUCCESS',
            durationMs,
            details: out.message,
            metadata: JSON.stringify(out.checkedFields),
          },
        });
      } catch (err: any) {
        const durationMs = Date.now() - start;
        const msg = err?.message || 'Falha desconhecida';
        results.push({ id, name, module, passed: false, durationMs, message: msg, checkedFields: {} });
        await prisma.auditLog.create({
          data: { module: `TEST:${module}`, action: name, status: 'ERROR', durationMs, details: msg },
        });
      }
    };

    await runTest('DB_HEALTH', 'Integridade do Banco, Lojas Únicas e Chaves Pix', 'BANCO', async () => {
      const stores = await prisma.store.findMany();
      if (stores.length === 0) throw new Error('Nenhuma loja cadastrada no banco.');
      const names = stores.map((s) => s.name.trim().toLowerCase());
      if (new Set(names).size !== names.length) throw new Error('Existem lojas duplicadas no banco.');
      const missingPix = stores.filter((s) => !s.pixKey);
      if (missingPix.length > 0) throw new Error(`Lojas sem chave Pix: ${missingPix.map((s) => s.name).join(', ')}`);
      const activeOffers = await prisma.storeItem.count({ where: { active: true, stock: { gt: 0 } } });
      return {
        message: `${stores.length} lojas únicas verificadas com chave Pix e ${activeOffers} ofertas ativas.`,
        checkedFields: { totalLojas: stores.length, lojasComPix: stores.length, ofertasAtivas: activeOffers },
      };
    });

    await runTest('FREIGHT_ENGINE', 'Motor de Cálculo de Frete & Escolha de Veículo', 'FRETE', async () => {
      const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gt: 0 } } });
      if (!sampleItem) throw new Error('Nenhum item encontrado.');
      const res = await app.inject({
        method: 'POST',
        url: '/api/checkout/simulate',
        payload: { latitude: -23.4742, longitude: -46.6661, items: [{ storeItemId: sampleItem.id, quantity: 2 }] },
      });
      const body = res.json();
      if (res.statusCode !== 200 || !body.groups?.length) throw new Error('Falha na simulação de frete.');
      return {
        message: `Simulação OK: ${body.groups[0].storeName} • Veículo ${body.groups[0].vehicleCategory}`,
        checkedFields: {
          storeName: body.groups[0].storeName,
          vehicleCategory: body.groups[0].vehicleCategory,
          freightCost: body.groups[0].freightCost,
          grandTotal: body.grandTotal,
        },
      };
    });

    await runTest('CHECKOUT_PIX', 'Checkout Pix -> Aviso Cliente -> Confirmação Lojista & Baixa de Estoque', 'PIX', async () => {
      const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gte: 5 } } });
      if (!sampleItem) throw new Error('Nenhum item com estoque >= 5.');
      const initialStock = sampleItem.stock;

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/checkout/confirm',
        payload: {
          customerName: 'Teste QA Pix',
          customerPhone: '11900000000',
          deliveryAddress: 'Rua Teste QA, 10',
          deliveryCep: '02611-002',
          paymentMethod: 'PIX_ONLINE',
          items: [{ storeItemId: sampleItem.id, quantity: 1 }],
        },
      });
      if (createRes.statusCode !== 201) throw new Error(`Erro ao criar pedido: ${createRes.body}`);
      const order = createRes.json();
      const sub = order.subOrders[0];

      await app.inject({ method: 'PATCH', url: `/api/suborders/${sub.id}/notify-pix`, payload: { pixProofNote: 'QA' } });
      await app.inject({ method: 'PATCH', url: `/api/merchant/suborders/${sub.id}/confirm-pix` });

      const dbSub = await prisma.subOrder.findUnique({ where: { id: sub.id } });
      const dbItemAfter = await prisma.storeItem.findUnique({ where: { id: sampleItem.id } });

      if (dbSub?.status !== 'CONFIRMED') throw new Error('Status não mudou para CONFIRMED no banco.');
      if (dbItemAfter?.stock !== initialStock - 1) throw new Error('Estoque não foi baixado corretamente.');

      await prisma.subOrderItem.deleteMany({ where: { subOrderId: sub.id } });
      await prisma.subOrder.delete({ where: { id: sub.id } });
      await prisma.order.delete({ where: { id: order.id } });
      await prisma.storeItem.update({ where: { id: sampleItem.id }, data: { stock: initialStock } });

      return {
        message: 'Fluxo completo Pix + baixa de estoque validado e limpo.',
        checkedFields: { statusFinal: 'CONFIRMED', estoqueAntes: initialStock, estoqueDepois: initialStock - 1 },
      };
    });

    await runTest('CHECKOUT_CARD', 'Maquininha na Entrega (Crédito 3x) no Banco', 'MAQUININHA', async () => {
      const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gt: 0 } } });
      if (!sampleItem) throw new Error('Item não encontrado.');
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/checkout/confirm',
        payload: {
          customerName: 'Teste QA Cartão',
          customerPhone: '11900000001',
          deliveryAddress: 'Av Teste QA, 20',
          deliveryCep: '02611-002',
          paymentMethod: 'CARD_DELIVERY',
          cardType: 'CREDIT',
          installments: 3,
          items: [{ storeItemId: sampleItem.id, quantity: 2 }],
        },
      });
      const order = createRes.json();
      const subId = order.subOrders[0].id;
      const dbSub = await prisma.subOrder.findUnique({ where: { id: subId } });
      if (dbSub?.cardType !== 'CREDIT' || dbSub?.installments !== 3) throw new Error(`Esperado CREDIT/3x, gravado no banco: cardType=${dbSub?.cardType}, installments=${dbSub?.installments}`);

      await prisma.subOrderItem.deleteMany({ where: { subOrderId: subId } });
      await prisma.subOrder.delete({ where: { id: subId } });
      await prisma.order.delete({ where: { id: order.id } });

      return {
        message: 'Modalidade CREDIT e 3x gravadas com sucesso.',
        checkedFields: { paymentMethod: dbSub.paymentMethod, cardType: dbSub.cardType, installments: dbSub.installments },
      };
    });

    return reply.send({
      ok: results.every((r) => r.passed),
      total: results.length,
      passedCount: results.filter((r) => r.passed).length,
      failedCount: results.filter((r) => !r.passed).length,
      results,
    });
  });
}
