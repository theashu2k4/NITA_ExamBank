const mongoose = require("mongoose");
const { ALLOWED_SUBJECT_BRANCHES } = require("./Subject");

const RESOURCE_CATEGORIES = [
  "PYQ",
  "Notes",
  "Assignment",
  "Class Test",
  "Lab Manual",
];

const EXAM_TYPES = ["Mid Term", "End Term", "N/A"];
const STORAGE_TYPES = ["drive", "upload"];

const resourceSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: [true, "Subject reference is required."],
    },
    branch: {
      type: String,
      required: [true, "Branch is required."],
      trim: true,
      enum: {
        values: ALLOWED_SUBJECT_BRANCHES,
        message: "Invalid branch '{VALUE}'.",
      },
    },
    semester: {
      type: Number,
      required: [true, "Semester is required."],
      min: [1, "Semester must be at least 1."],
      max: [8, "Semester cannot exceed 8."],
      validate: {
        validator: Number.isInteger,
        message: "Semester must be a whole number.",
      },
    },
    subject: {
      type: String,
      required: [true, "Subject name is required."],
      trim: true,
    },
    category: {
      type: String,
      required: [true, "Resource category is required."],
      enum: {
        values: RESOURCE_CATEGORIES,
        message: "Invalid category '{VALUE}'.",
      },
    },
    title: {
      type: String,
      required: [true, "Resource title is required."],
      trim: true,
    },
    examType: {
      type: String,
      enum: {
        values: EXAM_TYPES,
        message: "Invalid exam type '{VALUE}'.",
      },
      default: "N/A",
    },
    year: {
      type: Number,
      min: [2000, "Year must be 2000 or later."],
      max: [2100, "Year must be 2100 or earlier."],
      validate: {
        validator: (value) => value === undefined || value === null || Number.isInteger(value),
        message: "Year must be a whole number.",
      },
    },
    storageType: {
      type: String,
      required: [true, "Storage type is required."],
      enum: {
        values: STORAGE_TYPES,
        message: "Invalid storage type '{VALUE}'.",
      },
    },
    url: {
      type: String,
      required: [true, "Resource URL or file path is required."],
      trim: true,
    },
    fileName: {
      type: String,
      default: "",
      trim: true,
    },
    mimeType: {
      type: String,
      default: "",
      trim: true,
    },
    fileSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Primary index for Branch -> Semester -> Subject -> Category -> Year navigation.
resourceSchema.index({ branch: 1, semester: 1, subject: 1, category: 1, year: -1 });
resourceSchema.index({ subjectId: 1, category: 1 });

// Idempotent uniqueness for PYQ exam slots so re-seeding never creates duplicates.
resourceSchema.index(
  { branch: 1, semester: 1, subject: 1, category: 1, year: 1, examType: 1 },
  {
    unique: true,
    partialFilterExpression: { category: "PYQ", year: { $type: "number" } },
  }
);

// Text index for keyword search across titles and subject names.
resourceSchema.index({ title: "text", subject: "text" });

module.exports = mongoose.model("Resource", resourceSchema);
module.exports.RESOURCE_CATEGORIES = RESOURCE_CATEGORIES;
module.exports.EXAM_TYPES = EXAM_TYPES;
module.exports.STORAGE_TYPES = STORAGE_TYPES;
