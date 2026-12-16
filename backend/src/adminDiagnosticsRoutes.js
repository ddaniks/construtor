"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminDiagnosticsRoutes = adminDiagnosticsRoutes;
exports.adminSuperManagementRoutes = adminSuperManagementRoutes;
exports.adminCatalogAndOrdersRoutes = adminCatalogAndOrdersRoutes;
const fastify_1 = require("fastify");
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma = new client_1.PrismaClient();
async function adminDiagnosticsRoutes(app) {
    // Hook global: registra log estruturado no banco para todas as operações de escrita
    app.addHook('onResponse', async (request, reply) => {
        const url = request.url || '';
        if (url.startsWith('/api/admin') ||
            !url.startsWith('/api/') ||
            request.method === 'OPTIONS' ||
            request.method === 'GET') {
            return;
        }
        let moduleName = 'API';
        if (url.includes('/auth'))
            moduleName = 'AUTH';
        else if (url.includes('/checkout'))
            moduleName = 'CHECKOUT';
        else if (url.includes('/notify-pix') || url.includes('/confirm-pix'))
            moduleName = 'PIX';
        else if (url.includes('/merchant'))
            moduleName = 'LOJISTA';
        else if (url.includes('/projects') || url.includes('/quotes'))
            moduleName = 'OBRAS';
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
        }
        catch (_) { }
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
        const { suite } = request.body || {};
        const target = suite || 'ALL';
        const results = [];
        const runTest = async (id, name, module, fn) => {
            if (target !== 'ALL' && target !== id)
                return;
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
            }
            catch (err) {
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
            if (stores.length === 0)
                throw new Error('Nenhuma loja cadastrada no banco.');
            const names = stores.map((s) => s.name.trim().toLowerCase());
            if (new Set(names).size !== names.length)
                throw new Error('Existem lojas duplicadas no banco.');
            const missingPix = stores.filter((s) => !s.pixKey);
            if (missingPix.length > 0)
                throw new Error(`Lojas sem chave Pix: ${missingPix.map((s) => s.name).join(', ')}`);
            const activeOffers = await prisma.storeItem.count({ where: { active: true, stock: { gt: 0 } } });
            return {
                message: `${stores.length} lojas únicas verificadas com chave Pix e ${activeOffers} ofertas ativas.`,
                checkedFields: { totalLojas: stores.length, lojasComPix: stores.length, ofertasAtivas: activeOffers },
            };
        });
        // 2. ONBOARDING LOJISTA + LOJA + PRODUTO + VITRINE
        await runTest('MERCHANT_ONBOARDING', 'Cadastro Lojista -> Criação Loja -> Produto -> Vitrine (com Faxina)', 'LOJISTA', async () => {
            const stamp = Date.now();
            const hash = await bcryptjs_1.default.hash('Teste@2026', 10);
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
            if (items.length === 0)
                throw new Error('Nenhum item encontrado para simular carrinho.');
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
            if (res.statusCode !== 200 || !body.groups?.length)
                throw new Error('Falha na simulação multi-loja do carrinho.');
            return {
                message: `Carrinho com ${items.length} item(ns) agrupado em ${body.groups.length} depósito(s) • Total R$ ${body.grandTotal}`,
                checkedFields: {
                    depositosEnvolvidos: body.groups.length,
                    veiculos: body.groups.map((g) => `${g.storeName}: ${g.vehicleCategory}`),
                    grandTotal: body.grandTotal,
                },
            };
        });
        // 4. CHECKOUT PIX + CONFIRMAÇÃO LOJISTA + BAIXA DE ESTOQUE
        await runTest('CHECKOUT_PIX', 'Checkout Pix -> Aviso Cliente -> Confirmação Lojista & Estoque', 'PIX', async () => {
            const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gte: 5 } } });
            if (!sampleItem)
                throw new Error('Nenhum item com estoque >= 5.');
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
            if (createRes.statusCode !== 201)
                throw new Error(`Erro ao criar pedido: ${createRes.body}`);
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
            if (dbSub?.status !== 'CONFIRMED')
                throw new Error('Status não mudou para CONFIRMED no banco.');
            if (dbItemAfter?.stock !== initialStock - 1)
                throw new Error('Estoque não foi baixado corretamente.');
            return {
                message: 'Fluxo completo Pix + baixa de estoque validado e limpo.',
                checkedFields: { statusFinal: 'CONFIRMED', estoqueAntes: initialStock, estoqueDepois: initialStock - 1 },
            };
        });
        // 5. CHECKOUT MAQUININHA PARCELADA
        await runTest('CHECKOUT_CARD', 'Maquininha na Entrega (Crédito 3x) no Banco', 'MAQUININHA', async () => {
            const sampleItem = await prisma.storeItem.findFirst({ where: { active: true, stock: { gt: 0 } } });
            if (!sampleItem)
                throw new Error('Item não encontrado.');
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
            if (!sampleItem)
                throw new Error('Oferta não encontrada para gerar orçamento.');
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
            const checked = {};
            for (const route of routes) {
                try {
                    const resp = await fetch(`http://127.0.0.1:3000${route}`);
                    checked[route] = resp.status;
                    if (resp.status >= 400) {
                        throw new Error(`Tela ${route} retornou erro HTTP ${resp.status}`);
                    }
                }
                catch (err) {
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
// ============================================================================
// EXTENSÃO SUPER ADMIN: FINANCEIRO, RELATÓRIOS, USUÁRIOS, DEPÓSITOS & SENHAS
// ============================================================================
async function adminSuperManagementRoutes(app) {
    // 1. Relatório Financeiro Global com Filtros (Loja, Cliente, Data Início, Data Fim, Status)
    app.get('/api/admin/financials', async (request, reply) => {
        const q = request.query || {};
        const where = {};
        if (q.storeId && q.storeId !== 'ALL')
            where.storeId = q.storeId;
        if (q.status && q.status !== 'ALL')
            where.status = q.status;
        if (q.dateFrom || q.dateTo) {
            where.createdAt = {};
            if (q.dateFrom)
                where.createdAt.gte = new Date(`${q.dateFrom}T00:00:00.000Z`);
            if (q.dateTo)
                where.createdAt.lte = new Date(`${q.dateTo}T23:59:59.999Z`);
        }
        if (q.customerQuery && q.customerQuery.trim()) {
            const term = q.customerQuery.trim();
            where.order = {
                OR: [
                    { customerName: { contains: term, mode: 'insensitive' } },
                    { customer: { name: { contains: term, mode: 'insensitive' } } },
                    { customer: { email: { contains: term, mode: 'insensitive' } } },
                ],
            };
        }
        const subOrders = await prisma.subOrder.findMany({
            where,
            include: {
                store: { select: { id: true, name: true, cnpj: true, pixKey: true } },
                items: true,
                order: {
                    include: {
                        customer: { select: { id: true, name: true, email: true, phone: true } },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const activeSubs = subOrders.filter((s) => s.status !== 'CANCELED');
        const grossRevenue = activeSubs.reduce((acc, s) => acc + s.subtotal + s.freightCost, 0);
        const productsRevenue = activeSubs.reduce((acc, s) => acc + s.subtotal, 0);
        const freightRevenue = activeSubs.reduce((acc, s) => acc + s.freightCost, 0);
        const confirmedRevenue = activeSubs
            .filter((s) => ['CONFIRMED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(s.status))
            .reduce((acc, s) => acc + s.subtotal + s.freightCost, 0);
        const awaitingPaymentRevenue = activeSubs
            .filter((s) => s.status === 'AWAITING_PAYMENT')
            .reduce((acc, s) => acc + s.subtotal + s.freightCost, 0);
        // Agrupamento por loja
        const byStoreMap = new Map();
        for (const s of activeSubs) {
            const cur = byStoreMap.get(s.storeId) || {
                storeId: s.storeId,
                storeName: s.store?.name || 'Depósito',
                cnpj: s.store?.cnpj || '',
                ordersCount: 0,
                productsTotal: 0,
                freightTotal: 0,
                totalSold: 0,
            };
            cur.ordersCount += 1;
            cur.productsTotal += s.subtotal;
            cur.freightTotal += s.freightCost;
            cur.totalSold += s.subtotal + s.freightCost;
            byStoreMap.set(s.storeId, cur);
        }
        return reply.send({
            kpis: {
                totalSubOrders: activeSubs.length,
                grossRevenue,
                productsRevenue,
                freightRevenue,
                confirmedRevenue,
                awaitingPaymentRevenue,
                averageTicket: activeSubs.length > 0 ? grossRevenue / activeSubs.length : 0,
            },
            byStore: Array.from(byStoreMap.values()).sort((a, b) => b.totalSold - a.totalSold),
            subOrders,
        });
    });
    // 2. Listar todos os Usuários com histórico de compras, lojas e total gasto
    app.get('/api/admin/users', async (_request, reply) => {
        const users = await prisma.user.findMany({
            include: {
                stores: { select: { id: true, name: true, approved: true } },
                orders: {
                    include: {
                        subOrders: {
                            include: {
                                store: { select: { id: true, name: true } },
                                items: true,
                            },
                        },
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const enriched = users.map((u) => {
            const allSubs = u.orders.flatMap((o) => o.subOrders);
            const validSubs = allSubs.filter((s) => s.status !== 'CANCELED');
            const totalSpent = validSubs.reduce((acc, s) => acc + s.subtotal + s.freightCost, 0);
            const storesBought = Array.from(new Set(validSubs.map((s) => s.store?.name).filter(Boolean)));
            return {
                id: u.id,
                name: u.name,
                email: u.email,
                phone: u.phone,
                document: u.document,
                role: u.role,
                createdAt: u.createdAt,
                stores: u.stores,
                ordersCount: u.orders.length,
                totalSpent,
                storesBought,
                orders: u.orders,
            };
        });
        return reply.send(enriched);
    });
    // 3. Editar dados de um Usuário (nome, e-mail, telefone, documento, papel)
    app.patch('/api/admin/users/:id', async (request, reply) => {
        const { id } = request.params;
        const body = request.body || {};
        try {
            const updated = await prisma.user.update({
                where: { id },
                data: {
                    ...(body.name ? { name: String(body.name).trim() } : {}),
                    ...(body.email ? { email: String(body.email).trim().toLowerCase() } : {}),
                    ...(body.phone ? { phone: String(body.phone).trim() } : {}),
                    ...(body.document !== undefined ? { document: body.document || null } : {}),
                    ...(body.role ? { role: body.role } : {}),
                },
            });
            return reply.send({ ok: true, user: updated });
        }
        catch (err) {
            return reply.status(400).send({ error: err?.message || 'Erro ao atualizar usuário.' });
        }
    });
    // 4. Redefinir senha direta OU gerar link temporário de redefinição para envio por e-mail/WhatsApp
    app.post('/api/admin/users/:id/reset-password', async (request, reply) => {
        const { id } = request.params;
        const { newPassword, mode } = request.body || {};
        const user = await prisma.user.findUnique({ where: { id } });
        if (!user)
            return reply.status(404).send({ error: 'Usuário não encontrado.' });
        if (mode === 'LINK') {
            const tempPass = `Construtor@${Math.floor(1000 + Math.random() * 9000)}`;
            const hash = await bcryptjs_1.default.hash(tempPass, 10);
            await prisma.user.update({ where: { id }, data: { passwordHash: hash } });
            const resetLink = `http://localhost:3000/login?email=${encodeURIComponent(user.email)}&temp=${encodeURIComponent(tempPass)}`;
            await prisma.auditLog.create({
                data: {
                    module: 'ADMIN_SUPPORT',
                    action: `LINK_REDEFINICAO_SENHA (${user.email})`,
                    status: 'SUCCESS',
                    details: `Senha provisória gerada e link pronto para envio ao cliente/lojista.`,
                    metadata: JSON.stringify({ email: user.email, resetLink }),
                },
            });
            return reply.send({
                ok: true,
                email: user.email,
                tempPassword: tempPass,
                resetLink,
                message: `Link e senha provisória (${tempPass}) gerados para ${user.email}!`,
            });
        }
        if (!newPassword || newPassword.length < 6) {
            return reply.status(400).send({ error: 'Informe uma nova senha com pelo menos 6 caracteres.' });
        }
        const hash = await bcryptjs_1.default.hash(newPassword, 10);
        await prisma.user.update({ where: { id }, data: { passwordHash: hash } });
        await prisma.auditLog.create({
            data: {
                module: 'ADMIN_SUPPORT',
                action: `SENHA_REDEFINIDA_ADMIN (${user.email})`,
                status: 'SUCCESS',
                details: 'Senha alterada manualmente pelo Super Admin.',
            },
        });
        return reply.send({ ok: true, message: `Senha de ${user.email} redefinida com sucesso!` });
    });
    // 5. Listar todos os Depósitos com vendas, pedidos e dados cadastrais completos
    app.get('/api/admin/stores-detail', async (_request, reply) => {
        const stores = await prisma.store.findMany({
            include: {
                owner: { select: { id: true, name: true, email: true, phone: true } },
                items: true,
                subOrders: {
                    include: {
                        items: true,
                        order: {
                            include: {
                                customer: { select: { id: true, name: true, email: true, phone: true } },
                            },
                        },
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
            orderBy: { createdAt: 'asc' },
        });
        const enriched = stores.map((st) => {
            const validSubs = st.subOrders.filter((s) => s.status !== 'CANCELED');
            const totalSold = validSubs.reduce((acc, s) => acc + s.subtotal + s.freightCost, 0);
            return {
                ...st,
                activeOffersCount: st.items.filter((i) => i.active).length,
                ordersCount: validSubs.length,
                totalSold,
            };
        });
        return reply.send(enriched);
    });
    // 6. Editar / Validar Depósito (CNPJ, Nome, Chave Pix, Aprovação, Regras)
    app.patch('/api/admin/stores/:id', async (request, reply) => {
        const { id } = request.params;
        const body = request.body || {};
        try {
            const updated = await prisma.store.update({
                where: { id },
                data: {
                    ...(body.name ? { name: String(body.name).trim() } : {}),
                    ...(body.cnpj ? { cnpj: String(body.cnpj).trim() } : {}),
                    ...(body.address ? { address: String(body.address).trim() } : {}),
                    ...(body.cep ? { cep: String(body.cep).trim() } : {}),
                    ...(body.pixKey !== undefined ? { pixKey: body.pixKey || null } : {}),
                    ...(body.pixHolder !== undefined ? { pixHolder: body.pixHolder || null } : {}),
                    ...(body.approved !== undefined ? { approved: Boolean(body.approved) } : {}),
                },
            });
            return reply.send({ ok: true, store: updated });
        }
        catch (err) {
            return reply.status(400).send({ error: err?.message || 'Erro ao atualizar depósito.' });
        }
    });
}
async function adminCatalogAndOrdersRoutes(app) {
    app.get('/api/admin/products', async (_request, reply) => {
        const products = await prisma.product.findMany({
            include: { storeItems: { include: { store: { select: { id: true, name: true } } } } },
            orderBy: { name: 'asc' },
        });
        return reply.send(products.map((p) => ({ ...p, items: p.storeItems })));
    });
    app.patch('/api/admin/products/:id', async (request, reply) => {
        const { id } = request.params;
        const b = request.body || {};
        const updated = await prisma.product.update({
            where: { id },
            data: {
                ...(b.name ? { name: String(b.name).trim() } : {}),
                ...(b.category ? { category: String(b.category).trim() } : {}),
                ...(b.unit ? { unit: String(b.unit).trim() } : {}),
                ...(b.weightKg !== undefined ? { weightKg: Number(b.weightKg) || 1 } : {}),
                ...(b.minVehicle ? { minVehicle: b.minVehicle } : {}),
            },
        });
        return reply.send({ ok: true, product: updated });
    });
    app.patch('/api/admin/store-items/:id', async (request, reply) => {
        const { id } = request.params;
        const b = request.body || {};
        const updated = await prisma.storeItem.update({
            where: { id },
            data: { ...(b.active !== undefined ? { active: Boolean(b.active) } : {}) },
        });
        return reply.send({ ok: true, item: updated });
    });
    app.get('/api/admin/orders', async (_request, reply) => {
        const orders = await prisma.order.findMany({
            include: {
                customer: { select: { id: true, name: true, email: true, phone: true } },
                subOrders: { include: { store: { select: { id: true, name: true } }, items: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        return reply.send(orders);
    });
    app.get('/api/admin/projects', async (_request, reply) => {
        const projects = await prisma.project.findMany({
            include: { stages: { orderBy: { order: 'asc' } }, quotes: true },
            orderBy: { createdAt: 'desc' },
        });
        return reply.send(projects);
    });
}
//# sourceMappingURL=adminDiagnosticsRoutes.js.map