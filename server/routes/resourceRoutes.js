const express = require("express");
const {
  listBranches,
  listCategories,
  listV2Subjects,
  listAllV2Subjects,
  listResources,
  createResource,
  updateResource,
  deleteResource,
} = require("../controllers/resourceController");
const {
  requireDatabase,
  protect,
  authorize,
} = require("../middleware/authMiddleware");
const { uploadPdf } = require("../middleware/upload");

const router = express.Router();

router.get("/branches", listBranches);
router.get("/categories", listCategories);
router.get("/v2/subjects/all", listAllV2Subjects);
router.get("/v2/subjects", listV2Subjects);
router.get("/resources", listResources);

router.post(
  "/resources",
  requireDatabase,
  protect,
  authorize("admin"),
  uploadPdf.single("file"),
  createResource
);
router.patch(
  "/resources/:id",
  requireDatabase,
  protect,
  authorize("admin"),
  uploadPdf.single("file"),
  updateResource
);
router.delete(
  "/resources/:id",
  requireDatabase,
  protect,
  authorize("admin"),
  deleteResource
);

module.exports = router;
