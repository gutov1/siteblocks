import { PrismaClient } from "@prisma/client";
import { ensureDefaultPlans } from "../src/lib/plans.js";

const prisma = new PrismaClient();
await ensureDefaultPlans(prisma);
console.log("Тарифы «Старт», «Бизнес», «Про» созданы или обновлены");
await prisma.$disconnect();
