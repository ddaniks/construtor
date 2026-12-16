"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulateMultiStoreCart = simulateMultiStoreCart;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const VEHICLE_RANK = {
    MOTO: 1,
    UTILITY: 2,
    TRUCK: 3,
};
const MAX_TRIPS_PER_ORDER = 3;
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c * 1.25).toFixed(2));
}
async function simulateMultiStoreCart(customerLat, customerLon, items) {
    const storeItems = await prisma.storeItem.findMany({
        where: { id: { in: items.map((i) => i.storeItemId) }, active: true },
        include: { product: true, store: true },
    });
    const groupsMap = new Map();
    for (const input of items) {
        const dbItem = storeItems.find((si) => si.id === input.storeItemId);
        if (!dbItem || input.quantity <= 0)
            continue;
        const store = dbItem.store;
        if (!groupsMap.has(store.id)) {
            groupsMap.set(store.id, {
                store,
                fulfillmentType: input.fulfillmentType || 'DELIVERY',
                deliveryMode: input.deliveryMode || 'EXPRESS',
                items: [],
                itemsSubtotal: 0,
                totalWeightKg: 0,
                minVehicleByItem: 'MOTO',
            });
        }
        const group = groupsMap.get(store.id);
        if (input.fulfillmentType)
            group.fulfillmentType = input.fulfillmentType;
        if (input.deliveryMode)
            group.deliveryMode = input.deliveryMode;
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
        // Se a loja não ativou entrega agendada, força EXPRESS
        const effectiveDeliveryMode = store.enableScheduledDelivery && group.deliveryMode === 'SCHEDULED' ? 'SCHEDULED' : 'EXPRESS';
        const fleetCandidates = [
            {
                category: 'MOTO',
                available: store.hasMoto && store.motoMaxWeightKg > 0,
                maxWeight: store.motoMaxWeightKg,
                base: store.motoBaseFreight,
                perKm: store.motoFreightPerKm,
            },
            {
                category: 'UTILITY',
                available: store.hasUtility && store.utilMaxWeightKg > 0,
                maxWeight: store.utilMaxWeightKg,
                base: store.utilBaseFreight,
                perKm: store.utilFreightPerKm,
            },
            {
                category: 'TRUCK',
                available: store.hasTruck && store.truckMaxWeightKg > 0,
                maxWeight: store.truckMaxWeightKg,
                base: store.truckBaseFreight,
                perKm: store.truckFreightPerKm,
            },
        ];
        const viableOptions = fleetCandidates
            .filter((v) => v.available && VEHICLE_RANK[v.category] >= VEHICLE_RANK[minVehicleByItem])
            .map((v) => {
            const trips = Math.max(1, Math.ceil(totalWeightKg / v.maxWeight));
            const singleTripCost = v.base + distanceKm * v.perKm;
            const totalFreight = Number((singleTripCost * trips).toFixed(2));
            return {
                category: v.category,
                trips,
                totalFreight,
            };
        })
            .filter((opt) => opt.trips <= MAX_TRIPS_PER_ORDER)
            .sort((a, b) => a.totalFreight - b.totalFreight);
        const bestOption = viableOptions[0] || null;
        const exceedsMaxCapacity = fulfillmentType === 'DELIVERY' && !bestOption;
        const activeMaxWeights = fleetCandidates
            .filter((v) => v.available && VEHICLE_RANK[v.category] >= VEHICLE_RANK[minVehicleByItem])
            .map((v) => v.maxWeight * MAX_TRIPS_PER_ORDER);
        const maxSupportedWeightKg = activeMaxWeights.length > 0 ? Math.max(...activeMaxWeights) : 0;
        const baseExpressFreight = fulfillmentType === 'DELIVERY' && bestOption ? bestOption.totalFreight : 0;
        const scheduledDiscountFactor = Math.max(0, Math.min(100, store.scheduledDiscountPercent)) / 100;
        const baseScheduledFreight = Number((baseExpressFreight * (1 - scheduledDiscountFactor)).toFixed(2));
        let freightCost = fulfillmentType === 'DELIVERY'
            ? effectiveDeliveryMode === 'SCHEDULED'
                ? baseScheduledFreight
                : baseExpressFreight
            : 0;
        // Verifica elegibilidade para Frete Grátis opcional (se ativado pela loja)
        const eligibleForFreeShippingRadiusAndWeight = store.enableFreeShipping &&
            withinRadius &&
            distanceKm <= store.freeShippingMaxDistanceKm &&
            totalWeightKg <= store.freeShippingMaxWeightKg;
        const freeShippingApplied = fulfillmentType === 'DELIVERY' &&
            !exceedsMaxCapacity &&
            eligibleForFreeShippingRadiusAndWeight &&
            itemsSubtotal >= store.freeShippingMinOrder;
        if (freeShippingApplied) {
            freightCost = 0;
        }
        const amountMissingForFreeShipping = fulfillmentType === 'DELIVERY' &&
            eligibleForFreeShippingRadiusAndWeight &&
            itemsSubtotal < store.freeShippingMinOrder
            ? Number((store.freeShippingMinOrder - itemsSubtotal).toFixed(2))
            : 0;
        const groupTotal = Number((itemsSubtotal + freightCost).toFixed(2));
        grandTotal = Number((grandTotal + groupTotal).toFixed(2));
        groups.push({
            storeId: store.id,
            storeName: store.name,
            distanceKm,
            withinRadius,
            allowPickup: store.allowPickup,
            fulfillmentType,
            deliveryMode: effectiveDeliveryMode,
            enableScheduledDelivery: store.enableScheduledDelivery,
            scheduledDiscountPercent: store.scheduledDiscountPercent,
            expressFreightCost: baseExpressFreight,
            scheduledFreightCost: baseScheduledFreight,
            freeShippingApplied,
            amountMissingForFreeShipping,
            totalWeightKg,
            exceedsMaxCapacity,
            maxSupportedWeightKg,
            vehicleCategory: bestOption ? bestOption.category : minVehicleByItem,
            vehicleTrips: bestOption ? bestOption.trips : 1,
            itemsSubtotal,
            freightCost,
            groupTotal,
            items: group.items,
        });
    }
    return { groups, grandTotal };
}
//# sourceMappingURL=checkoutService.js.map