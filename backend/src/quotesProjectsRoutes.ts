import { Router } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const quotesProjectsRouter = Router();

function generateCode(prefix: string) {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-2026-${num}`;
}

// --- REGRA ORÇAMENTO ---

// Criar novo orçamento compartilhável
quotesProjectsRouter.post("/api/quotes", async (req, res) => {
  try {
    const { title, authorName, notes, deliveryMode, projectCode, items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "O orçamento precisa ter ao menos um item." });
    }

    let projectId: string | undefined = undefined;
    if (projectCode && String(projectCode).trim()) {
      const proj = await prisma.project.findUnique({
        where: { code: String(projectCode).trim().toUpperCase() },
      });
      if (proj) projectId = proj.id;
    }

    const totalAmount = items.reduce(
      (acc: number, item: any) => acc + Number(item.unitPrice) * Number(item.quantity),
      0
    );

    const code = generateCode("ORC");

    const quote = await prisma.quote.create({
      data: {
        code,
        title: title?.trim() || "Orçamento de Materiais",
        authorName: authorName?.trim() || null,
        notes: notes?.trim() || null,
        deliveryMode: deliveryMode || "EXPRESS",
        totalAmount,
        projectId,
        items: {
          create: items.map((item: any) => ({
            offerId: String(item.offerId),
            productName: String(item.productName),
            category: String(item.category || "Material"),
            storeId: String(item.storeId || "default"),
            storeName: String(item.storeName || "Depósito Parceiro"),
            unitPrice: Number(item.unitPrice),
            quantity: Number(item.quantity),
            imageUrl: item.imageUrl || null,
          })),
        },
      },
      include: { items: true, project: true },
    });

    return res.status(201).json(quote);
  } catch (err: any) {
    console.error("Erro ao criar orçamento:", err);
    return res.status(500).json({ error: "Falha ao salvar orçamento." });
  }
});

// Buscar orçamento pelo código (ex: ORC-2026-1234)
quotesProjectsRouter.get("/api/quotes/:code", async (req, res) => {
  try {
    const code = String(req.params.code || "").trim().toUpperCase();
    const quote = await prisma.quote.findUnique({
      where: { code },
      include: { items: true, project: true },
    });
    if (!quote) {
      return res.status(404).json({ error: "Orçamento não encontrado. Verifique o código informado." });
    }
    return res.json(quote);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao consultar orçamento." });
  }
});

// Marcar orçamento como aprovado
quotesProjectsRouter.patch("/api/quotes/:code/approve", async (req, res) => {
  try {
    const code = String(req.params.code || "").trim().toUpperCase();
    const updated = await prisma.quote.update({
      where: { code },
      data: { status: "APPROVED" },
      include: { items: true, project: true },
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao aprovar orçamento." });
  }
});

// --- REGRA DIÁRIO / PROGRESSO DA OBRA ---

// Listar obras recentes
quotesProjectsRouter.get("/api/projects", async (_req, res) => {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        stages: { orderBy: { order: "asc" } },
        documents: { orderBy: { createdAt: "desc" } },
        quotes: { include: { items: true }, orderBy: { createdAt: "desc" } },
      },
    });
    return res.json(projects);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao listar obras." });
  }
});

// Criar nova obra com etapas padrão
quotesProjectsRouter.post("/api/projects", async (req, res) => {
  try {
    const { title, ownerName, builderName, cep, city, state, budgetLimit } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: "Informe o nome da obra." });
    }

    const code = generateCode("OBRA");
    const defaultStages = [
      { name: "1. Fundação & Alvenaria", order: 1, status: "IN_PROGRESS" },
      { name: "2. Hidráulica & Elétrica", order: 2, status: "PENDING" },
      { name: "3. Reboco, Contrapiso & Revestimentos", order: 3, status: "PENDING" },
      { name: "4. Pintura, Louças & Acabamento", order: 4, status: "PENDING" },
    ];

    const project = await prisma.project.create({
      data: {
        code,
        title: String(title).trim(),
        ownerName: ownerName?.trim() || null,
        builderName: builderName?.trim() || null,
        cep: cep?.trim() || null,
        city: city?.trim() || "São Paulo",
        state: state?.trim() || "SP",
        budgetLimit: budgetLimit ? Number(budgetLimit) : null,
        stages: { create: defaultStages },
      },
      include: {
        stages: { orderBy: { order: "asc" } },
        documents: true,
        quotes: { include: { items: true } },
      },
    });

    return res.status(201).json(project);
  } catch (err) {
    console.error("Erro ao criar obra:", err);
    return res.status(500).json({ error: "Erro ao criar registro de obra." });
  }
});

// Buscar obra por código (ex: OBRA-2026-1234)
quotesProjectsRouter.get("/api/projects/:code", async (req, res) => {
  try {
    const code = String(req.params.code || "").trim().toUpperCase();
    const project = await prisma.project.findUnique({
      where: { code },
      include: {
        stages: { orderBy: { order: "asc" } },
        documents: { orderBy: { createdAt: "desc" } },
        quotes: { include: { items: true }, orderBy: { createdAt: "desc" } },
      },
    });
    if (!project) {
      return res.status(404).json({ error: "Obra não encontrada." });
    }
    return res.json(project);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao consultar obra." });
  }
});

// Atualizar status/observação de uma etapa da obra
quotesProjectsRouter.patch("/api/projects/stages/:stageId", async (req, res) => {
  try {
    const { status, notes, photoUrl } = req.body;
    const stage = await prisma.projectStage.update({
      where: { id: req.params.stageId },
      data: {
        ...(status ? { status } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(photoUrl !== undefined ? { photoUrl } : {}),
      },
    });
    return res.json(stage);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao atualizar etapa da obra." });
  }
});

// Anexar planta ou croqui na pasta da obra
quotesProjectsRouter.post("/api/projects/:code/documents", async (req, res) => {
  try {
    const code = String(req.params.code || "").trim().toUpperCase();
    const { title, fileType, fileUrl } = req.body;
    const project = await prisma.project.findUnique({ where: { code } });
    if (!project) return res.status(404).json({ error: "Obra não encontrada." });
    if (!title || !fileUrl) {
      return res.status(400).json({ error: "Título e arquivo/link da planta são obrigatórios." });
    }

    const doc = await prisma.projectDocument.create({
      data: {
        projectId: project.id,
        title: String(title).trim(),
        fileType: fileType || "PLANTA",
        fileUrl: String(fileUrl).trim(),
      },
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao anexar planta/documento." });
  }
});
