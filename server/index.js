require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const Paper = require("./models/Paper");

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

// Middleware: allow requests from our future React app and parse JSON bodies.
app.use(cors());
app.use(express.json());

// Simple health check route to verify the server and database connection.
app.get("/api/health", async (_req, res) => {
  try {
    const isConnected = mongoose.connection.readyState === 1;
    const paperCount = isConnected ? await Paper.countDocuments() : 0;

    res.json({
      status: "ok",
      database: isConnected ? "connected" : "disconnected",
      paperCount,
    });
  } catch (error) {
    res.status(500).json({ status: "error", message: error.message });
  }
});

async function connectDatabase() {
  if (!MONGO_URI || MONGO_URI.includes("<username>") || MONGO_URI.includes("<password>")) {
    console.warn("MONGO_URI not configured yet. Running server without database.");
    return;
  }

  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("Connected to MongoDB");
  } catch (error) {
    console.warn("MongoDB not connected yet (running without database):", error.message);
  }
}

function startServer() {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Connect in the background so /api/health stays reachable even if MongoDB is offline.
  connectDatabase();
}

startServer();
