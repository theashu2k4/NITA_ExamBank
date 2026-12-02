const mongoose = require("mongoose");

/**
 * Schema for one subject's question papers in a specific year.
 * Replaces the nested notesData[branch][semester][subject][year] structure.
 */
const paperSchema = new mongoose.Schema(
  {
    branch: {
      type: String,
      required: true,
      trim: true,
    },
    semester: {
      type: Number,
      required: true,
      min: 1,
      max: 8,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    year: {
      type: Number,
      required: true,
    },
    midTermUrl: {
      type: String,
      default: "",
      trim: true,
    },
    endTermUrl: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate documents for the same branch, semester, subject, and year.
paperSchema.index({ branch: 1, semester: 1, subject: 1, year: 1 }, { unique: true });

module.exports = mongoose.model("Paper", paperSchema);
