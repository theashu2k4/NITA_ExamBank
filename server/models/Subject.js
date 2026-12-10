const mongoose = require("mongoose");
const { VALID_BRANCH_CODES } = require("../utils/legacyNotes");

const ALLOWED_SUBJECT_BRANCHES = ["Common", ...VALID_BRANCH_CODES];

const subjectSchema = new mongoose.Schema(
  {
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
    name: {
      type: String,
      required: [true, "Subject name is required."],
      trim: true,
    },
    code: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Guarantees each (branch, semester, subject name) appears once.
subjectSchema.index({ branch: 1, semester: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("Subject", subjectSchema);
module.exports.ALLOWED_SUBJECT_BRANCHES = ALLOWED_SUBJECT_BRANCHES;
