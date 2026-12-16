import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function adminDiagnosticsRoutes(app: FastifyInstance) {
  // Hook global: registra log estruturado no banco para todas as operações de escrita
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
    const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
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
            metadata: JSON.stringify(out.checkedFields).slice(0, 600),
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

    // 1. BANCO & INTEGRIDADE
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

    // 2. ONBOARDING LOJISTA + LOJA + PRODUTO + VITRINE
    await runTest('MERCHANT_ONBOARDING', 'Cadastro Lojista -> Criação Loja -> Produto -> Vitrine (com Faxina)', 'LOJISTA', async () => {
      const stamp = Date.now();
      const hash = await bcrypt.hash('Teste@2026', 10);

      const merchant = await prisma.user.create({
        data: {
          name: `Lojista QA ${stamp}`,
          email: `lojista.qa.${stamp}@construtor.com.br`,
          phone: '11988887777',
          passwordHash: hash,
          role: 'MERCHANT',
        },
      });

      const store = await prisma.store.create({
        data: {
          ownerId: merchant.id,
          name: `Depósito QA Teste ${stamp}`,
          cnpj: `${stamp}000199`,
          cep: '02611-002',
          address: 'Av. Teste Onboarding, 500',
          latitude: -23.4742,
          longitude: -46.6661,
          pixKey: `pix.${stamp}@teste.com.br`,
          pixHolder: `Depósito QA ${stamp}`,
          approved: true,
        },
      });

      const product = await prisma.product.create({
        data: {
          name: `Argamassa QA Teste ${stamp}`,
          category: 'Argamassas e Rejuntes',
          unit: 'Saco 20kg',
          weightKg: 20,
          minVehicle: 'MOTO',
          curated: true,
          createdByStoreId: store.id,
        },
      });

      const storeItem = await prisma.storeItem.create({
        data: {
          storeId: store.id,
          productId: product.id,
          price: 29.9,
          stock: 40,
          active: true,
        },
      });

      // Confere no banco se o vínculo Loja -> Produto -> Estoque ficou íntegro
      const dbCheck = await prisma.storeItem.findUnique({
        where: { id: storeItem.id },
        include: { store: true, product: true },
      });

      // Faxina completa
      await prisma.storeItem.delete({ where: { id: storeItem.id } });
      await prisma.product.delete({ where: { id: product.id } });
      await prisma.store.delete({ where: { id: store.id } });
      await prisma.user.delete({ where: { id: merchant.id } });

      if (!dbCheck || dbCheck.price !== 29.9 || dbCheck.store.approved !== true) {
        throw new Error('Falha ao validar loja, produto ou preço cadastrado.');
      }

      return {
        message: 'Ciclo completo de Lojista, Loja aprovada, Produto e Oferta validado e removido do banco.',
        checkedFields: {
          lojistaCriado: merchant.email,
          lojaAprovada: dbCheck.store.approved,
          produto: dbCheck.product.name,
          preco: dbCheck.price,
          estoque: dbCheck.stock,
        },
      };
    });

    // 3. CARRINHO MULTI-LOJA & MOTOR DE FRETE
    await runTest('CART_FREIGHT', 'Carrinho Multi-Loja, Agrupamento & Cálculo de Frete', 'CARRINHO', async () => {
      const items = await prisma.storeItem.findMany({
        where: { active: true, stock: { gt: 0 } },
        take: 2,
        include: { store: true },
      });
      if (items.length === 0) throw new Error('Nenhum item encontrado para simular carrinho.');

      const res = await app.inject({
        method: 'POST',
        url: '/api/checkout/simulate',
        payload: {
          latitude: -23.4742,
          longitude: -46.6661,
          items: items.map((it) => ({ storeItemId: it.id, quantity: 2 })),
        },
      });
      const body = res.json();
      if (res.statusCode !== 200 || !body.groups?.length) throw new Error('Falha na simulação multi-loja do carrinho.');

      return {
        message: `Carrinho com ${items.length} item(ns) agrupado em ${body.groups.length} depósito(s) • Total R$ ${body.grandTotal}`,
        checkedFields: {
          depositosEnvolvidos: body.groups.length,
          veiculos: body.groups.map((g: any) => `${g.storeName}: ${g.vehicleCategory}`),
          grandTotal: body.grandTotal,
        },
      };
    });

    // 4. CHECKOUT PIX + CONFIRMAÇÃO LOJISTA + BAIXA DE ESTOQUE
    await runTest('CHECKOUT_PIX', 'Checkout Pix -> Aviso Cliente -> Confirmação Lojista & Estoque', 'PIX', async () => {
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

      await prisma.subOrderItem.deleteMany({ where: { subOrderId: sub.id } });
      await prisma.subOrder.delete({ where: { id: sub.id } });
      await prisma.order.delete({ where: { id: order.id } });
      await prisma.storeItem.update({ where: { id: sampleItem.id }, data: { stock: initialStock } });

      if (dbSub?.status !== 'CONFIRMED') throw new Error('Status não mudou para CONFIRMED no banco.');
      if (dbItemAfter?.stock !== initialStock - 1) throw new Error('Estoque não foi baixado corretamente.');

      return {
        message: 'Fluxo completo Pix + baixa de estoque validado e limpo.',
        checkedFields: { statusFinal: 'CONFIRMED', estoqueAntes: initialStock, estoqueDepois: initialStock - 1 },
      };
    });

    // 5. CHECKOUT MAQUININHA PARCELADA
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

      await prisma.subOrderItem.deleteMany({ where: { subOrderId: subId } });
      await prisma.subOrder.delete({ where: { id: subId } });
      await prisma.order.delete({ where: { id: order.id } });

      if (dbSub?.cardType !== 'CREDIT' || dbSub?.installments !== 3) {
        throw new Error(`Esperado CREDIT/3x, gravado no banco: cardType=${dbSub?.cardType}, installments=${dbSub?.installments}`);
      }

      return {
        message: 'Modalidade CREDIT e 3x gravadas com sucesso.',
        checkedFields: { paymentMethod: dbSub.paymentMethod, cardType: dbSub.cardType, installments: dbSub.installments },
      };
    });

    // 6. ORÇAMENTO COMPARTILHÁVEL & DADOS PARA PDF
    await runTest('QUOTES_PDF', 'Criação de Orçamento, Consulta por Código & Dados de PDF', 'ORCAMENTO', async () => {
      const sampleItem = await prisma.storeItem.findFirst({
        where: { active: true },
        include: { store: true, product: true },
      });
      if (!sampleItem) throw new Error('Oferta não encontrada para gerar orçamento.');

      const quoteCode = `ORC-QA-${Date.now().toString().slice(-5)}`;
      const created = await prisma.quote.create({
        data: {
          code: quoteCode,
          title: 'Orçamento QA Fundação & Alvenaria',
          authorName: 'Pedreiro QA',
          notes: 'Teste automatizado de geração de orçamento e dados de PDF',
          totalAmount: sampleItem.price * 5,
          items: {
            create: [
              {
                offerId: sampleItem.id,
                productName: sampleItem.product.name,
                category: sampleItem.product.category,
                storeId: sampleItem.storeId,
                storeName: sampleItem.store.name,
                unitPrice: sampleItem.price,
                quantity: 5,
              },
            ],
          },
        },
        include: { items: true },
      });

      const fetched = await prisma.quote.findUnique({
        where: { code: quoteCode },
        include: { items: true },
      });

      await prisma.quoteItem.deleteMany({ where: { quoteId: created.id } });
      await prisma.quote.delete({ where: { id: created.id } });

      if (!fetched || fetched.items.length !== 1 || fetched.totalAmount !== sampleItem.price * 5) {
        throw new Error('Falha ao recuperar os itens e totais do orçamento para o PDF.');
      }

      return {
        message: `Orçamento ${quoteCode} criado, consultado com ${fetched.items.length} item(ns) e pronto para PDF.`,
        checkedFields: {
          codigo: fetched.code,
          titulo: fetched.title,
          itensNoPdf: fetched.items.length,
          valorTotal: fetched.totalAmount,
        },
      };
    });

    // 7. SISTEMA DE OBRAS (CRIAÇÃO + ETAPAS + VÍNCULO DE ORÇAMENTO)
    await runTest('PROJECTS_FLOW', 'Diário de Obras (Obra + Etapas + Orçamento Vinculado)', 'OBRAS', async () => {
      const projCode = `OBRA-QA-${Date.now().toString().slice(-4)}`;
      const project = await prisma.project.create({
        data: {
          code: projCode,
          title: 'Residência QA Teste',
          ownerName: 'Cliente Obra QA',
          builderName: 'Mestre João QA',
          cep: '02611-002',
          city: 'São Paulo',
          state: 'SP',
          budgetLimit: 15000,
          stages: {
            create: [
              { name: 'Fundação e Alicerce', status: 'DONE', order: 1 },
              { name: 'Alvenaria e Laje', status: 'IN_PROGRESS', order: 2 },
            ],
          },
        },
        include: { stages: true },
      });

      const quote = await prisma.quote.create({
        data: {
          code: `ORC-OBRA-${Date.now().toString().slice(-4)}`,
          title: 'Material Etapa Alvenaria',
          totalAmount: 1250,
          projectId: project.id,
        },
      });

      const dbProj = await prisma.project.findUnique({
        where: { id: project.id },
        include: { stages: true, quotes: true },
      });

      await prisma.quote.delete({ where: { id: quote.id } });
      await prisma.projectStage.deleteMany({ where: { projectId: project.id } });
      await prisma.project.delete({ where: { id: project.id } });

      if (!dbProj || dbProj.stages.length !== 2 || dbProj.quotes.length !== 1) {
        throw new Error('Falha ao validar etapas ou vínculo de orçamento na obra.');
      }

      return {
        message: `Obra ${projCode} validada com ${dbProj.stages.length} etapas e R$ ${dbProj.quotes[0].totalAmount} vinculados.`,
        checkedFields: {
          codigoObra: dbProj.code,
          etapasGravadas: dbProj.stages.length,
          orcamentosVinculados: dbProj.quotes.length,
          orcamentoLimite: dbProj.budgetLimit,
        },
      };
    });

    // 8. SAÚDE DE TODAS AS TELAS DO FRONT-END (NEXT.JS)
    await runTest('PAGES_HEALTH', 'Verificação de Renderização de Todas as Telas (Front-End)', 'TELAS', async () => {
      const routes = ['/', '/checkout', '/lojista', '/pedidos-lojista', '/orcamentos', '/admin', '/login'];
      const checked: Record<string, any> = {};

      for (const route of routes) {
        try {
          const resp = await fetch(`http://127.0.0.1:3000${route}`);
          checked[route] = resp.status;
          if (resp.status >= 400) {
            throw new Error(`Tela ${route} retornou erro HTTP ${resp.status}`);
          }
        } catch (err: any) {
          throw new Error(`Falha ao acessar tela ${route}: ${err?.message || 'Front-end offline na porta 3000'}`);
        }
      }

      return {
        message: `Todas as ${routes.length} telas do aplicativo responderam HTTP 200 OK sem erro.`,
        checkedFields: checked,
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
