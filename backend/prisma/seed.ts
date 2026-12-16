import { PrismaClient, UserRole, VehicleCategory } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Admin da plataforma
  await prisma.user.upsert({
    where: { email: 'admin@construtor.com' },
    update: {},
    create: {
      name: 'Daniel Admin',
      email: 'admin@construtor.com',
      phone: '11999990000',
      passwordHash: 'hash_admin_mvp',
      role: UserRole.ADMIN,
    },
  });

  // 2. Dois Lojistas (Depósitos)
  const merchant1 = await prisma.user.upsert({
    where: { email: 'deposito.norte@construtor.com' },
    update: {},
    create: {
      name: 'Carlos Silva',
      email: 'deposito.norte@construtor.com',
      phone: '11988881111',
      passwordHash: 'hash_lojista_1',
      role: UserRole.MERCHANT,
    },
  });

  const merchant2 = await prisma.user.upsert({
    where: { email: 'casa.obra@construtor.com' },
    update: {},
    create: {
      name: 'Fernanda Souza',
      email: 'casa.obra@construtor.com',
      phone: '11977772222',
      passwordHash: 'hash_lojista_2',
      role: UserRole.MERCHANT,
    },
  });

  // 3. Lojas com geolocalização e tabelas de frete por porte
  const store1 = await prisma.store.upsert({
    where: { cnpj: '11111111000101' },
    update: {},
    create: {
      ownerId: merchant1.id,
      name: 'Depósito Zona Norte Materiais',
      cnpj: '11111111000101',
      cep: '02612-000',
      address: 'Av. Parada Pinto, 1200 - Cachoeirinha, São Paulo - SP',
      latitude: -23.4748,
      longitude: -46.6625,
      deliveryRadiusKm: 12.0,
      motoBaseFreight: 8.0,
      motoFreightPerKm: 1.5,
      utilBaseFreight: 25.0,
      utilFreightPerKm: 3.0,
      truckBaseFreight: 60.0,
      truckFreightPerKm: 5.0,
      allowPickup: true,
      approved: true,
    },
  });

  const store2 = await prisma.store.upsert({
    where: { cnpj: '22222222000102' },
    update: {},
    create: {
      ownerId: merchant2.id,
      name: 'Casa & Obra Express',
      cnpj: '22222222000102',
      cep: '02460-000',
      address: 'Rua Voluntários da Pátria, 3500 - Santana, São Paulo - SP',
      latitude: -23.4922,
      longitude: -46.6267,
      deliveryRadiusKm: 15.0,
      motoBaseFreight: 7.0,
      motoFreightPerKm: 1.8,
      utilBaseFreight: 22.0,
      utilFreightPerKm: 3.5,
      truckBaseFreight: 55.0,
      truckFreightPerKm: 5.5,
      allowPickup: true,
      approved: true,
    },
  });

  // 4. Catálogo Mestre (Leve/Moto, Médio/Utilitário e Pesado/Caminhão)
  const torneira = await prisma.product.create({
    data: {
      name: 'Torneira PVC Jardim 1/2" Tigre',
      category: 'Hidráulica',
      unit: 'unidade',
      weightKg: 0.3,
      minVehicle: VehicleCategory.MOTO,
      description: 'Torneira de parede em PVC branco para área externa.',
    },
  });

  const cimento = await prisma.product.create({
    data: {
      name: 'Cimento CP-II 50kg Votoran',
      category: 'Básicos',
      unit: 'saco 50kg',
      weightKg: 50.0,
      minVehicle: VehicleCategory.UTILITY,
      description: 'Cimento Portland composto para uso geral em obras.',
    },
  });

  const areia = await prisma.product.create({
    data: {
      name: 'Areia Média Lavada (1m³)',
      category: 'Agregados',
      unit: 'm³',
      weightKg: 1500.0,
      minVehicle: VehicleCategory.TRUCK,
      description: 'Areia média lavada a granel para reboco e concreto.',
    },
  });

  // 5. Estoque e preços distintos em cada loja
  await prisma.storeItem.createMany({
    data: [
      { storeId: store1.id, productId: torneira.id, price: 14.9, stock: 45 },
      { storeId: store1.id, productId: cimento.id, price: 34.5, stock: 120 },
      { storeId: store1.id, productId: areia.id, price: 135.0, stock: 30 },
      { storeId: store2.id, productId: torneira.id, price: 12.5, stock: 60 },
      { storeId: store2.id, productId: cimento.id, price: 36.0, stock: 80 },
      { storeId: store2.id, productId: areia.id, price: 128.0, stock: 25 },
    ],
  });

  console.log('Seed concluído com sucesso!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
