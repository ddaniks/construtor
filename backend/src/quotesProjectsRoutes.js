"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quotesProjectsRoutes = quotesProjectsRoutes;
const fastify_1 = require("fastify");
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
function generateCode(prefix) {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-2026-${num}`;
}
async function quotesProjectsRoutes(app) {
    // --- REGRA ORÇAMENTO ---
    app.post('/api/quotes', async (request, reply) => {
        try {
            const { title, authorName, notes, deliveryMode, projectCode, items } = request.body;
            if (!Array.isArray(items) || items.length === 0) {
                return reply.status(400).send({ error: 'O orçamento precisa ter ao menos um item.' });
            }
            let projectId = undefined;
            if (projectCode && String(projectCode).trim()) {
                const proj = await prisma.project.findUnique({
                    where: { code: String(projectCode).trim().toUpperCase() },
                });
                if (proj)
                    projectId = proj.id;
            }
            const totalAmount = items.reduce((acc, item) => acc + Number(item.unitPrice) * Number(item.quantity), 0);
            const code = generateCode('ORC');
            const quote = await prisma.quote.create({
                data: {
                    code,
                    title: title?.trim() || 'Orçamento de Materiais',
                    authorName: authorName?.trim() || null,
                    notes: notes?.trim() || null,
                    deliveryMode: deliveryMode || 'EXPRESS',
                    totalAmount,
                    projectId,
                    items: {
                        create: items.map((item) => ({
                            offerId: String(item.offerId),
                            productName: String(item.productName),
                            category: String(item.category || 'Material'),
                            storeId: String(item.storeId || 'default'),
                            storeName: String(item.storeName || 'Depósito Parceiro'),
                            unitPrice: Number(item.unitPrice),
                            quantity: Number(item.quantity),
                            imageUrl: item.imageUrl || null,
                        })),
                    },
                },
                include: { items: true, project: true },
            });
            return reply.status(201).send(quote);
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Falha ao salvar orçamento.' });
        }
    });
    app.get('/api/quotes/:code', async (request, reply) => {
        try {
            const { code } = request.params;
            const cleanCode = String(code || '').trim().toUpperCase();
            const quote = await prisma.quote.findUnique({
                where: { code: cleanCode },
                include: { items: true, project: true },
            });
            if (!quote) {
                return reply.status(404).send({ error: 'Orçamento não encontrado. Verifique o código informado.' });
            }
            return reply.send(quote);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao consultar orçamento.' });
        }
    });
    app.patch('/api/quotes/:code/approve', async (request, reply) => {
        try {
            const { code } = request.params;
            const cleanCode = String(code || '').trim().toUpperCase();
            const updated = await prisma.quote.update({
                where: { code: cleanCode },
                data: { status: 'APPROVED' },
                include: { items: true, project: true },
            });
            return reply.send(updated);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao aprovar orçamento.' });
        }
    });
    // --- REGRA DIÁRIO / PROGRESSO DA OBRA ---
    app.get('/api/projects', async (_request, reply) => {
        try {
            const projects = await prisma.project.findMany({
                orderBy: { createdAt: 'desc' },
                take: 20,
                include: {
                    stages: { orderBy: { order: 'asc' } },
                    documents: { orderBy: { createdAt: 'desc' } },
                    quotes: { include: { items: true }, orderBy: { createdAt: 'desc' } },
                },
            });
            return reply.send(projects);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao listar obras.' });
        }
    });
    app.post('/api/projects', async (request, reply) => {
        try {
            const { title, ownerName, builderName, cep, city, state, budgetLimit } = request.body;
            if (!title || !String(title).trim()) {
                return reply.status(400).send({ error: 'Informe o nome da obra.' });
            }
            const code = generateCode('OBRA');
            const defaultStages = [
                { name: '1. Fundação & Alvenaria', order: 1, status: 'IN_PROGRESS' },
                { name: '2. Hidráulica & Elétrica', order: 2, status: 'PENDING' },
                { name: '3. Reboco, Contrapiso & Revestimentos', order: 3, status: 'PENDING' },
                { name: '4. Pintura, Louças & Acabamento', order: 4, status: 'PENDING' },
            ];
            const project = await prisma.project.create({
                data: {
                    code,
                    title: String(title).trim(),
                    ownerName: ownerName?.trim() || null,
                    builderName: builderName?.trim() || null,
                    cep: cep?.trim() || null,
                    city: city?.trim() || 'São Paulo',
                    state: state?.trim() || 'SP',
                    budgetLimit: budgetLimit ? Number(budgetLimit) : null,
                    stages: { create: defaultStages },
                },
                include: {
                    stages: { orderBy: { order: 'asc' } },
                    documents: true,
                    quotes: { include: { items: true } },
                },
            });
            return reply.status(201).send(project);
        }
        catch (err) {
            app.log.error(err);
            return reply.status(500).send({ error: 'Erro ao criar registro de obra.' });
        }
    });
    app.get('/api/projects/:code', async (request, reply) => {
        try {
            const { code } = request.params;
            const cleanCode = String(code || '').trim().toUpperCase();
            const project = await prisma.project.findUnique({
                where: { code: cleanCode },
                include: {
                    stages: { orderBy: { order: 'asc' } },
                    documents: { orderBy: { createdAt: 'desc' } },
                    quotes: { include: { items: true }, orderBy: { createdAt: 'desc' } },
                },
            });
            if (!project) {
                return reply.status(404).send({ error: 'Obra não encontrada.' });
            }
            return reply.send(project);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao consultar obra.' });
        }
    });
    app.patch('/api/projects/stages/:stageId', async (request, reply) => {
        try {
            const { stageId } = request.params;
            const { status, notes, photoUrl } = request.body;
            const stage = await prisma.projectStage.update({
                where: { id: stageId },
                data: {
                    ...(status ? { status } : {}),
                    ...(notes !== undefined ? { notes } : {}),
                    ...(photoUrl !== undefined ? { photoUrl } : {}),
                },
            });
            return reply.send(stage);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao atualizar etapa da obra.' });
        }
    });
    app.post('/api/projects/:code/documents', async (request, reply) => {
        try {
            const { code } = request.params;
            const cleanCode = String(code || '').trim().toUpperCase();
            const { title, fileType, fileUrl } = request.body;
            const project = await prisma.project.findUnique({ where: { code: cleanCode } });
            if (!project)
                return reply.status(404).send({ error: 'Obra não encontrada.' });
            if (!title || !fileUrl) {
                return reply.status(400).send({ error: 'Título e arquivo/link da planta são obrigatórios.' });
            }
            const doc = await prisma.projectDocument.create({
                data: {
                    projectId: project.id,
                    title: String(title).trim(),
                    fileType: fileType || 'PLANTA',
                    fileUrl: String(fileUrl).trim(),
                },
            });
            return reply.status(201).send(doc);
        }
        catch (err) {
            return reply.status(500).send({ error: 'Erro ao anexar planta/documento.' });
        }
    });
}
//# sourceMappingURL=quotesProjectsRoutes.js.map