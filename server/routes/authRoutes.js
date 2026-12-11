const express = require("express");
const { register, login, getCurrentUser } = require("../controllers/authController");
const { requireDatabase, protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", requireDatabase, register);
router.post("/login", requireDatabase, login);
router.get("/me", protect, getCurrentUser);

module.exports = router;
