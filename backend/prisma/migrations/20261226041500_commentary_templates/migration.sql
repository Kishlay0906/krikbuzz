CREATE TABLE "commentary_templates" (
  "event_key" TEXT NOT NULL,

  "variant" INTEGER NOT NULL
    CHECK ("variant" BETWEEN 0 AND 3),

  "provider" TEXT NOT NULL
    CHECK ("provider" IN ('gemini', 'groq')),

  "created_at" TIMESTAMPTZ(3) NOT NULL
    DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY ("event_key", "variant")
);