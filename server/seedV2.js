require("dotenv").config();
const mongoose = require("mongoose");
const { connectMongo } = require("./config/db");
const Subject = require("./models/Subject");
const Resource = require("./models/Resource");
const { loadLegacyNotesData, buildV2SeedPayloads } = require("./utils/legacyNotes");

function subjectKey(branch, semester, name) {
  return `${branch}::${semester}::${name}`;
}

/**
 * Verifies that every active legacy subject and Google Drive URL exists in MongoDB.
 */
async function verifyMigration(expectedSubjects, expectedResources) {
  const dbSubjectCount = await Subject.countDocuments();
  const dbPyqCount = await Resource.countDocuments({ category: "PYQ" });

  const dbUrls = new Set(
    (await Resource.find({ category: "PYQ" }, { url: 1, _id: 0 }).lean()).map((r) => r.url)
  );
  const missingUrls = expectedResources
    .map((r) => r.url)
    .filter((url) => !dbUrls.has(url));

  return {
    dbSubjectCount,
    expectedSubjectCount: expectedSubjects.length,
    dbPyqCount,
    expectedPyqCount: expectedResources.length,
    missingUrlCount: missingUrls.length,
    passed:
      dbSubjectCount >= expectedSubjects.length &&
      dbPyqCount >= expectedResources.length &&
      missingUrls.length === 0,
  };
}

async function runSeedV2() {
  const isDryRun = process.argv.includes("--dry-run");
  const notesData = loadLegacyNotesData();
  const { subjects, resources, stats } = buildV2SeedPayloads(notesData);

  if (isDryRun) {
    console.log("DRY RUN (no database writes):");
    console.log(stats);
    if (stats.subjectCount !== 204 || stats.resourceCount !== 153) {
      throw new Error(
        `Unexpected legacy counts: expected 204 subjects and 153 links, got ${stats.subjectCount} and ${stats.resourceCount}`
      );
    }
    console.log("SEED_V2_DRY_RUN_PASSED");
    return;
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri || mongoUri.includes("<username>") || mongoUri.includes("<password>")) {
    console.error("Error: Please set a valid MONGO_URI in server/.env before seeding.");
    process.exit(1);
  }

  try {
    await connectMongo(mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log("Connected to MongoDB Atlas");

    // 1. Upsert all 204 subjects idempotently.
    const subjectOps = subjects.map((sub) => ({
      updateOne: {
        filter: { branch: sub.branch, semester: sub.semester, name: sub.name },
        update: { $set: sub },
        upsert: true,
      },
    }));
    const subjectResult = await Subject.bulkWrite(subjectOps);

    // 2. Build a lookup map from (branch, semester, subject) -> Subject._id.
    const storedSubjects = await Subject.find({}, { _id: 1, branch: 1, semester: 1, name: 1 }).lean();
    const subjectIdMap = new Map(
      storedSubjects.map((s) => [subjectKey(s.branch, s.semester, s.name), s._id])
    );

    // 3. Upsert all 153 active PYQ Drive links linked to their Subject document.
    const resourceOps = resources.map((res) => {
      const subjectId = subjectIdMap.get(subjectKey(res.branch, res.semester, res.subject));
      if (!subjectId) {
        throw new Error(`Missing Subject ID for ${res.branch} Sem ${res.semester} - ${res.subject}`);
      }

      return {
        updateOne: {
          filter: {
            branch: res.branch,
            semester: res.semester,
            subject: res.subject,
            category: res.category,
            year: res.year,
            examType: res.examType,
          },
          update: { $set: { ...res, subjectId } },
          upsert: true,
        },
      };
    });
    const resourceResult = await Resource.bulkWrite(resourceOps);

    // 4. Verify all counts and URLs against legacy notes-data.js.
    const verification = await verifyMigration(subjects, resources);

    console.log("V2 Seed Summary:", {
      subjectsUpserted: subjectResult.upsertedCount,
      subjectsMatched: subjectResult.matchedCount,
      resourcesUpserted: resourceResult.upsertedCount,
      resourcesMatched: resourceResult.matchedCount,
      verification,
    });

    if (!verification.passed) {
      throw new Error("Migration verification failed! Check counts or missing URLs above.");
    }
    console.log("SEED_V2_VERIFICATION_PASSED");
  } catch (error) {
    console.error("V2 Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

runSeedV2();
