const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { ApiError } = require("./errorHandler");

const UPLOADS_DIR = path.resolve(__dirname, "..", "uploads");
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".pdf";
    const baseName = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "resource";
    cb(null, `${Date.now()}-${baseName}${ext}`);
  },
});

function pdfFileFilter(_req, file, cb) {
  const isPdfMime = file.mimetype === "application/pdf";
  const isPdfExt = path.extname(file.originalname).toLowerCase() === ".pdf";

  if (!isPdfMime || !isPdfExt) {
    return cb(new ApiError(400, "Only PDF files (.pdf) are allowed."));
  }
  return cb(null, true);
}

const uploadPdf = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
  },
});

module.exports = {
  UPLOADS_DIR,
  MAX_PDF_SIZE_BYTES,
  uploadPdf,
};
