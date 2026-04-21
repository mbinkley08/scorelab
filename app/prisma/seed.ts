import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.test.upsert({
    where: { name: "ACT" },
    update: {},
    create: { name: "ACT", displayName: "ACT" },
  });

  await prisma.test.upsert({
    where: { name: "SAT" },
    update: {},
    create: { name: "SAT", displayName: "SAT" },
  });

  console.log("Seeded: ACT and SAT test records");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
