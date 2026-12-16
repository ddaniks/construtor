import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface TestStepResult {
  id: string;
  name: string;
  module: string;
  passed: boolean;
  durationMs: number;
  message: string;
  checkedFields: Record<string, any>;
}

export async function adminDiagnosticsRoutes(app: FastifyInstance) {
  // Hook global: registra log estruturado no banco para rotas críticas de negócio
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

  // Listar logs recentes para conferência no Admin
  app.get('/api/admin/logs', async (_request, reply) => {
    try {
      const logs = await prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 80,
      });
      return reply.send(logs);
    } catch (err) {
      return reply.status(500).send({ error: 'Erro ao carregar logs de auditoria.' });
    }
  });

  // Limpar histórico de logs
  app.delete('/api/admin/logs', async (_request, reply) => {
    try {
      await prisma.auditLog.deleteMany({});
      return reply.send({ ok: true });
    } catch (err) {
      return reply.status(500).send({ error: 'Erro ao limpar logs.' });
    }
  });

  // Resumo geral do banco de dados
  app.get('/api/admin/summary', async (_request, reply) => {
    try {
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
    } catch (err) {
      return reply.status(500).send({ error: 'Erro ao carregar contadores do banco.' });
    }
  });

  // Executor de testes automatizados de ponta a ponta (API + Conferência no PostgreSQL)
  app.post('/api/admin/run-tests', async (request, reply) => {
    const { suite } = (request.body as { suite?: string }) || {};
    const target = suite || 'ALL';
    const results: TestStepResult[] = [];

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
        results.push({
          id,
          name,
          module,
          passed: false,
          durationMs,
          message: msg,
          checkedFields: {},
        });
        await prisma.auditLog.create({
          data: {
            module: `TEST:${module}`,
            action: name,
            status: 'ERROR',
            durationMs,
            details: msg,
          },
        });
      }
    };

    // TESTE 1: Integridade do Banco, Lojas Únicas e Chaves Pix
    await runTest('DB_HEALTH', 'Integridade do Banco, Lojas Únicas e Chaves Pix', 'BANCO', async () => {
      const stores = await prisma.store.findMany();
      if (stores.length === 0) throw new Error('Nenhuma loja cadastrada no banco.');

      const names = stores.map((s) => s.name.trim().toLowerCase());
      const uniqueNames = new Set(names);
      if (uniqueNames.size !== names.length) {
        throw new Error(`Existem lojas duplicadas no banco (${names.length} registros para ${uniqueNames.size} nomes).`);
      }

      const missingPix = stores.filter((s) => !s.pixKey);
      if (missingPix.length > 0) {
        throw new Error(`Lojas sem chave Pix cadastrada: ${missingPix.map((s) => s.name).join(', ')}`);
      }

      const activeOffers = await prisma.storeItem.count({ where: { active: true, stock: { gt: 0 } } });
      if (activeOffers === 0) throw new Error('Nenhum produto ativo com estoque disponível na vitrine.');

      return {
        message: `${stores.length} lojas únicas verificadas, todas com chave Pix e ${activeOffers} ofertas ativas.`,
        checkedFields: {
          totalLojas: stores.length,
          lojasComPix: stores.length - missingPix.length,
          ofertasAtivas: activeOffers,
        },
      };
    });

    // TESTE 2: Motor de Simulação de Frete e Escolha de Veículo
    await runTest('FREIGHT_ENGINE', 'Motor de Cálculo de Frete & Escolha de Veículo', 'FRETE', async () => {
      const sampleItem = await prisma.storeItem.findFirst({
        where: { active: true, stock: { gt: 0 } },
        include: { store: true, product: true },
      });
      if (!sampleItem) throw new Error('Nenhum item encontrado para simular frete.');

      const res = await app.inject({
        method: 'POST',
        url: '/api/checkout/simulate',
        payload: {
          latitude: -23.4742,
          longitude: -46.6661,
          items: [{ storeItemId: sampleItem.id, quantity: 2 }],
        },
      });
      if (res.statusCode !== 200) throw new Error(`Status HTTP inesperado: ${res.statusCode}`);
      const body = res.json();
      if (!body.groups || body.groups.length !== 1) throw new Error('Agrupamento por loja falhou na simulação.');
      if (typeof body.grandTotal !== 'number' || body.grandTotal <= 0) throw new Error('Total geral inválido.');

      return {
        message: `Simulação OK: ${body.groups[0].storeName} • Veículo ${body.groups[0].vehicleCategory} • Frete R$ ${body.groups[0].freightCost}`,
        checkedFields: {
          storeName: body.groups[0].storeName,
          distanceKm: body.groups[0].distanceKm,
          vehicleCategory: body.groups[0].vehicleCategory,
          freightCost: body.groups[0].freightCost,
          grandTotal: body.grandTotal,
        },
      };
    });

    // TESTE 3: Fluxo Completo Checkout Pix Manual + Confirmação Lojista + Baixa de Estoque
    await runTest('CHECKOUT_PIX', 'Checkout Pix Manual -> Aviso Cliente -> Confirmação Lojista & Estoque', 'PIX', async () => {
      const sampleItem = await prisma.storeItem.findFirst({
        where: { active: true, stock: { gte: 5 } },
        include: { store: true },
      });
      if (!sampleItem) throw new Error('Nenhum item com estoque >= 5 para testar baixa de estoque.');

      const initialStock = sampleItem.stock;

      // 1. Cria pedido via API
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/checkout/confirm',
        payload: {
          customerName: 'Teste Automatizado Pix',
          customerPhone: '11900000000',
          deliveryAddress: 'Rua de Teste E2E, 100',
          deliveryCep: '02611-002',
          paymentMethod: 'PIX_ONLINE',
          items: [{ storeItemId: sampleItem.id, quantity: 1 }],
        },
      });
      if (createRes.statusCode !== 201) {
        throw new Error(`Falha ao criar pedido Pix: ${createRes.body}`);
      }
      const order = createRes.json();
      const sub = order.subOrders?.[0];
      if (!sub || sub.status !== 'AWAITING_PAYMENT') {
        throw new Error(`Status inicial esperado AWAITING_PAYMENT, recebido: ${sub?.status}`);
      }

      // 2. Cliente sinaliza que pagou o Pix
      const notifyRes = await app.inject({
        method: 'PATCH',
        url: `/api/suborders/${sub.id}/notify-pix`,
        payload: { pixProofNote: 'Comprovante Teste E2E' },
      });
      if (notifyRes.statusCode !== 200) throw new Error('Falha ao notificar pagamento Pix pelo cliente.');

      // 3. Lojista confirma recebimento do Pix
      const confirmRes = await app.inject({
        method: 'PATCH',
        url: `/api/merchant/suborders/${sub.id}/confirm-pix`,
      });
      if (confirmRes.statusCode !== 200) throw new Error('Falha ao confirmar recebimento do Pix pelo lojista.');

      // 4. Confere no PostgreSQL se o status virou CONFIRMED e o estoque diminuiu 1 unidade
      const dbSub = await prisma.subOrder.findUnique({ where: { id: sub.id } });
      const dbItemAfter = await prisma.storeItem.findUnique({ where: { id: sampleItem.id } });

      if (dbSub?.status !== 'CONFIRMED') throw new Error(`Banco não atualizou status para CONFIRMED (${dbSub?.status})`);
      if (!dbSub?.customerPixNotified) throw new Error('Campo customerPixNotified não ficou true no banco.');
      if (dbItemAfter?.stock !== initialStock - 1) {
        throw new Error(`Baixa de estoque incorreta: esperado ${initialStock - 1}, encontrado ${dbItemAfter?.stock}`);
      }

      // 5. Limpa dados do teste e restaura estoque original
      await prisma.subOrderItem.deleteMany({ where: { subOrderId: sub.id } });
      await prisma.subOrder.delete({ where: { id: sub.id } });
      await prisma.order.delete({ where: { id: order.id } });
      await prisma.storeItem.update({ where: { id: sampleItem.id }, data: { stock: initialStock } });

      return {
        message: 'Pedido Pix criado, sinalizado pelo cliente, confirmado pelo lojista e estoque baixado/restaurado com sucesso.',
        checkedFields: {
          statusInicial: 'AWAITING_PAYMENT',
          customerPixNotified: true,
          statusFinal: 'CONFIRMED',
          estoqueAntes: initialStock,
          estoquePosBaixa: initialStock - 1,
        },
      };
    });

    // TESTE 4: Checkout Maquininha na Entrega (Crédito Parcelado)
    await runTest('CHECKOUT_CARD', 'Checkout Maquininha na Entrega (Crédito 3x) & Persistência no Banco', 'MAQUININHA', async () => {
      const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gt: 0 } } });
      if (!sampleItem) throw new Error('Item não encontrado.');

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/checkout/confirm',
        payload: {
          customerName: 'Teste Automatizado Cartão',
          customerPhone: '11900000001',
          deliveryAddress: 'Av. Teste Maquininha, 200',
          deliveryCep: '02611-002',
          paymentMethod: 'CARD_DELIVERY',
          cardType: 'CREDIT',
          installments: 3,
          items: [{ storeItemId: sampleItem.id, quantity: 2 }],
        },
      });
      if (createRes.statusCode !== 201) throw new Error(`Erro ao criar pedido na maquininha: ${createRes.body}`);
      const order = createRes.json();
      const subId = order.subOrders?.[0]?.id;

      const dbSub = await prisma.subOrder.findUnique({ where: { id: subId } });
      if (dbSub?.paymentMethod !== 'CARD_DELIVERY') throw new Error('paymentMethod incorreto no banco.');
      if (dbSub?.cardType !== 'CREDIT') throw new Error(`cardType esperado CREDIT, gravado: ${dbSub?.cardType}`);
      if (dbSub?.installments !== 3) throw new Error(`installments esperado 3, gravado: ${dbSub?.installments}`);

      // Limpeza
      await prisma.subOrderItem.deleteMany({ where: { subOrderId: subId } });
      await prisma.subOrder.delete({ where: { id: subId } });
      await prisma.order.delete({ where: { id: order.id } });

      return {
        message: 'Pagamento na maquininha gravado no PostgreSQL com modalidade CREDIT e 3 parcelas.',
        checkedFields: {
          paymentMethod: dbSub.paymentMethod,
          cardType: dbSub.cardType,
          installments: dbSub.installments,
        },
      };
    });

    // TESTE 5: Diário de Obras & Orçamentos
    await runTest('PROJECTS_QUOTES', 'Criação de Obra e Persistência no Banco', 'OBRAS', async () => {
      const testCode = `OBRA-TEST-${Date.now().toString().slice(-4)}`;
      const proj = await prisma.project.create({
        data: {
          code: testCode,
          title: 'Obra Teste Diagnóstico',
          ownerName: 'Auditor Admin',
          cep: '02611-002',
          city: 'São Paulo',
          state: 'SP',
        },
      });
      const found = await prisma.project.findUnique({ where: { code: testCode } });
      if (!found) throw new Error('Obra não encontrada após criação.');
      await prisma.project.delete({ where: { id: proj.id } });

      return {
        message: `Obra ${testCode} criada, consultada e validada no PostgreSQL.`,
        checkedFields: { code: found.code, city: found.city, state: found.state },
      };
    });

    const allPassed = results.every((r) => r.passed);
    return reply.send({
      ok: allPassed,
      total: results.length,
      passedCount: results.filter((r) => r.passed).length,
      failedCount: results.filter((r) => !r.passed).length,
      results,
    });
  });
}
