import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

const IMMUTABLE_BLOCKED_OPS = ["update", "updateMany", "delete", "deleteMany"];

function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });

  return new PrismaClient({ adapter }).$extends({
    query: {
      message: {
        $allOperations({ operation, args, query }: { operation: string; args: object; query: (args: object) => Promise<unknown> }) {
          if (IMMUTABLE_BLOCKED_OPS.includes(operation)) {
            throw new Error(`${operation} is not permitted on Message`);
          }
          return query(args);
        },
      },
      studentAnswer: {
        $allOperations({ operation, args, query }: { operation: string; args: object; query: (args: object) => Promise<unknown> }) {
          if (IMMUTABLE_BLOCKED_OPS.includes(operation)) {
            throw new Error(`${operation} is not permitted on StudentAnswer`);
          }
          return query(args);
        },
      },
    },
  });
}

type PrismaClientWithExtensions = ReturnType<typeof createPrismaClient>;

const globalForPrisma = global as unknown as {
  prisma: PrismaClientWithExtensions | undefined;
};

export const db: PrismaClientWithExtensions =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
