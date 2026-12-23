import type {
  Prisma,
  PrismaClient
} from "../../generated/prisma/client.js";

const publicFields = {
  id: true,
  email: true,
  name: true,
  role: true
} as const satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{
  select: typeof publicFields;
}>;

type NewFan = {
  name: string;
  email: string;
  passwordHash: string;
};

export function createUserRepository(db: Pick<PrismaClient, "user">) {
  return {
    createFan({ name, email, passwordHash }: NewFan) {
      return db.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: "fan"
        },
        select: publicFields
      });
    },

    findForLogin(email: string) {
      return db.user.findUnique({
        where: { email },
        select: {
          ...publicFields,
          passwordHash: true
        }
      });
    },

    findById(id: string) {
      return db.user.findUnique({
        where: { id },
        select: publicFields
      });
    }
  };
}

export type UserRepository = ReturnType<typeof createUserRepository>;