const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { VALID_BRANCH_CODES } = require("../utils/legacyNotes");

const USER_ROLES = ["student", "admin"];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required."],
      trim: true,
      minlength: [2, "Name must be at least 2 characters."],
      maxlength: [80, "Name cannot exceed 80 characters."],
    },
    email: {
      type: String,
      required: [true, "Email is required."],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address."],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: "Role must be either 'student' or 'admin'.",
      },
      default: "student",
    },
    branch: {
      type: String,
      default: "",
      trim: true,
      enum: {
        values: ["", ...VALID_BRANCH_CODES],
        message: "Invalid branch '{VALUE}'.",
      },
    },
    semester: {
      type: Number,
      default: null,
      validate: {
        validator: (value) =>
          value === null || (Number.isInteger(value) && value >= 1 && value <= 8),
        message: "Semester must be between 1 and 8.",
      },
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    branch: this.branch,
    semester: this.semester,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("User", userSchema);
module.exports.USER_ROLES = USER_ROLES;
