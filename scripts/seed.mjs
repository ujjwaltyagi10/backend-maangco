/**
 * One-time seed script — populates dsa_questions, sd_questions,
 * frontend_questions, roadmap_weeks, roadmap_days from the frontend data files.
 *
 * Run from LCAuth-Backend/:
 *   node --experimental-strip-types --import ./scripts/asset-mock-loader.mjs ./scripts/seed.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import dotenv from "dotenv";
dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_SRC = path.resolve(__dirname, "../../prepDoc/src");
const AUGUST_DATA_ROOT = path.resolve(__dirname, "../../AugustData");

// ── path-alias shim (@/ → FRONTEND_SRC/) ─────────────────────
// Node can't resolve @/ aliases. We monkeypatch by importing files directly.
// The data files only use @/types/maangco which are type-only (erased at runtime).

async function importTs(relPath) {
  const abs = path.join(FRONTEND_SRC, relPath);
  return import(pathToFileURL(abs).href);
}

console.log("📦 Loading frontend data files...");

// system-design.ts and frontend.ts don't import images — safe to import directly.
const [sdMod, feMod] = await Promise.all([
  importTs("data/system-design.ts"),
  importTs("data/frontend.ts"),
]);

const systemDesignQuestions = sdMod.systemDesignQuestions;
const { roadmapWeeks, frontendQuestions } = feMod;

console.log(`✅ Loaded: ${systemDesignQuestions.length} SD questions, ${frontendQuestions.length} FE questions`);

// ── Load DSA data from AugustData/all (both timeframes) ────────
console.log("📦 Loading AugustData/all (30-days + 3-months)...");

function loadAllTimeframe(label) {
  const filePath = path.join(AUGUST_DATA_ROOT, "all", `${label}.json`);
  const raw = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  return raw.data.favoriteQuestionList.questions;
}

const all30d = loadAllTimeframe("30-days");
const all3m = loadAllTimeframe("3-months");
console.log(`✅ Loaded: ${all30d.length} questions (30-days), ${all3m.length} questions (3-months)`);

// Merge the two timeframe-scoped "all" catalogs into one canonical catalog —
// one row per questionFrontendId, each company's frequency carrying both
// windows: { last30d, last3m }, either possibly null if absent from that
// timeframe's file.
const dsaCatalog = new Map();

function mergeTimeframe(questions, windowKey) {
  for (const q of questions) {
    const fid = q.questionFrontendId;
    let entry = dsaCatalog.get(fid);
    if (!entry) {
      entry = {
        questionFrontendId: fid,
        title: q.title,
        titleSlug: q.titleSlug,
        difficulty: q.difficulty,
        topicTags: q.topicTags,
        globalFrequency: { last30d: null, last3m: null },
        companyFrequencies: {},
      };
      dsaCatalog.set(fid, entry);
    }
    entry.globalFrequency[windowKey] = q.globalFrequency;
    for (const [company, freq] of Object.entries(q.frequencyData.companyFrequencies)) {
      if (!entry.companyFrequencies[company]) {
        entry.companyFrequencies[company] = { last30d: null, last3m: null };
      }
      entry.companyFrequencies[company][windowKey] = freq;
    }
  }
}

mergeTimeframe(all30d, "last30d");
mergeTimeframe(all3m, "last3m");

const dsaRows = Array.from(dsaCatalog.values()).map((entry) => [
  entry.questionFrontendId,
  entry.title,
  entry.titleSlug,
  entry.difficulty,
  JSON.stringify(entry.topicTags),
  JSON.stringify(entry.globalFrequency),
  JSON.stringify(entry.companyFrequencies),
  Object.keys(entry.companyFrequencies).length,
]);

console.log(`✅ Merged DSA catalog: ${dsaRows.length} unique questions`);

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

// ── Rebuild dsa_questions for the new canonical-catalog schema ─
// This is a one-time migration cutover, not the ongoing refresh pattern:
// the old schema (one row per company+question pair) is incompatible with
// the new one (one row per question, companies as JSONB keys), so it has to
// be dropped and recreated rather than altered. A future monthly data
// refresh should NOT repeat this drop — it should just re-run the INSERT
// below (which upserts by questionFrontendId) against the already-correct
// schema.
console.log("⚠️  Dropping and recreating dsa_questions for the new schema...");
await sequelize.query(`DROP TABLE IF EXISTS dsa_questions;`);
await sequelize.query(`
  CREATE TABLE dsa_questions (
    "questionFrontendId" VARCHAR(20) PRIMARY KEY,
    title TEXT NOT NULL,
    "titleSlug" VARCHAR(200) NOT NULL,
    difficulty VARCHAR(10) NOT NULL,
    "topicTags" JSONB DEFAULT '[]',
    "globalFrequency" JSONB DEFAULT '{"last30d":null,"last3m":null}',
    "companyFrequencies" JSONB DEFAULT '{}',
    "companiesAsked" INT DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS dsa_questions_difficulty ON dsa_questions(difficulty);
  CREATE INDEX IF NOT EXISTS dsa_questions_companies_asked ON dsa_questions("companiesAsked");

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

const DSA_CHUNK = 500;
for (let i = 0; i < dsaRows.length; i += DSA_CHUNK) {
  const chunk = dsaRows.slice(i, i + DSA_CHUNK);
  const placeholders = chunk.map((_, idx) => {
    const b = idx * 8;
    return `($${b+1},$${b+2},$${b+3},$${b+4},$${b+5}::jsonb,$${b+6}::jsonb,$${b+7}::jsonb,$${b+8})`;
  }).join(",");
  await sequelize.query(
    `INSERT INTO dsa_questions
       ("questionFrontendId",title,"titleSlug",difficulty,"topicTags","globalFrequency","companyFrequencies","companiesAsked")
     VALUES ${placeholders}
     ON CONFLICT ("questionFrontendId") DO UPDATE SET
       title=EXCLUDED.title,
       "titleSlug"=EXCLUDED."titleSlug",
       difficulty=EXCLUDED.difficulty,
       "topicTags"=EXCLUDED."topicTags",
       "globalFrequency"=EXCLUDED."globalFrequency",
       "companyFrequencies"=EXCLUDED."companyFrequencies",
       "companiesAsked"=EXCLUDED."companiesAsked"`,
    { bind: chunk.flat() },
  );
  process.stdout.write(`\r  DSA: ${Math.min(i + DSA_CHUNK, dsaRows.length)}/${dsaRows.length}`);
}
console.log(`\n✅ DSA: ${dsaRows.length} rows upserted`);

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
