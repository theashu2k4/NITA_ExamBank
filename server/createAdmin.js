require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { connectMongo } = require("./config/db");
const User = require("./models/User");

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("Error: MONGO_URI is missing in server/.env");
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const promoteIndex = args.indexOf("--promote");

  try {
    await connectMongo(mongoUri, { serverSelectionTimeoutMS: 8000 });

    if (promoteIndex !== -1) {
      const targetEmail = String(args[promoteIndex + 1] || "")
        .trim()
        .toLowerCase();
      if (!targetEmail) {
        console.error("Usage: node createAdmin.js --promote <email>");
        process.exit(1);
      }

      const user = await User.findOneAndUpdate(
        { email: targetEmail },
        { $set: { role: "admin" } },
        { new: true }
      );
      if (!user) {
        console.error(`No user found with email '${targetEmail}'.`);
        process.exit(1);
      }

      console.log("Promoted user to admin:", user.toSafeJSON());
      return;
    }

    const email = String(args[0] || process.env.ADMIN_EMAIL || "")
      .trim()
      .toLowerCase();
    const password = String(args[1] || process.env.ADMIN_PASSWORD || "");
    const name = String(args[2] || process.env.ADMIN_NAME || "ExamBank Admin").trim();

    if (!email || password.length < 6) {
      console.error(
        "Usage:\n" +
          "  node createAdmin.js <email> <password> [name]\n" +
          "  node createAdmin.js --promote <existing-email>\n" +
          "(Password must be at least 6 characters.)"
      );
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await User.findOne({ email });

    if (existing) {
      existing.name = name;
      existing.passwordHash = passwordHash;
      existing.role = "admin";
      await existing.save();
      console.log("Updated existing user as admin:", existing.toSafeJSON());
    } else {
      const created = await User.create({
        name,
        email,
        passwordHash,
        role: "admin",
      });
      console.log("Created admin account:", created.toSafeJSON());
    }
  } catch (error) {
    console.error("createAdmin failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

main();
