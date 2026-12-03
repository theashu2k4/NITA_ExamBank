const express = require("express");
const {
  listBranches,
  listSubjects,
  listPapers,
} = require("../controllers/paperController");

const router = express.Router();

router.get("/branches", listBranches);
router.get("/subjects", listSubjects);
router.get("/papers", listPapers);

module.exports = router;
