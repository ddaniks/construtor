"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkoutAndAuthRoutes = checkoutAndAuthRoutes;
const fastify_1 = require("fastify");
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const checkoutService_1 = require("./services/checkoutService");
const prisma = new client_1.PrismaClient();
async function checkoutAndAuthRoutes(app) {
    // =========================================================
    // 1. AUTENTICAÇÃO JWT (CLIENTE, PEDREIRO E LOJISTA)
    // =========================================================
    app.post('/api/auth/register', async (request, reply) => {
        try {
            const { name, email, phone, password, role, document } = request.body;
            if (!name || !email || !password) {
                return reply.status(400).send({ error: 'Nome, e-mail e senha são obrigatórios.' });
            }
            const existing = await prisma.user.findUnique({ where: { email: String(email).trim().toLowerCase() } });
            if (existing) {
                return reply.status(409).send({ error: 'Este e-mail já está cadastrado.' });
            }
            const passwordHash = await bcryptjs_1.default.hash(String(password), 10);
            const user = await prisma.user.create({
                data: {
                    name: String(name).trim(),
                    email: String(email).trim().toLowerCase(),
                    phone: String(phone || '11999999999').trim(),
                    document: document ? String(document).trim() : null,
                    passwordHash,
                    role: role === 'MERCHANT' ? client_1.UserRole.MERCHANT : client_1.UserRole.CUSTOMER,
                },
                include: { stores: true },
            });
            const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
            return reply.status(201).send({
                token,
                user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, stores: user.stores },
            });
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Erro ao criar conta.' });
        }
    });
    app.post('/api/auth/login', async (request, reply) => {
        try {
            const { email, password } = request.body;
            const user = await prisma.user.findUnique({
                where: { email: String(email || '').trim().toLowerCase() },
                include: { stores: true },
            });
            if (!user) {
                return reply.status(401).send({ error: 'E-mail ou senha inválidos.' });
            }
            const valid = await bcryptjs_1.default.compare(String(password || ''), user.passwordHash);
            if (!valid) {
                return reply.status(401).send({ error: 'E-mail ou senha inválidos.' });
            }
            const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
            return reply.send({
                token,
                user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, stores: user.stores },
            });
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao realizar login.' });
        }
    });
    // =========================================================
    // 2. SIMULAÇÃO DE FRETE MULTI-LOJA & CHECKOUT REAL (PIX MANUAL)
    // =========================================================
    app.post('/api/checkout/simulate', async (request, reply) => {
        try {
            const { latitude, longitude, items } = request.body;
            const lat = Number(latitude) || -23.5505;
            const lon = Number(longitude) || -46.6333;
            const simulation = await (0, checkoutService_1.simulateMultiStoreCart)(lat, lon, items || []);
            return reply.send(simulation);
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Erro ao simular frete do carrinho.' });
        }
    });
    app.post('/api/checkout/confirm', async (request, reply) => {
        try {
            const { customerId, customerName, customerPhone, deliveryAddress, deliveryCep, latitude, longitude, paymentMethod, cardType, installments, projectCode, items, } = request.body;
            if (!Array.isArray(items) || items.length === 0) {
                return reply.status(400).send({ error: 'Carrinho vazio.' });
            }
            const lat = Number(latitude) || -23.5505;
            const lon = Number(longitude) || -46.6333;
            const simulation = await (0, checkoutService_1.simulateMultiStoreCart)(lat, lon, items);
            if (!simulation.groups || simulation.groups.length === 0) {
                return reply.status(400).send({ error: 'Nenhum item ativo encontrado para fechar o pedido.' });
            }
            // Garante um cliente válido (logado ou cliente balcão/convidado)
            let resolvedCustomerId = customerId;
            if (!resolvedCustomerId) {
                const guest = await prisma.user.upsert({
                    where: { email: 'cliente.rapido@construtor.com.br' },
                    update: {
                        ...(customerName ? { name: String(customerName).trim() } : {}),
                        ...(customerPhone ? { phone: String(customerPhone).trim() } : {}),
                    },
                    create: {
                        name: String(customerName || 'Cliente Construtor').trim(),
                        email: 'cliente.rapido@construtor.com.br',
                        phone: String(customerPhone || '11999999999').trim(),
                        passwordHash: 'guest_checkout',
                        role: client_1.UserRole.CUSTOMER,
                    },
                });
                resolvedCustomerId = guest.id;
            }
            const method = paymentMethod === 'PIX_ONLINE'
                ? client_1.PaymentMethod.PIX_ONLINE
                : paymentMethod === 'CARD_DELIVERY'
                    ? client_1.PaymentMethod.CARD_DELIVERY
                    : paymentMethod === 'STORE_PICKUP'
                        ? client_1.PaymentMethod.STORE_PICKUP
                        : client_1.PaymentMethod.PIX_DELIVERY;
            const initialStatus = method === client_1.PaymentMethod.PIX_ONLINE ? client_1.SubOrderStatus.AWAITING_PAYMENT : client_1.SubOrderStatus.PENDING;
            const resolvedCardType = method === client_1.PaymentMethod.CARD_DELIVERY ? (cardType === "DEBIT" ? "DEBIT" : "CREDIT") : null;
            const resolvedInstallments = method === client_1.PaymentMethod.CARD_DELIVERY && resolvedCardType === "CREDIT" ? Math.max(1, Number(installments) || 1) : 1;
            const order = await prisma.order.create({
                data: {
                    customerId: resolvedCustomerId,
                    customerName: customerName ? String(customerName).trim() : null,
                    customerPhone: customerPhone ? String(customerPhone).trim() : null,
                    deliveryAddress: String(deliveryAddress || 'Endereço informado no checkout'),
                    deliveryCep: String(deliveryCep || '01001-000'),
                    latitude: lat,
                    longitude: lon,
                    totalAmount: simulation.grandTotal,
                    projectCode: projectCode ? String(projectCode).trim().toUpperCase() : null,
                    subOrders: {
                        create: simulation.groups.map((g) => ({
                            storeId: g.storeId,
                            vehicleCategory: g.vehicleCategory,
                            vehicleTrips: g.vehicleTrips,
                            fulfillmentType: g.fulfillmentType === 'PICKUP' ? 'PICKUP' : 'STORE_FLEET',
                            paymentMethod: method,
                            cardType: resolvedCardType,
                            installments: resolvedInstallments,
                            freightCost: g.freightCost,
                            subtotal: g.itemsSubtotal,
                            status: initialStatus,
                            items: {
                                create: g.items.map((it) => ({
                                    productId: it.productId,
                                    productName: it.productName,
                                    unitPrice: it.unitPrice,
                                    quantity: it.quantity,
                                })),
                            },
                        })),
                    },
                },
                include: {
                    subOrders: {
                        include: {
                            store: true,
                            items: true,
                        },
                    },
                },
            });
            // Se houver código de obra vinculado, registra a compra no histórico da obra automaticamente
            if (projectCode && String(projectCode).trim()) {
                const cleanProjCode = String(projectCode).trim().toUpperCase();
                const proj = await prisma.project.findUnique({ where: { code: cleanProjCode } });
                if (proj) {
                    await prisma.quote.create({
                        data: {
                            code: `PED-${order.id.slice(0, 6).toUpperCase()}`,
                            title: `Pedido Realizado (${order.subOrders.length} depósito(s))`,
                            authorName: customerName || 'Compra via Checkout',
                            notes: `Pedido #${order.id.slice(0, 8)} • Pagamento: ${method}`,
                            status: 'APPROVED',
                            totalAmount: simulation.grandTotal,
                            projectId: proj.id,
                            items: {
                                create: simulation.groups.flatMap((g) => g.items.map((it) => ({
                                    offerId: it.storeItemId,
                                    productName: it.productName,
                                    category: 'Pedido Confirmado',
                                    storeId: g.storeId,
                                    storeName: g.storeName,
                                    unitPrice: it.unitPrice,
                                    quantity: it.quantity,
                                }))),
                            },
                        },
                    });
                }
            }
            return reply.status(201).send(order);
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Falha ao processar pedido no checkout.' });
        }
    });
    // Cliente sinaliza que já realizou o Pix para o lojista
    app.patch('/api/suborders/:id/notify-pix', async (request, reply) => {
        try {
            const { id } = request.params;
            const { pixProofNote } = request.body || {};
            const updated = await prisma.subOrder.update({
                where: { id },
                data: {
                    customerPixNotified: true,
                    ...(pixProofNote ? { pixProofNote: String(pixProofNote).trim() } : {}),
                },
                include: { store: true, items: true },
            });
            return reply.send(updated);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao notificar pagamento Pix.' });
        }
    });
    // Listar pedidos do cliente (ou últimos pedidos para acompanhamento)
    app.get('/api/orders', async (request, reply) => {
        try {
            const { customerId } = request.query;
            const orders = await prisma.order.findMany({
                where: customerId ? { customerId } : undefined,
                orderBy: { createdAt: 'desc' },
                take: 30,
                include: {
                    subOrders: {
                        include: { store: true, items: true },
                    },
                },
            });
            return reply.send(orders);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao buscar pedidos.' });
        }
    });
    // =========================================================
    // 3. PAINEL DO LOJISTA: CHAVE PIX DA LOJA + FILA DE PEDIDOS
    // =========================================================
    app.patch('/api/merchant/stores/:storeId/pix', async (request, reply) => {
        try {
            const { storeId } = request.params;
            const { pixKey, pixHolder, pixBank } = request.body;
            const store = await prisma.store.update({
                where: { id: storeId },
                data: {
                    pixKey: pixKey ? String(pixKey).trim() : null,
                    pixHolder: pixHolder ? String(pixHolder).trim() : null,
                    pixBank: pixBank ? String(pixBank).trim() : null,
                },
            });
            return reply.send(store);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao salvar chave Pix da loja.' });
        }
    });
    app.get('/api/merchant/suborders', async (request, reply) => {
        try {
            const { storeId } = request.query;
            const subOrders = await prisma.subOrder.findMany({
                where: storeId ? { storeId } : undefined,
                orderBy: { createdAt: 'desc' },
                take: 50,
                include: {
                    order: true,
                    store: true,
                    items: true,
                },
            });
            return reply.send(subOrders);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao carregar fila de pedidos do lojista.' });
        }
    });
    // Lojista confirma recebimento do Pix manualmente -> muda para CONFIRMED e baixa estoque
    app.patch('/api/merchant/suborders/:id/confirm-pix', async (request, reply) => {
        try {
            const { id } = request.params;
            const subOrder = await prisma.subOrder.findUnique({
                where: { id },
                include: { items: true },
            });
            if (!subOrder) {
                return reply.status(404).send({ error: 'Sub-pedido não encontrado.' });
            }
            // Dá baixa no estoque dos itens da loja
            for (const item of subOrder.items) {
                await prisma.storeItem.updateMany({
                    where: { storeId: subOrder.storeId, productId: item.productId, stock: { gte: item.quantity } },
                    data: { stock: { decrement: item.quantity } },
                });
            }
            const updated = await prisma.subOrder.update({
                where: { id },
                data: { status: client_1.SubOrderStatus.CONFIRMED },
                include: { order: true, store: true, items: true },
            });
            return reply.send(updated);
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Erro ao confirmar recebimento do Pix.' });
        }
    });
    // Lojista avança status operacional do pedido (CONFIRMED -> OUT_FOR_DELIVERY -> DELIVERED)
    app.patch('/api/merchant/suborders/:id/status', async (request, reply) => {
        try {
            const { id } = request.params;
            const { status } = request.body;
            const updated = await prisma.subOrder.update({
                where: { id },
                data: { status },
                include: { order: true, store: true, items: true },
            });
            return reply.send(updated);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao atualizar status do pedido.' });
        }
    });
}
//# sourceMappingURL=checkoutAndAuthRoutes.js.map