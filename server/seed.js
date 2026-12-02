const fs = require("fs");
const path = require("path");
const vm = require("vm");
require("dotenv").config();
const mongoose = require("mongoose");
const Paper = require("./models/Paper");

const LEGACY_DATA_PATH = path.resolve(__dirname, "..", "notes-data.js");

/**
 * Safely reads the legacy notes-data.js file and extracts its notesData object
 * without modifying the original static website file.
 */
function loadLegacyNotesData(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(`${code}\nmodule.exports = notesData;`, sandbox);
  return sandbox.module.exports;
}

function normalizeLink(value) {
  if (!value || value === "#") return "";
  return String(value).trim();
}

/**
 * Flattens notesData[branch][semester][subject][year] into an array of
 * Paper documents ready for MongoDB.
 */
function buildPaperDocuments(notesData) {
  const documents = [];
  let activeLinksCount = 0;

  for (const [branch, semesters] of Object.entries(notesData)) {
    for (const [semester, subjects] of Object.entries(semesters)) {
      for (const [subject, years] of Object.entries(subjects)) {
        for (const [year, exams] of Object.entries(years)) {
          const midTermUrl = normalizeLink(exams["Mid Term"]);
          const endTermUrl = normalizeLink(exams["End Term"]);

          if (midTermUrl) activeLinksCount++;
          if (endTermUrl) activeLinksCount++;

          documents.push({
            branch: branch.trim(),
            semester: Number(semester),
            subject: subject.trim(),
            year: Number(year),
            midTermUrl,
            endTermUrl,
          });
        }
      }
    }
  }

  return { documents, activeLinksCount };
}

async function seedDatabase() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri || mongoUri.includes("<username>") || mongoUri.includes("<password>")) {
    console.error(
      "Error: Please set your real MongoDB Atlas connection string in server/.env before running npm run seed."
    );
    process.exit(1);
  }

  try {
    const notesData = loadLegacyNotesData(LEGACY_DATA_PATH);
    const { documents, activeLinksCount } = buildPaperDocuments(notesData);

    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB Atlas");

    // Upsert each record so running the seed script multiple times never creates duplicates.
    const operations = documents.map((doc) => ({
      updateOne: {
        filter: {
          branch: doc.branch,
          semester: doc.semester,
          subject: doc.subject,
          year: doc.year,
        },
        update: { $set: doc },
        upsert: true,
      },
    }));

    const result = await Paper.bulkWrite(operations);

    console.log("Seed completed successfully!");
    console.log(`- Subject-year records processed: ${documents.length}`);
    console.log(`- New records inserted: ${result.upsertedCount}`);
    console.log(`- Existing records updated/matched: ${result.matchedCount}`);
    console.log(`- Active Google Drive links preserved: ${activeLinksCount}`);
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedDatabase();
