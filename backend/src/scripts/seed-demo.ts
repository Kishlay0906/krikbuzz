import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString })
});

const matchId = "demo";

const squads = {
  home: [
    "Arjun Mehta",
    "Kabir Rao",
    "Ishaan Sen",
    "Dev Malhotra",
    "Rohan Das",
    "Vivaan Shah",
    "Aman Iyer",
    "Neel Joshi",
    "Kunal Roy",
    "Aditya Nair",
    "Yash Verma"
  ],
  away: [
    "Ethan Ward",
    "Liam Fraser",
    "Noah Bennett",
    "Jack Collins",
    "Ryan Clarke",
    "Oliver Dean",
    "Lucas Hayes",
    "Max Doyle",
    "Finn Brooks",
    "Henry Reid",
    "Owen Walsh"
  ]
};

async function seedDemo() {
  const players = (["home", "away"] as const).flatMap((side) => {
    if (squads[side].length !== 11) {
      throw new Error(`Expected 11 players for ${side}`);
    }

    return squads[side].map((name, index) => ({
      matchId,
      side,
      name,
      battingOrder: index + 1
    }));
  });

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.match.createMany({
      data: [
        {
          id: matchId,
          homeTeam: "India",
          awayTeam: "Australia",
          oversPerInnings: 5
        }
      ],
      skipDuplicates: true
    });

    if (count === 0) {
      return "Demo already exists. No changes made.";
    }

    await tx.player.createMany({ data: players });

    const [striker, nonStriker] = await tx.player.findMany({
      where: { matchId, side: "home" },
      orderBy: { battingOrder: "asc" },
      take: 2,
      select: { id: true }
    });

    if (!striker || !nonStriker) {
      throw new Error("Missing opening batters");
    }

    await tx.match.update({
      where: { id: matchId },
      data: {
        strikerId: striker.id,
        nonStrikerId: nonStriker.id
      }
    });

    await tx.over.create({
      data: {
        matchId,
        cycleId: 1,
        innings: 1,
        number: 1
      }
    });

    return "Demo created with 22 players and over 1 open.";
  });
}

try {
  console.log(await seedDemo());
} finally {
  await prisma.$disconnect();
}