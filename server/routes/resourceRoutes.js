const express = require("express");
const {
  listCategories,
  listV2Subjects,
  listResources,
} = require("../controllers/resourceController");

const router = express.Router();

router.get("/categories", listCategories);
router.get("/v2/subjects", listV2Subjects);
router.get("/resources", listResources);

module.exports = router;
