require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { connectMongo } = require("./config/db");
const Paper = require("./models/Paper");
const Subject = require("./models/Subject");
const Resource = require("./models/Resource");
const paperRoutes = require("./routes/paperRoutes");
const resourceRoutes = require("./routes/resourceRoutes");
const authRoutes = require("./routes/authRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const { UPLOADS_DIR } = require("./middleware/upload");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

// Middleware: allow requests from our React app, parse JSON, and serve uploaded PDFs.
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(UPLOADS_DIR));

// Health check route to verify server status and database connectivity.
app.get("/api/health", async (_req, res, next) => {
  try {
    const isConnected = mongoose.connection.readyState === 1;
    const [paperCount, subjectCount, resourceCount] = isConnected
      ? await Promise.all([
          Paper.countDocuments(),
          Subject.countDocuments(),
          Resource.countDocuments(),
        ])
      : [0, 0, 0];

    res.json({
      status: "ok",
      database: isConnected ? "connected" : "disconnected",
      dataSource: isConnected ? "mongodb" : "legacy-fallback",
      paperCount,
      subjectCount,
      resourceCount,
    });
  } catch (error) {
    next(error);
  }
});

// REST API routes (legacy PYQ routes + V2 auth, subjects, and multi-category resources)
app.use("/api/auth", authRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api", paperRoutes);
app.use("/api", resourceRoutes);

// 404 and centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

async function connectDatabase() {
  if (!MONGO_URI || MONGO_URI.includes("<username>") || MONGO_URI.includes("<password>")) {
    console.warn("MONGO_URI not configured yet. Running server with legacy fallback data.");
    return;
  }

  try {
    await connectMongo(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("Connected to MongoDB");
  } catch (error) {
    console.warn("MongoDB not connected yet (using legacy fallback data):", error.message);
  }
}

function startServer() {
  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Connect in the background so the API stays testable even when MongoDB is offline.
  connectDatabase();
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer, connectDatabase };
