import { Prisma, PrismaClient } from "@prisma/client";
import { ensureDefaultPlans } from "../src/lib/plans.js";
import { TEMPLATES } from "./templates.js";

const prisma = new PrismaClient();

await ensureDefaultPlans(prisma);
console.log("Тарифы «Старт», «Бизнес», «Про» созданы или обновлены");

for (const t of TEMPLATES) {
  const existing = await prisma.template.findFirst({ where: { name: t.name } });
  const data = {
    name: t.name,
    category: t.category,
    isPremium: t.isPremium,
    content: t.content as unknown as Prisma.InputJsonValue,
  };
  if (existing) await prisma.template.update({ where: { id: existing.id }, data });
  else await prisma.template.create({ data });
}
console.log(`Шаблонов в каталоге: ${TEMPLATES.length}`);
await prisma.$disconnect();
