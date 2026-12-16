import { PrismaClient, VehicleCategory, FulfillmentType } from '@prisma/client';

const prisma = new PrismaClient();

export interface CartItemInput {
  storeItemId: string;
  quantity: number;
  fulfillmentType?: FulfillmentType;
}

function resolveVehicleCategory(
  items: { minVehicle: VehicleCategory; weightKg: number; quantity: number }[]
): VehicleCategory {
  let totalWeight = 0;
  let maxRank = 1; // 1 = MOTO, 2 = UTILITY, 3 = TRUCK

  for (const item of items) {
    totalWeight += item.weightKg * item.quantity;
    if (item.minVehicle === 'TRUCK') maxRank = 3;
    else if (item.minVehicle === 'UTILITY' && maxRank < 2) maxRank = 2;
  }

  if (maxRank === 3 || totalWeight > 400) return 'TRUCK';
  if (maxRank === 2 || totalWeight > 30) return 'UTILITY';
  return 'MOTO';
}

export async function simulateMultiStoreCart(
  customerLat: number,
  customerLng: number,
  items: CartItemInput[]
) {
  const storeItemIds = items.map((i) => i.storeItemId);
  const dbItems = await prisma.storeItem.findMany({
    where: { id: { in: storeItemIds }, active: true },
    include: { store: true, product: true },
  });

  const groupedByStore = new Map<string, typeof dbItems>();

  for (const dbItem of dbItems) {
    const list = groupedByStore.get(dbItem.storeId) || [];
    list.push(dbItem);
    groupedByStore.set(dbItem.storeId, list);
  }

  const storeGroups = [];
  let grandTotal = 0;

  for (const [storeId, storeDbItems] of groupedByStore.entries()) {
    const store = storeDbItems[0].store;

    // Distância em km calculada diretamente pelo PostGIS
    const distResult = await prisma.$queryRaw<{ distance_km: number }[]>`
      SELECT ST_DistanceSphere(
        ST_MakePoint(${store.longitude}, ${store.latitude}),
        ST_MakePoint(${customerLng}, ${customerLat})
      ) / 1000.0 AS distance_km
    `;
    const distanceKm = Number((distResult[0]?.distance_km ?? 0).toFixed(2));
    const withinRadius = distanceKm <= store.deliveryRadiusKm;

    const lineItems = storeDbItems.map((dbItem) => {
      const reqItem = items.find((i) => i.storeItemId === dbItem.id)!;
      const subtotal = Number((dbItem.price * reqItem.quantity).toFixed(2));
      return {
        storeItemId: dbItem.id,
        productId: dbItem.productId,
        productName: dbItem.product.name,
        unit: dbItem.product.unit,
        unitPrice: dbItem.price,
        quantity: reqItem.quantity,
        weightKg: dbItem.product.weightKg,
        minVehicle: dbItem.product.minVehicle,
        subtotal,
      };
    });

    const vehicleCategory = resolveVehicleCategory(lineItems);
    const chosenFulfillment =
      items.find((i) => storeDbItems.some((d) => d.id === i.storeItemId))
        ?.fulfillmentType || 'STORE_FLEET';

    let freightCost = 0;
    if (chosenFulfillment !== 'PICKUP') {
      if (vehicleCategory === 'MOTO') {
        freightCost = (store.motoBaseFreight ?? 8) + distanceKm * (store.motoFreightPerKm ?? 1.5);
      } else if (vehicleCategory === 'UTILITY') {
        freightCost = (store.utilBaseFreight ?? 25) + distanceKm * (store.utilFreightPerKm ?? 3);
      } else {
        freightCost = (store.truckBaseFreight ?? 60) + distanceKm * (store.truckFreightPerKm ?? 5);
      }
      freightCost = Number(freightCost.toFixed(2));
    }

    const itemsSubtotal = Number(
      lineItems.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)
    );
    const storeTotal = Number((itemsSubtotal + freightCost).toFixed(2));
    grandTotal = Number((grandTotal + storeTotal).toFixed(2));

    storeGroups.push({
      storeId: store.id,
      storeName: store.name,
      distanceKm,
      withinRadius,
      fulfillmentType: chosenFulfillment,
      vehicleCategory,
      itemsSubtotal,
      freightCost,
      storeTotal,
      items: lineItems,
    });
  }

  return {
    groups: storeGroups,
    grandTotal,
  };
}
