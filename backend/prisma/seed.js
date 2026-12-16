"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma = new client_1.PrismaClient();
async function main() {
    const defaultPassword = await bcryptjs_1.default.hash('123456', 10);
    // 1. Admin da plataforma
    await prisma.user.upsert({
        where: { email: 'admin@construtor.com' },
        update: { passwordHash: defaultPassword },
        create: {
            name: 'Daniel Admin',
            email: 'admin@construtor.com',
            phone: '11999990000',
            passwordHash: defaultPassword,
            role: client_1.UserRole.ADMIN,
        },
    });
    // 2. Dois Lojistas (Depósitos)
    const merchant1 = await prisma.user.upsert({
        where: { email: 'deposito.norte@construtor.com' },
        update: { passwordHash: defaultPassword },
        create: {
            name: 'Carlos Silva',
            email: 'deposito.norte@construtor.com',
            phone: '11988881111',
            passwordHash: defaultPassword,
            role: client_1.UserRole.MERCHANT,
        },
    });
    const merchant2 = await prisma.user.upsert({
        where: { email: 'casa.obra@construtor.com' },
        update: { passwordHash: defaultPassword },
        create: {
            name: 'Fernanda Souza',
            email: 'casa.obra@construtor.com',
            phone: '11977772222',
            passwordHash: defaultPassword,
            role: client_1.UserRole.MERCHANT,
        },
    });
    // 3. Lojas vinculadas aos seus respectivos donos
    await prisma.store.upsert({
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
    await prisma.store.upsert({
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
    console.log('Senhas atualizadas com hash seguro (senha: 123456)!');
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map