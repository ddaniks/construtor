import { PrismaClient, VehicleCategory } from '@prisma/client';

const prisma = new PrismaClient();

export interface CartItemInput {
  storeItemId: string;
  quantity: number;
  fulfillmentType?: 'DELIVERY' | 'PICKUP';
}

const VEHICLE_RANK: Record<VehicleCategory, number> = {
  MOTO: 1,
  UTILITY: 2,
  TRUCK: 3,
};

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c * 1.25).toFixed(2));
}

export async function simulateMultiStoreCart(
  customerLat: number,
  customerLon: number,
  items: CartItemInput[]
) {
  const storeItems = await prisma.storeItem.findMany({
    where: { id: { in: items.map((i) => i.storeItemId) }, active: true },
    include: { product: true, store: true },
  });

  const groupsMap = new Map<string, any>();

  for (const input of items) {
    const dbItem = storeItems.find((si) => si.id === input.storeItemId);
    if (!dbItem || input.quantity <= 0) continue;

    const store = dbItem.store;
    if (!groupsMap.has(store.id)) {
      groupsMap.set(store.id, {
        store,
        fulfillmentType: input.fulfillmentType || 'DELIVERY',
        items: [],
        itemsSubtotal: 0,
        totalWeightKg: 0,
        minVehicleByItem: 'MOTO' as VehicleCategory,
      });
    }

    const group = groupsMap.get(store.id);
    if (input.fulfillmentType) group.fulfillmentType = input.fulfillmentType;

    const lineSubtotal = Number((dbItem.price * input.quantity).toFixed(2));
    const lineWeight = Number((dbItem.product.weightKg * input.quantity).toFixed(2));

    group.items.push({
      storeItemId: dbItem.id,
      productId: dbItem.product.id,
      productName: dbItem.product.name,
      unit: dbItem.product.unit,
      unitPrice: dbItem.price,
      unitWeightKg: dbItem.product.weightKg,
      quantity: input.quantity,
      lineSubtotal,
      lineWeight,
    });

    group.itemsSubtotal = Number((group.itemsSubtotal + lineSubtotal).toFixed(2));
    group.totalWeightKg = Number((group.totalWeightKg + lineWeight).toFixed(2));

    if (VEHICLE_RANK[dbItem.product.minVehicle] > VEHICLE_RANK[group.minVehicleByItem]) {
      group.minVehicleByItem = dbItem.product.minVehicle;
    }
  }

  const groups = [];
  let grandTotal = 0;

  for (const group of groupsMap.values()) {
    const { store, totalWeightKg, minVehicleByItem, itemsSubtotal, fulfillmentType } = group;
    const distanceKm = calculateDistanceKm(customerLat, customerLon, store.latitude, store.longitude);
    const withinRadius = distanceKm <= store.deliveryRadiusKm;

    // Filtra veículos que atendem ao porte mínimo do item E suportam o peso total do pedido
    const candidates: { category: VehicleCategory; maxWeight: number; base: number; perKm: number }[] = [
      { category: 'MOTO', maxWeight: store.motoMaxWeightKg, base: store.motoBaseFreight, perKm: store.motoFreightPerKm },
      { category: 'UTILITY', maxWeight: store.utilMaxWeightKg, base: store.utilBaseFreight, perKm: store.utilFreightPerKm },
      { category: 'TRUCK', maxWeight: store.truckMaxWeightKg, base: store.truckBaseFreight, perKm: store.truckFreightPerKm },
    ];

    const validVehicles = candidates.filter(
      (v) => VEHICLE_RANK[v.category] >= VEHICLE_RANK[minVehicleByItem] && totalWeightKg <= v.maxWeight
    );

    const chosenVehicle = validVehicles[0] || null;
    const exceedsMaxWeight = fulfillmentType === 'DELIVERY' && !chosenVehicle;

    let freightCost = 0;
    if (fulfillmentType === 'DELIVERY' && chosenVehicle) {
      freightCost = Number((chosenVehicle.base + distanceKm * chosenVehicle.perKm).toFixed(2));
    }

    const groupTotal = Number((itemsSubtotal + freightCost).toFixed(2));
    grandTotal = Number((grandTotal + groupTotal).toFixed(2));

    groups.push({
      storeId: store.id,
      storeName: store.name,
      distanceKm,
      withinRadius,
      allowPickup: store.allowPickup,
      fulfillmentType,
      totalWeightKg,
      exceedsMaxWeight,
      maxSupportedWeightKg: store.truckMaxWeightKg,
      vehicleCategory: chosenVehicle ? chosenVehicle.category : 'TRUCK',
      itemsSubtotal,
      freightCost,
      groupTotal,
      items: group.items,
    });
  }

  return { groups, grandTotal };
}
