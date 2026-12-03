require("dotenv").config();
const mongoose = require("mongoose");
const Paper = require("./models/Paper");
const { loadLegacyNotesData, buildPaperDocuments } = require("./utils/legacyNotes");

async function seedDatabase() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri || mongoUri.includes("<username>") || mongoUri.includes("<password>")) {
    console.error(
      "Error: Please set your real MongoDB connection string in server/.env before running npm run seed."
    );
    process.exit(1);
  }

  try {
    const notesData = loadLegacyNotesData();
    const { documents, activeLinksCount } = buildPaperDocuments(notesData);

    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB");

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
