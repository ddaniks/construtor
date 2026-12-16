export interface CartItemInput {
    storeItemId: string;
    quantity: number;
    fulfillmentType?: 'DELIVERY' | 'PICKUP';
    deliveryMode?: 'EXPRESS' | 'SCHEDULED';
}
export declare function simulateMultiStoreCart(customerLat: number, customerLon: number, items: CartItemInput[]): Promise<{
    groups: {
        storeId: any;
        storeName: any;
        distanceKm: number;
        withinRadius: boolean;
        allowPickup: any;
        fulfillmentType: any;
        deliveryMode: "EXPRESS" | "SCHEDULED";
        enableScheduledDelivery: any;
        scheduledDiscountPercent: any;
        expressFreightCost: number;
        scheduledFreightCost: number;
        freeShippingApplied: any;
        amountMissingForFreeShipping: number;
        totalWeightKg: any;
        exceedsMaxCapacity: boolean;
        maxSupportedWeightKg: number;
        vehicleCategory: any;
        vehicleTrips: number;
        itemsSubtotal: any;
        freightCost: number;
        groupTotal: number;
        items: any;
    }[];
    grandTotal: number;
}>;
//# sourceMappingURL=checkoutService.d.ts.map