/**
 * One-time seed script — populates dsa_questions, sd_questions,
 * frontend_questions, roadmap_weeks, roadmap_days from the frontend data files.
 *
 * Run from LCAuth-Backend/:
 *   node --experimental-strip-types --import ./scripts/asset-mock-loader.mjs ./scripts/seed.mjs
 */

import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import dotenv from "dotenv";
dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_SRC = path.resolve(__dirname, "../../prepDoc/src");

// ── path-alias shim (@/ → FRONTEND_SRC/) ─────────────────────
// Node can't resolve @/ aliases. We monkeypatch by importing files directly.
// The data files only use @/types/maangco which are type-only (erased at runtime).

async function importTs(relPath) {
  const abs = path.join(FRONTEND_SRC, relPath);
  return import(pathToFileURL(abs).href);
}

console.log("📦 Loading frontend data files...");

// system-design.ts and frontend.ts don't import images — safe to import directly.
// dsa.ts imports images which are handled by asset-mock-loader.mjs.
const [sdMod, feMod, dsaMod] = await Promise.all([
  importTs("data/system-design.ts"),
  importTs("data/frontend.ts"),
  importTs("data/dsa.ts"),
]);

const systemDesignQuestions = sdMod.systemDesignQuestions;
const { roadmapWeeks, frontendQuestions } = feMod;
const dsaCompanies = dsaMod.dsaCompanies; // exported array of DsaCompany

console.log(`✅ Loaded: ${systemDesignQuestions.length} SD questions, ${frontendQuestions.length} FE questions, ${dsaCompanies.length} DSA companies`);

// ── Connect to DB ─────────────────────────────────────────────
import pg from "pg";
import { Sequelize } from "sequelize";

const ssl = process.env.DB_SSL === "true" ? { require: true, rejectUnauthorized: false } : false;
const sequelize = new Sequelize(
  process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASS,
  { host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 6543, dialect: "postgres", dialectModule: pg, logging: false, dialectOptions: ssl ? { ssl } : {} },
);

await sequelize.authenticate();
console.log("✅ DB connected");

// ── Create tables if they don't exist ────────────────────────
await sequelize.query(`
  CREATE TABLE IF NOT EXISTS dsa_questions (
    id VARCHAR(120) PRIMARY KEY,
    "leetcodeId" INT NOT NULL,
    company VARCHAR(100) NOT NULL,
    title TEXT NOT NULL,
    difficulty VARCHAR(10) NOT NULL,
    frequency INT DEFAULT 0,
    tags TEXT[] DEFAULT '{}',
    url TEXT
  );
  CREATE INDEX IF NOT EXISTS dsa_questions_company ON dsa_questions(company);
  CREATE INDEX IF NOT EXISTS dsa_questions_difficulty ON dsa_questions(difficulty);

  CREATE TABLE IF NOT EXISTS sd_questions (
    id VARCHAR(30) PRIMARY KEY,
    number INT NOT NULL,
    title TEXT NOT NULL,
    companies TEXT[] DEFAULT '{}',
    frequency VARCHAR(10) NOT NULL,
    "designLevel" VARCHAR(10) NOT NULL,
    category VARCHAR(100) NOT NULL,
    timeframe VARCHAR(50),
    "articleUrl" TEXT
  );

  CREATE TABLE IF NOT EXISTS frontend_questions (
    id VARCHAR(30) PRIMARY KEY,
    number INT NOT NULL,
    category VARCHAR(100) NOT NULL,
    text TEXT NOT NULL,
    difficulty VARCHAR(20) NOT NULL,
    topic VARCHAR(100)
  );

  CREATE TABLE IF NOT EXISTS roadmap_weeks (
    id VARCHAR(10) PRIMARY KEY,
    "weekNum" VARCHAR(5) NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    "numColor" VARCHAR(20)
  );

  CREATE TABLE IF NOT EXISTS roadmap_days (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "weekId" VARCHAR(10) NOT NULL,
    day INT NOT NULL,
    topic TEXT NOT NULL,
    subs TEXT,
    tag VARCHAR(20),
    UNIQUE("weekId", day)
  );
`);
console.log("✅ Tables ready");

// ── Seed DSA questions ────────────────────────────────────────
console.log("🌱 Seeding DSA questions...");
// Flatten all questions; generate a unique id per (company, leetcodeId) pair
const allDsaRows = dsaCompanies.flatMap((company) =>
  company.questions.map((q) => [
    q.id,
    q.number,
    company.name,
    q.title,
    q.difficulty,
    q.frequency,
    `{${(q.tags ?? []).map((t) => `"${t.replace(/"/g, '\\"')}"`).join(",")}}`,
    q.url,
  ]),
);
// Deduplicate by id (first occurrence wins) — same question can appear in multiple company lists
const dsaRowMap = new Map(allDsaRows.map((r) => [r[0], r]));
const uniqueDsaRows = Array.from(dsaRowMap.values());

const DSA_CHUNK = 500;
for (let i = 0; i < uniqueDsaRows.length; i += DSA_CHUNK) {
  const chunk = uniqueDsaRows.slice(i, i + DSA_CHUNK);
  const placeholders = chunk.map((_, idx) => {
    const base = idx * 8;
    return `($${base+1},$${base+2},$${base+3},$${base+4},$${base+5},$${base+6},$${base+7},$${base+8})`;
  }).join(",");
  const values = chunk.flat();
  await sequelize.query(
    `INSERT INTO dsa_questions (id,"leetcodeId",company,title,difficulty,frequency,tags,url)
     VALUES ${placeholders}
     ON CONFLICT (id) DO UPDATE SET frequency=EXCLUDED.frequency, tags=EXCLUDED.tags`,
    { bind: values },
  );
  process.stdout.write(`\r  DSA: ${Math.min(i + DSA_CHUNK, uniqueDsaRows.length)}/${uniqueDsaRows.length}`);
}
console.log(`\n✅ DSA: ${uniqueDsaRows.length} rows upserted`);

// ── Seed System Design questions ──────────────────────────────
console.log("🌱 Seeding System Design questions...");
const sdRows = systemDesignQuestions.map((q) => [
  q.id, q.number, q.title,
  `{${q.companies.map((c) => `"${c.replace(/"/g, '\\"')}"`).join(",")}}`,
  q.frequency, q.designLevel, q.category,
  q.timeframe ?? null, q.articleUrl ?? null,
]);
{
  const SD_CHUNK = 500;
  for (let i = 0; i < sdRows.length; i += SD_CHUNK) {
    const chunk = sdRows.slice(i, i + SD_CHUNK);
    const placeholders = chunk.map((_, idx) => {
      const b = idx * 9;
      return `($${b+1},$${b+2},$${b+3},$${b+4},$${b+5},$${b+6},$${b+7},$${b+8},$${b+9})`;
    }).join(",");
    await sequelize.query(
      `INSERT INTO sd_questions (id,number,title,companies,frequency,"designLevel",category,timeframe,"articleUrl")
       VALUES ${placeholders}
       ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title,companies=EXCLUDED.companies,frequency=EXCLUDED.frequency`,
      { bind: chunk.flat() },
    );
  }
}
console.log(`✅ System Design: ${sdRows.length} rows upserted`);

// ── Seed Frontend questions ───────────────────────────────────
console.log("🌱 Seeding Frontend questions...");
const feRows = frontendQuestions.map((q) => [
  q.id, Number(q.id.replace("fe-", "")) || 0,
  q.category, q.prompt, q.difficulty, q.topic ?? null,
]);
{
  const FE_CHUNK = 500;
  for (let i = 0; i < feRows.length; i += FE_CHUNK) {
    const chunk = feRows.slice(i, i + FE_CHUNK);
    const placeholders = chunk.map((_, idx) => {
      const b = idx * 6;
      return `($${b+1},$${b+2},$${b+3},$${b+4},$${b+5},$${b+6})`;
    }).join(",");
    await sequelize.query(
      `INSERT INTO frontend_questions (id,number,category,text,difficulty,topic)
       VALUES ${placeholders}
       ON CONFLICT (id) DO UPDATE SET text=EXCLUDED.text`,
      { bind: chunk.flat() },
    );
  }
}
console.log(`✅ Frontend: ${feRows.length} rows upserted`);

// ── Seed Roadmap ──────────────────────────────────────────────
console.log("🌱 Seeding Roadmap...");
for (const week of roadmapWeeks) {
  await sequelize.query(
    `INSERT INTO roadmap_weeks (id, "weekNum", title, subtitle, "numColor")
     VALUES (:id, :weekNum, :title, :subtitle, :numColor)
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`,
    {
      replacements: {
        id: week.id,
        weekNum: week.label,
        title: week.title,
        subtitle: week.subtitle ?? null,
        numColor: week.accent ?? null,
      },
      type: sequelize.QueryTypes.INSERT,
    },
  );

  for (const day of (week.days ?? [])) {
    await sequelize.query(
      `INSERT INTO roadmap_days ("weekId", day, topic, subs, tag)
       VALUES (:weekId, :day, :topic, :subs, :tag)
       ON CONFLICT DO NOTHING`,
      {
        replacements: {
          weekId: week.id,
          day: day.day,
          topic: day.title ?? day.topic,
          subs: day.summary ?? null,
          tag: day.tag ?? null,
        },
        type: sequelize.QueryTypes.INSERT,
      },
    );
  }
}
console.log(`✅ Roadmap: ${roadmapWeeks.length} weeks seeded`);

await sequelize.close();
console.log("\n🎉 Seed complete!");
