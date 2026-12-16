# 🏗️ Projeto: App de Nicho — Construção Civil

> **Status Atual:** Fase 0 Concluída (Ambiente de Desenvolvimento Linux Mint + Docker + Node.js + VS Code prontos).  
> **Próximo Passo:** Inicialização do repositório Git/GitHub e definição do MVP.

---

## 📍 Onde Estamos (Checklist Geral)

- [x] **Fase 0: Ambiente Local Configurado**
  - [x] Sistema Operacional: Linux Mint Cinnamon
  - [x] Runtime: Node.js (via NVM) & NPM
  - [x] Containers: Docker Engine configurado sem `sudo`
  - [x] Controle de Versão: Git instalado
  - [x] Editor: VS Code + Extensões (Docker, ESLint, Prettier, GitLens)

---

## 🗺️ Etapas de Desenvolvimento

### Fase 1: Git, GitHub e Estrutura Base (Agora)
- [ ] Configurar identidade global do Git (`user.name` e `user.email`)
- [ ] Gerar chave SSH e vincular à conta do GitHub
- [ ] Criar repositório no GitHub (privado ou público)
- [ ] Criar pasta local do projeto e inicializar `git init`
- [ ] Adicionar este `ROADMAP.md` e o `README.md` no primeiro commit (`Initial commit`)
- [ ] Definir Stack Tecnológica (ex: Next.js / React + Node/NestJS/Fastify + PostgreSQL via Docker)

### Fase 2: Definição de Produto & Arquitetura (MVP)
- [ ] Definir o público-alvo principal (ex: Mestres de obras, engenheiros, empreiteiros, clientes finais ou fornecedores de materiais)
- [ ] Listar as 3 funcionalidades core do MVP (ex: Orçamento de obra, Diário de obra/cronograma, Gestão de insumos/mão de obra)
- [ ] Modelar o Banco de Dados (Entidades principais: Usuários, Obras/Projetos, Etapas, Orçamentos, Materiais)
- [ ] Configurar `docker-compose.yml` para subir o Banco de Dados (PostgreSQL/Redis) localmente

### Fase 3: Setup de Código e Infraestrutura Local
- [ ] Inicializar projeto Backend (API REST ou GraphQL) e configurar linter/formatter
- [ ] Configurar ORM (Prisma ou Drizzle) e rodar primeiras migrations no banco Docker
- [ ] Inicializar projeto Frontend (Web/PWA responsivo para uso em canteiro de obras)
- [ ] Configurar variáveis de ambiente (`.env` e `.env.example`)

### Fase 4: Desenvolvimento das Funcionalidades Core (Sprints)
- [ ] **Sprint 1 — Autenticação & Perfis:** Cadastro, login (JWT/Session) e níveis de acesso (Construtor vs. Cliente)
- [ ] **Sprint 2 — Gestão de Obras:** CRUD de obras, status, endereços e prazos
- [ ] **Sprint 3 — Módulo Principal do Nicho:** (Orçamentos / Cálculo de materiais / Diário de obra com fotos)
- [ ] **Sprint 4 — Relatórios & Compartilhamento:** Geração de PDF ou link público de acompanhamento para o cliente

### Fase 5: Testes, Polimento e Deploy
- [ ] Testar responsividade mobile (essencial para uso na obra)
- [ ] Configurar CI básico no GitHub Actions (lint e build automático)
- [ ] Deploy do Banco de Dados e Backend (ex: Railway, Render, VPS)
- [ ] Deploy do Frontend (ex: Vercel ou Cloudflare Pages)

---

## 📝 Notas e Decisões Técnicas
- **Banco de Dados Local:** Rodará em container Docker para manter o Linux Mint limpo e facilitar a replicação em produção.
- **Fluxo Git:** Trabalhar com branch `main` protegida e criar branches por feature (`feat/nome-da-funcionalidade`).