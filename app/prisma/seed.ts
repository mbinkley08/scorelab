import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function seedDomain(testSectionId: string, name: string) {
  const existing = await prisma.domain.findFirst({ where: { testSectionId, name } });
  if (!existing) {
    await prisma.domain.create({ data: { testSectionId, name } });
  }
}

async function main() {
  // ── Tests ──────────────────────────────────────────────────────────────────
  const act = await prisma.test.upsert({
    where: { name: "ACT" },
    update: {},
    create: { name: "ACT", displayName: "ACT" },
  });

  const sat = await prisma.test.upsert({
    where: { name: "SAT" },
    update: {},
    create: { name: "SAT", displayName: "SAT" },
  });

  console.log("Seeded: ACT and SAT tests");

  // ── ACT Sections ───────────────────────────────────────────────────────────
  const actMath = await prisma.testSection.upsert({
    where: { testId_name: { testId: act.id, name: "MATH" } },
    update: {},
    create: { testId: act.id, name: "MATH", displayName: "Math", timeLimitMinutes: 60, questionCount: 60 },
  });

  const actEnglish = await prisma.testSection.upsert({
    where: { testId_name: { testId: act.id, name: "ENGLISH" } },
    update: {},
    create: { testId: act.id, name: "ENGLISH", displayName: "English", timeLimitMinutes: 45, questionCount: 75 },
  });

  const actReading = await prisma.testSection.upsert({
    where: { testId_name: { testId: act.id, name: "READING" } },
    update: {},
    create: { testId: act.id, name: "READING", displayName: "Reading", timeLimitMinutes: 35, questionCount: 40 },
  });

  const actScience = await prisma.testSection.upsert({
    where: { testId_name: { testId: act.id, name: "SCIENCE" } },
    update: {},
    create: { testId: act.id, name: "SCIENCE", displayName: "Science", timeLimitMinutes: 35, questionCount: 40 },
  });

  const actWriting = await prisma.testSection.upsert({
    where: { testId_name: { testId: act.id, name: "WRITING" } },
    update: {},
    create: { testId: act.id, name: "WRITING", displayName: "Writing", timeLimitMinutes: 40, questionCount: 1 },
  });

  // ── SAT Sections ───────────────────────────────────────────────────────────
  // SAT Reading/Writing uses the READING enum value; displayName clarifies it.
  const satMath = await prisma.testSection.upsert({
    where: { testId_name: { testId: sat.id, name: "MATH" } },
    update: {},
    create: { testId: sat.id, name: "MATH", displayName: "Math", timeLimitMinutes: 70, questionCount: 44 },
  });

  const satReadingWriting = await prisma.testSection.upsert({
    where: { testId_name: { testId: sat.id, name: "READING" } },
    update: {},
    create: { testId: sat.id, name: "READING", displayName: "Reading and Writing", timeLimitMinutes: 64, questionCount: 54 },
  });

  console.log("Seeded: ACT and SAT sections");

  // ── Domains ────────────────────────────────────────────────────────────────
  const domainMap: { sectionId: string; names: string[] }[] = [
    {
      sectionId: actMath.id,
      names: ["Number & Quantity", "Algebra", "Functions", "Geometry", "Statistics & Probability"],
    },
    {
      sectionId: actEnglish.id,
      names: ["Conventions of Standard English", "Production of Writing", "Knowledge of Language"],
    },
    {
      sectionId: actReading.id,
      names: ["Key Ideas & Details", "Craft & Structure", "Integration of Knowledge & Ideas"],
    },
    {
      sectionId: actScience.id,
      names: ["Interpretation of Data", "Scientific Investigation", "Evaluation of Models"],
    },
    {
      sectionId: actWriting.id,
      names: ["Essays"],
    },
    {
      sectionId: satMath.id,
      names: ["Algebra", "Advanced Math", "Problem-Solving & Data Analysis", "Geometry & Trigonometry"],
    },
    {
      sectionId: satReadingWriting.id,
      names: ["Information & Ideas", "Craft & Structure", "Expression of Ideas", "Standard English Conventions"],
    },
  ];

  for (const { sectionId, names } of domainMap) {
    for (const name of names) {
      await seedDomain(sectionId, name);
    }
  }

  console.log("Seeded: all domains");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
