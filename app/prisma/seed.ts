import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

// ScoreLab's local seed.
//
// Test structure (subjects, sections, domains), scale tables, and diagnostic
// questions are NOT seeded here. They are Atlas-owned content (ADR-008),
// seeded in the Atlas repo (atlas#8) and read by ScoreLab over HTTP only.
//
// Add ScoreLab-owned local development data below as it is needed.

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Nothing to seed: ScoreLab content lives in Atlas (ADR-008)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
