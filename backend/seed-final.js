const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  // 1. Usuário lojista dono das lojas
  const owner = await prisma.user.upsert({
    where: { id: 'user-lojista-seed-01' },
    update: {},
    create: {
      id: 'user-lojista-seed-01',
      name: 'Lojista Parceiro Construtor',
      email: 'lojista@construtor.com.br',
      passwordHash: 'seed_password_hash',
      role: 'MERCHANT',
      phone: '11999999999',
    },
  });

  // 2. 3 Depósitos aprovados (São Paulo e Osasco) com fretes e coordenadas reais
  const stores = [
    {
      id: 'store-casa-obra-sp',
      ownerId: owner.id,
      name: 'Casa & Obra Express',
      cnpj: '12.345.678/0001-10',
      cep: '02402-300',
      address: 'Rua Voluntários da Pátria, 3500 - Santana, São Paulo - SP',
      latitude: -23.5015,
      longitude: -46.6258,
      deliveryRadiusKm: 35,
      motoBaseFreight: 12.0,
      motoFreightPerKm: 1.8,
      utilBaseFreight: 35.0,
      utilFreightPerKm: 3.2,
      truckBaseFreight: 90.0,
      truckFreightPerKm: 5.5,
      allowPickup: true,
      approved: true,
    },
    {
      id: 'store-zona-norte-sp',
      name: 'Depósito Zona Norte Materiais',
      ownerId: owner.id,
      cnpj: '23.456.789/0001-20',
      cep: '02611-002',
      address: 'Av. Parada Pinto, 1200 - Cachoeirinha, São Paulo - SP',
      latitude: -23.4742,
      longitude: -46.6661,
      deliveryRadiusKm: 35,
      motoBaseFreight: 10.0,
      motoFreightPerKm: 1.5,
      utilBaseFreight: 30.0,
      utilFreightPerKm: 3.0,
      truckBaseFreight: 85.0,
      truckFreightPerKm: 5.0,
      allowPickup: true,
      approved: true,
    },
    {
      id: 'store-osasco-center',
      name: 'Mega Depósito Osasco',
      ownerId: owner.id,
      cnpj: '34.567.890/0001-30',
      cep: '06090-010',
      address: 'Av. dos Autonomistas, 2400 - Centro, Osasco - SP',
      latitude: -23.5329,
      longitude: -46.7795,
      deliveryRadiusKm: 40,
      motoBaseFreight: 14.0,
      motoFreightPerKm: 1.9,
      utilBaseFreight: 38.0,
      utilFreightPerKm: 3.4,
      truckBaseFreight: 95.0,
      truckFreightPerKm: 5.8,
      allowPickup: true,
      approved: true,
    },
  ];

  for (const s of stores) {
    await prisma.store.upsert({
      where: { id: s.id },
      update: { approved: true, address: s.address, cep: s.cep },
      create: s,
    });
  }

  // 3. 12 Materiais de Construção curados + 13 Ofertas (StoreItem)
  const catalog = [
    { id: 'prod-cimento-50kg', name: 'Cimento CP II-F-32 Todas as Obras 50kg Votoran', category: 'Alvenaria', unit: 'Saco 50kg', weightKg: 50, minVehicle: 'TRUCK', storeId: 'store-casa-obra-sp', itemId: 'item-1', price: 34.9, stock: 240 },
    { id: 'prod-cimento-os', name: 'Cimento CP II-E-32 50kg Cauê', category: 'Alvenaria', unit: 'Saco 50kg', weightKg: 50, minVehicle: 'TRUCK', storeId: 'store-osasco-center', itemId: 'item-2', price: 33.5, stock: 180 },
    { id: 'prod-tijolo-8f', name: 'Tijolo Baiano Cerâmico 8 Furos (Milheiro)', category: 'Alvenaria', unit: 'Milheiro', weightKg: 1800, minVehicle: 'TRUCK', storeId: 'store-zona-norte-sp', itemId: 'item-3', price: 960.0, stock: 25 },
    { id: 'prod-cal-20kg', name: 'Cal Hidratada CH-III Supercal 20kg', category: 'Alvenaria', unit: 'Saco 20kg', weightKg: 20, minVehicle: 'UTILITY', storeId: 'store-casa-obra-sp', itemId: 'item-4', price: 18.9, stock: 150 },
    { id: 'prod-areia-m3', name: 'Areia Média Lavada Ensacada (m³)', category: 'Alvenaria', unit: 'm³', weightKg: 1400, minVehicle: 'TRUCK', storeId: 'store-osasco-center', itemId: 'item-5', price: 142.0, stock: 40 },
    { id: 'prod-colher-9', name: 'Colher de Pedreiro Canto Oval 9" Tramontina', category: 'Ferramentas', unit: 'Unidade', weightKg: 0.4, minVehicle: 'MOTO', storeId: 'store-casa-obra-sp', itemId: 'item-6', price: 36.9, stock: 55 },
    { id: 'prod-pa-bico', name: 'Pá de Bico com Cabo de Madeira 71cm Tramontina', category: 'Ferramentas', unit: 'Unidade', weightKg: 1.8, minVehicle: 'UTILITY', storeId: 'store-zona-norte-sp', itemId: 'item-7', price: 48.9, stock: 42 },
    { id: 'prod-tinta-18l', name: 'Tinta Acrílica Fosca Branco Neve 18L Suvinil', category: 'Tintas', unit: 'Lata 18L', weightKg: 24, minVehicle: 'UTILITY', storeId: 'store-casa-obra-sp', itemId: 'item-8', price: 349.9, stock: 28 },
    { id: 'prod-massa-25kg', name: 'Massa Corrida PVA Barrica 25kg Coral', category: 'Tintas', unit: 'Barrica 25kg', weightKg: 25, minVehicle: 'UTILITY', storeId: 'store-zona-norte-sp', itemId: 'item-9', price: 74.9, stock: 65 },
    { id: 'prod-tubo-100mm', name: 'Tubo PVC Esgoto 100mm 6m Tigre', category: 'Hidráulica', unit: 'Barra 6m', weightKg: 4.5, minVehicle: 'UTILITY', storeId: 'store-casa-obra-sp', itemId: 'item-10', price: 64.9, stock: 80 },
    { id: 'prod-torneira-12', name: 'Torneira PVC Jardim 1/2" com Bico Tigre', category: 'Hidráulica', unit: 'Unidade', weightKg: 0.2, minVehicle: 'MOTO', storeId: 'store-zona-norte-sp', itemId: 'item-11', price: 14.9, stock: 110 },
    { id: 'prod-cabo-25mm', name: 'Cabo Flexível 2,5mm² Rolo 100m Sil (Azul)', category: 'Elétrica', unit: 'Rolo 100m', weightKg: 3.1, minVehicle: 'MOTO', storeId: 'store-casa-obra-sp', itemId: 'item-12', price: 189.0, stock: 45 },
    { id: 'prod-argamassa-ac3', name: 'Argamassa Colante AC-III Cinza 20kg Quartzolit', category: 'Pisos', unit: 'Saco 20kg', weightKg: 20, minVehicle: 'UTILITY', storeId: 'store-osasco-center', itemId: 'item-13', price: 42.9, stock: 95 },
  ];

  for (const c of catalog) {
    await prisma.product.upsert({
      where: { id: c.id },
      update: { name: c.name, category: c.category, unit: c.unit, curated: true },
      create: {
        id: c.id,
        name: c.name,
        category: c.category,
        unit: c.unit,
        weightKg: c.weightKg,
        minVehicle: c.minVehicle,
        description: c.name,
        curated: true,
      },
    });

    await prisma.storeItem.upsert({
      where: { id: c.itemId },
      update: { price: c.price, stock: c.stock, active: true },
      create: {
        id: c.itemId,
        storeId: c.storeId,
        productId: c.id,
        price: c.price,
        stock: c.stock,
        active: true,
      },
    });
  }

  const total = await prisma.storeItem.count();
  console.log('SUCESSO TOTAL! Ofertas ativas gravadas no banco:', total);
}

main()
  .catch((e) => { console.error('ERRO:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
