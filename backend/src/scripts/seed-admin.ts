import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword, verifyPassword } from "../modules/auth/password.js";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

if (!email || !z.string().email().safeParse(email).success) {
  throw new Error("Set a valid ADMIN_EMAIL.");
}

if (!password || password.trim().length < 16) {
  throw new Error("Use at least 16 characters for ADMIN_PASSWORD.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString })
});

try {
const passwordHash = await hashPassword(password);
  const { count } = await prisma.user.createMany({
    data: [
      {
        email,
        name: "Krikbuzz Admin",
        passwordHash,
        role: "admin"
      }
    ],
    skipDuplicates: true
  });

  const account = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: {
      role: true,
      passwordHash: true
    }
  });

  if (account.role !== "admin") {
    throw new Error("This email belongs to a fan. No role was changed.");
  }

 if (!(await verifyPassword(account.passwordHash, password))) {
    throw new Error("Admin password mismatch. No password was changed.");
  }

  console.log(
    count === 1
      ? "Admin created and verified."
      : "Admin verified. No changes made."
  );
} finally {
  await prisma.$disconnect();
}
