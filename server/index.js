require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const Paper = require("./models/Paper");
const paperRoutes = require("./routes/paperRoutes");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

// Middleware: allow requests from our future React app and parse JSON bodies.
app.use(cors());
app.use(express.json());

// Health check route to verify server status and database connectivity.
app.get("/api/health", async (_req, res, next) => {
  try {
    const isConnected = mongoose.connection.readyState === 1;
    const paperCount = isConnected ? await Paper.countDocuments() : 0;

    res.json({
      status: "ok",
      database: isConnected ? "connected" : "disconnected",
      dataSource: isConnected ? "mongodb" : "legacy-fallback",
      paperCount,
    });
  } catch (error) {
    next(error);
  }
});

// Day 2 REST API routes
app.use("/api", paperRoutes);

// 404 and centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

async function connectDatabase() {
  if (!MONGO_URI || MONGO_URI.includes("<username>") || MONGO_URI.includes("<password>")) {
    console.warn("MONGO_URI not configured yet. Running server with legacy fallback data.");
    return;
  }

  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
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
