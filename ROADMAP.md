# Roadmap — Construtor (Marketplace de Materiais de Construção)

## Regras de Negócio do MVP
- **Perfis separados:** Cliente (`CUSTOMER`), Lojista (`MERCHANT`) e Admin (`ADMIN`).
- **Carrinho multi-loja:** Cliente mistura produtos de várias lojas, visualiza custos e fretes agrupados por loja e gera subpedidos independentes por fornecedor.
- **Frete automático por distância e porte (veículo):** Produtos possuem peso e categoria mínima de veículo (`MOTO`, `UTILITY`, `TRUCK`). O sistema calcula o frete automaticamente pela distância (PostGIS) e pelo maior porte exigido no carrinho da loja, além da opção de retirada gratuita.
- **Pagamento direto ao fornecedor:** Sem gateway online no MVP; pedido gera ficha completa com dados do cliente, itens, frete e forma de pagamento na entrega/retirada, com confirmação de entrega no painel do lojista.
- **Logística:** Entrega sob responsabilidade da frota própria do fornecedor no MVP. Estrutura de motoristas parceiros (`drivers`) e categoria de veículo modeladas no banco para ativação futura.

## Fases de Desenvolvimento
- [x] **Fase 0 — Ambiente e Infraestrutura:** Repositório Git, VS Code, Docker Compose com PostgreSQL 16 + PostGIS 3.4.
- [x] **Fase 1 — Modelagem e Banco de Dados:** Schema Prisma com usuários, lojas, catálogo mestre com porte/peso, estoque, pedidos multi-loja e motoristas futuros.
- [x] **Fase 2 — Backend Core (Fastify + TypeScript):** Autenticação por perfil, cadastro de lojas com raio PostGIS, cálculo automático de frete por porte/km e checkout multi-loja.
- [ ] **Fase 3 — Painel do Lojista (Next.js):** Gestão de preços/estoque, configuração de tarifas por veículo (Moto/Utilitário/Caminhão) e painel de pedidos recebidos.
- [ ] **Fase 4 — Vitrine do Cliente (Next.js):** Busca por CEP/proximidade, comparação de preços entre depósitos e carrinho agrupado por loja.
- [ ] **Fase 5 — Painel Admin e Escala:** Curadoria do catálogo mestre, aprovação de lojas e ativação futura de motoristas e pagamento integrado.
