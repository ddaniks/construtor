"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const adminDiagnosticsRoutes_1 = require("./adminDiagnosticsRoutes");
const checkoutAndAuthRoutes_1 = require("./checkoutAndAuthRoutes");
const quotesProjectsRoutes_1 = require("./quotesProjectsRoutes");
const fastify_1 = __importStar(require("fastify"));
const cors_1 = __importDefault(require("@fastify/cors"));
const jwt_1 = __importDefault(require("@fastify/jwt"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const static_1 = __importDefault(require("@fastify/static"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const promises_1 = require("stream/promises");
const client_1 = require("@prisma/client");
const checkoutService_1 = require("./services/checkoutService");
require("dotenv/config");
const app = (0, fastify_1.default)({ logger: true });
app.register(quotesProjectsRoutes_1.quotesProjectsRoutes);
app.register(checkoutAndAuthRoutes_1.checkoutAndAuthRoutes);
app.register(adminDiagnosticsRoutes_1.adminDiagnosticsRoutes);
app.register(adminDiagnosticsRoutes_1.adminSuperManagementRoutes);
app.register(adminDiagnosticsRoutes_1.adminCatalogAndOrdersRoutes);
const prisma = new client_1.PrismaClient();
const uploadsDir = path_1.default.join(process.cwd(), 'uploads', 'invoices');
const productUploadsDir = path_1.default.join(process.cwd(), 'uploads', 'products');
fs_1.default.mkdirSync(uploadsDir, { recursive: true });
fs_1.default.mkdirSync(productUploadsDir, { recursive: true });
app.register(cors_1.default, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
});
app.register(jwt_1.default, {
    secret: process.env.JWT_SECRET || 'construtor_mvp_super_secret_key_2026',
});
app.register(multipart_1.default, {
    limits: { fileSize: 10 * 1024 * 1024 }, // Máximo 10MB
});
app.register(static_1.default, {
    root: path_1.default.join(process.cwd(), 'uploads'),
    prefix: '/uploads/',
});
async function authenticate(request, reply) {
    try {
        await request.jwtVerify();
    }
    catch {
        return reply.status(401).send({ error: 'Não autorizado. Faça login para continuar.' });
    }
}
async function sendInvoiceEmail(params) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        app.log.info(`[E-MAIL SIMULADO] Nota Fiscal (${params.fileName}) pronta para envio a ${params.to} (Pedido #${params.orderShortId}). Configure SMTP_HOST/SMTP_USER/SMTP_PASS no .env para envio real.`);
        return false;
    }
    const transporter = nodemailer_1.default.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });
    await transporter.sendMail({
        from: `"${params.storeName} via Construtor" <${process.env.SMTP_USER}>`,
        to: params.to,
        subject: `Nota Fiscal do Pedido #${params.orderShortId} - ${params.storeName}`,
        text: `Olá, ${params.customerName}!\n\nSegue em anexo a Nota Fiscal referente ao seu pedido #${params.orderShortId} realizado na loja ${params.storeName}.\n\nObrigado por comprar pelo Construtor!`,
        attachments: [{ filename: params.fileName, path: params.pdfPath }],
    });
    return true;
}
app.get('/health', async () => {
    const storesCount = await prisma.store.count();
    const productsCount = await prisma.product.count();
    return { status: 'ok', database: 'connected', stores: storesCount, products: productsCount };
});
app.post('/auth/register', async (request, reply) => {
    const { name, email, phone, password, role, storeData } = request.body;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing)
        return reply.status(400).send({ error: 'Este e-mail já está cadastrado.' });
    const passwordHash = await bcryptjs_1.default.hash(password, 10);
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
                            approved: false,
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
app.post('/auth/login', async (request, reply) => {
    const { email, password } = request.body;
    const user = await prisma.user.findUnique({
        where: { email },
        include: { stores: true },
    });
    if (!user || !(await bcryptjs_1.default.compare(password, user.passwordHash))) {
        return reply.status(401).send({ error: 'E-mail ou senha inválidos.' });
    }
    const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
    return {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role, store: user.stores[0] ?? null },
    };
});
app.get('/products', async () => {
    return prisma.product.findMany({ orderBy: { name: 'asc' } });
});
app.get('/stores', async () => {
    return prisma.store.findMany({ where: { approved: true }, orderBy: { name: 'asc' } });
});
app.get('/offers', async (request) => {
    const { search } = request.query;
    return prisma.storeItem.findMany({
        where: {
            active: true,
            stock: { gt: 0 },
            store: { approved: true },
            ...(search
                ? {
                    product: {
                        OR: [
                            { name: { contains: search, mode: 'insensitive' } },
                            { category: { contains: search, mode: 'insensitive' } },
                        ],
                    },
                }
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
app.post('/cart/simulate', async (request) => {
    const { latitude, longitude, items } = request.body;
    return (0, checkoutService_1.simulateMultiStoreCart)(latitude, longitude, items);
});
app.post('/orders', async (request, reply) => {
    const { customerName, customerEmail, customerPhone, customerDocument, customerStateRegistration, deliveryAddress, deliveryCep, latitude, longitude, paymentMethod, items, } = request.body;
    const simulation = await (0, checkoutService_1.simulateMultiStoreCart)(latitude, longitude, items);
    if (simulation.groups.some((g) => g.exceedsMaxWeight)) {
        return reply.status(400).send({
            error: 'O peso total dos itens excede a capacidade máxima de entrega da loja.',
        });
    }
    if (simulation.groups.some((g) => g.exceedsMaxCapacity)) {
        return reply.status(400).send({
            error: 'Um ou mais grupos excedem a capacidade máxima de carga/viagens da frota da loja.',
        });
    }
    if (simulation.groups.some((g) => !g.withinRadius && g.fulfillmentType !== 'PICKUP')) {
        return reply.status(400).send({
            error: 'Uma ou mais lojas estão fora do raio de entrega para este endereço.',
        });
    }
    const customer = await prisma.user.upsert({
        where: { email: customerEmail },
        update: {
            name: customerName,
            phone: customerPhone,
            ...(customerDocument ? { document: customerDocument } : {}),
            ...(customerStateRegistration !== undefined ? { stateRegistration: customerStateRegistration } : {}),
        },
        create: {
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
            document: customerDocument || null,
            stateRegistration: customerStateRegistration || null,
            passwordHash: await bcryptjs_1.default.hash('cliente_rapido_123', 10),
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
                    vehicleTrips: group.vehicleTrips,
                    fulfillmentType: group.fulfillmentType,
                    deliveryMode: group.deliveryMode,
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
            subOrders: { include: { store: { select: { name: true } }, items: true } },
        },
    });
    return reply.status(201).send(order);
});
// === ROTAS DO LOJISTA ===
app.get('/my-store/orders', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    if (payload.role !== 'MERCHANT' && payload.role !== 'ADMIN') {
        return reply.status(403).send({ error: 'Acesso restrito a lojistas.' });
    }
    const store = await prisma.store.findFirst({
        where: { ownerId: payload.id },
        include: { items: { include: { product: true }, orderBy: { product: { name: 'asc' } } } },
    });
    if (!store)
        return reply.status(404).send({ error: 'Nenhuma loja vinculada a esta conta.' });
    const orders = await prisma.subOrder.findMany({
        where: { storeId: store.id },
        include: {
            items: true,
            order: {
                select: {
                    deliveryAddress: true,
                    deliveryCep: true,
                    customer: {
                        select: { name: true, phone: true, email: true, document: true, stateRegistration: true },
                    },
                },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
    return { store, orders };
});
// Upload Drag & Drop da Nota Fiscal (PDF) + Envio por e-mail
app.post('/sub-orders/:id/invoice', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    const { id } = request.params;
    const subOrder = await prisma.subOrder.findUnique({
        where: { id },
        include: {
            store: true,
            order: { include: { customer: true } },
        },
    });
    if (!subOrder)
        return reply.status(404).send({ error: 'Pedido não encontrado.' });
    if (payload.role !== 'ADMIN' && subOrder.store.ownerId !== payload.id) {
        return reply.status(403).send({ error: 'Sem permissão.' });
    }
    const file = await request.file();
    if (!file)
        return reply.status(400).send({ error: 'Nenhum arquivo enviado.' });
    if (file.mimetype !== 'application/pdf' && !file.filename.toLowerCase().endsWith('.pdf')) {
        return reply.status(400).send({ error: 'Envie apenas arquivos em formato PDF.' });
    }
    const savedFileName = `NF_${subOrder.id.slice(0, 8)}_${Date.now()}.pdf`;
    const savedFilePath = path_1.default.join(uploadsDir, savedFileName);
    await (0, promises_1.pipeline)(file.file, fs_1.default.createWriteStream(savedFilePath));
    const invoiceUrl = `http://localhost:3333/uploads/invoices/${savedFileName}`;
    const updated = await prisma.subOrder.update({
        where: { id },
        data: { invoiceUrl },
    });
    const emailSent = await sendInvoiceEmail({
        to: subOrder.order.customer.email,
        customerName: subOrder.order.customer.name,
        storeName: subOrder.store.name,
        orderShortId: subOrder.id.slice(0, 8),
        pdfPath: savedFilePath,
        fileName: savedFileName,
    });
    return {
        subOrder: updated,
        emailSent,
        customerEmail: subOrder.order.customer.email,
    };
});
app.post('/my-store/items', { preHandler: [authenticate] }, async (request, reply) => {
    try {
        const payload = request.user;
        const { productId, price, stock, customImageUrl, internalCode } = request.body;
        if (!productId) {
            return reply.status(400).send({ error: 'ID do produto não informado.' });
        }
        const store = await prisma.store.findFirst({ where: { ownerId: payload.id } });
        if (!store)
            return reply.status(404).send({ error: 'Loja não encontrada.' });
        const cleanCode = internalCode && String(internalCode).trim() !== '' ? String(internalCode).trim() : null;
        const cleanImg = customImageUrl && String(customImageUrl).trim() !== '' ? String(customImageUrl).trim() : null;
        const existing = await prisma.storeItem.findFirst({
            where: { storeId: store.id, productId },
        });
        if (existing) {
            const updated = await prisma.storeItem.update({
                where: { id: existing.id },
                data: {
                    price: Number(price),
                    stock: Number(stock),
                    active: true,
                    internalCode: cleanCode,
                    ...(customImageUrl !== undefined ? { customImageUrl: cleanImg } : {}),
                },
            });
            return updated;
        }
        const created = await prisma.storeItem.create({
            data: {
                storeId: store.id,
                productId,
                price: Number(price),
                stock: Number(stock),
                active: true,
                internalCode: cleanCode,
                customImageUrl: cleanImg,
            },
        });
        return created;
    }
    catch (err) {
        console.error("ERRO AO SALVAR STORE ITEM:", err);
        return reply.status(500).send({ error: err?.message || 'Erro interno ao salvar item.' });
    }
});
app.patch('/my-store/logistics', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    const data = request.body;
    const store = await prisma.store.findFirst({ where: { ownerId: payload.id } });
    if (!store)
        return reply.status(404).send({ error: 'Loja não encontrada.' });
    return prisma.store.update({ where: { id: store.id }, data });
});
app.patch('/sub-orders/:id/status', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    const { id } = request.params;
    const { status } = request.body;
    const subOrder = await prisma.subOrder.findUnique({
        where: { id },
        include: { store: true },
    });
    if (!subOrder)
        return reply.status(404).send({ error: 'Pedido não encontrado.' });
    if (payload.role !== 'ADMIN' && subOrder.store.ownerId !== payload.id) {
        return reply.status(403).send({ error: 'Sem permissão.' });
    }
    return prisma.subOrder.update({ where: { id }, data: { status } });
});
// === ROTAS DO ADMIN ===
app.get('/admin/overview', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    if (payload.role !== 'ADMIN')
        return reply.status(403).send({ error: 'Acesso exclusivo.' });
    const [stores, products] = await Promise.all([
        prisma.store.findMany({
            include: { owner: { select: { name: true, email: true, phone: true } } },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.product.findMany({ orderBy: { createdAt: 'desc' } }),
    ]);
    return { stores, products };
});
app.patch('/admin/stores/:id/approve', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    if (payload.role !== 'ADMIN')
        return reply.status(403).send({ error: 'Acesso negado.' });
    const { id } = request.params;
    const { approved } = request.body;
    return prisma.store.update({ where: { id }, data: { approved } });
});
app.post('/admin/products', { preHandler: [authenticate] }, async (request, reply) => {
    const payload = request.user;
    if (payload.role !== 'ADMIN')
        return reply.status(403).send({ error: 'Acesso negado.' });
    const { name, category, unit, weightKg, minVehicle, description, imageUrl } = request.body;
    return prisma.product.create({
        data: {
            name,
            category,
            unit,
            weightKg: Number(weightKg),
            minVehicle,
            description,
            imageUrl: imageUrl || null,
        },
    });
});
const start = async () => {
    try {
        const port = Number(process.env.PORT) || 3333;
        await app.listen({ port, host: '0.0.0.0' });
    }
    catch (err) {
        app.log.error(err);
        process.exit(1);
    }
};
start();
//# sourceMappingURL=server.js.map