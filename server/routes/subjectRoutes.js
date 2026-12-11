const express = require("express");
const {
  createSubject,
  updateSubject,
  deleteSubject,
} = require("../controllers/subjectController");
const {
  requireDatabase,
  protect,
  authorize,
} = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", requireDatabase, protect, authorize("admin"), createSubject);
router.patch("/:id", requireDatabase, protect, authorize("admin"), updateSubject);
router.delete("/:id", requireDatabase, protect, authorize("admin"), deleteSubject);

module.exports = router;
