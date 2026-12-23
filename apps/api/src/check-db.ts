import { prisma } from "./db.ts";

try {
  await prisma.$queryRaw`SELECT 1`;
  console.log("PostgreSQL connection is ready");
} finally {
  await prisma.$disconnect();
}
