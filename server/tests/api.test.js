process.env.NODE_ENV = "test";

const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const request = require("supertest");

const { app } = require("../index");
const User = require("../models/User");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const { UPLOADS_DIR } = require("../middleware/upload");
const { loadLegacyNotesData, buildV2SeedPayloads } = require("../utils/legacyNotes");
const { installInMemoryMongoose } = require("./inMemoryStore");

let teardownDb;
let adminToken;
let studentToken;
let seededSubject;

async function clearDatabase() {
  await Promise.all([
    User.deleteMany({}),
    Subject.deleteMany({}),
    Resource.deleteMany({}),
  ]);
}

async function seedTestFixtures() {
  const passwordHash = await bcrypt.hash("password123", 10);

  await User.create({
    name: "Test Admin",
    email: "admin@nita.ac.in",
    passwordHash,
    role: "admin",
  });

  await User.create({
    name: "Test Student",
    email: "student@nita.ac.in",
    passwordHash,
    role: "student",
    branch: "CSE",
    semester: 3,
  });

  const adminLogin = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@nita.ac.in", password: "password123" });
  adminToken = adminLogin.body.token;

  const studentLogin = await request(app)
    .post("/api/auth/login")
    .send({ email: "student@nita.ac.in", password: "password123" });
  studentToken = studentLogin.body.token;

  const commonChem = await Subject.create({
    branch: "Common",
    semester: 1,
    name: "Engineering Chemistry",
    code: "CY101",
  });
  seededSubject = await Subject.create({
    branch: "CSE",
    semester: 3,
    name: "Data Structures",
    code: "CS301",
  });

  await Resource.create([
    {
      subjectId: commonChem._id,
      branch: "Common",
      semester: 1,
      subject: "Engineering Chemistry",
      category: "PYQ",
      title: "Engineering Chemistry - Mid Term 2024",
      examType: "Mid Term",
      year: 2024,
      storageType: "drive",
      url: "https://drive.google.com/open?id=chem-mid-2024",
    },
    {
      subjectId: commonChem._id,
      branch: "Common",
      semester: 1,
      subject: "Engineering Chemistry",
      category: "PYQ",
      title: "Engineering Chemistry - End Term 2024",
      examType: "End Term",
      year: 2024,
      storageType: "drive",
      url: "https://drive.google.com/open?id=chem-end-2024",
    },
    {
      subjectId: seededSubject._id,
      branch: "CSE",
      semester: 3,
      subject: "Data Structures",
      category: "PYQ",
      title: "Data Structures - End Term 2024",
      examType: "End Term",
      year: 2024,
      storageType: "drive",
      url: "https://drive.google.com/open?id=ds-end-2024",
    },
  ]);
}

describe("NITA ExamBank V2 API", () => {
  before(async () => {
    if (process.env.TEST_MONGO_URI) {
      await mongoose.connect(process.env.TEST_MONGO_URI);
      teardownDb = () => mongoose.disconnect();
    } else {
      teardownDb = installInMemoryMongoose();
    }
  });

  after(async () => {
    if (teardownDb) {
      await teardownDb();
    }
  });

  beforeEach(async () => {
    await clearDatabase();
    await seedTestFixtures();
  });

  describe("Health, Navigation & Legacy Preservation", () => {
    it("reports connected database counts on GET /api/health", async () => {
      const res = await request(app).get("/api/health");
      assert.equal(res.status, 200);
      assert.equal(res.body.database, "connected");
      assert.equal(res.body.dataSource, "mongodb");
      assert.equal(res.body.subjectCount, 2);
      assert.equal(res.body.resourceCount, 3);
    });

    it("returns all 9 NIT Agartala branches on GET /api/branches", async () => {
      const res = await request(app).get("/api/branches");
      assert.equal(res.status, 200);
      assert.equal(res.body.count, 9);
    });

    it("applies Semester 1-2 Common rule on /api/v2/subjects and /api/resources", async () => {
      const subRes = await request(app).get("/api/v2/subjects?branch=CSE&semester=1");
      assert.equal(subRes.status, 200);
      assert.equal(subRes.body.lookupBranch, "Common");
      assert.deepEqual(subRes.body.subjects, ["Engineering Chemistry"]);

      const resQuery = await request(app).get(
        "/api/resources?branch=ECE&semester=1&category=PYQ"
      );
      assert.equal(resQuery.status, 200);
      assert.equal(resQuery.body.filters.lookupBranch, "Common");
      assert.equal(resQuery.body.count, 2);
    });

    it("paginates and filters resources cleanly", async () => {
      const page1 = await request(app).get("/api/resources?page=1&limit=2");
      assert.equal(page1.status, 200);
      assert.equal(page1.body.count, 2);
      assert.equal(page1.body.pagination.total, 3);
      assert.equal(page1.body.pagination.totalPages, 2);
      assert.equal(page1.body.pagination.hasNextPage, true);

      const page2 = await request(app).get("/api/resources?page=2&limit=2");
      assert.equal(page2.status, 200);
      assert.equal(page2.body.count, 1);
      assert.equal(page2.body.pagination.hasNextPage, false);
      assert.equal(page2.body.pagination.hasPrevPage, true);
    });

    it("preserves all 204 legacy subjects and 153 Drive links in seed payload builder", () => {
      const { stats } = buildV2SeedPayloads(loadLegacyNotesData());
      assert.equal(stats.subjectCount, 204);
      assert.equal(stats.resourceCount, 153);
    });
  });

  describe("Authentication & JWT", () => {
    it("registers a student and prevents role escalation", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "New Student",
        email: "newstudent@nita.ac.in",
        password: "secret123",
        role: "admin",
        branch: "ECE",
        semester: 4,
      });

      assert.equal(res.status, 201);
      assert.ok(res.body.token);
      assert.equal(res.body.user.role, "student");
      assert.equal(res.body.user.passwordHash, undefined);

      const dup = await request(app).post("/api/auth/register").send({
        name: "Duplicate",
        email: "newstudent@nita.ac.in",
        password: "secret123",
      });
      assert.equal(dup.status, 409);
    });

    it("rejects wrong password and returns profile for valid JWT", async () => {
      const badLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "student@nita.ac.in", password: "wrongpassword" });
      assert.equal(badLogin.status, 401);

      const unauthMe = await request(app).get("/api/auth/me");
      assert.equal(unauthMe.status, 401);

      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${studentToken}`);
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.user.email, "student@nita.ac.in");
      assert.equal(meRes.body.user.role, "student");
    });
  });

  describe("RBAC & Admin CRUD for Subjects and Resources", () => {
    it("blocks unauthenticated and student write requests with 401 and 403", async () => {
      const unauth = await request(app).post("/api/subjects").send({
        branch: "CSE",
        semester: 4,
        name: "Operating Systems",
      });
      assert.equal(unauth.status, 401);

      const studentAttempt = await request(app)
        .post("/api/resources")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          branch: "CSE",
          semester: 3,
          subject: "Data Structures",
          category: "Notes",
          title: "Trees Notes",
          url: "https://drive.google.com/open?id=trees",
        });
      assert.equal(studentAttempt.status, 403);
    });

    it("allows admin to create, update, and force-delete a subject while syncing resources", async () => {
      const createRes = await request(app)
        .post("/api/subjects")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          branch: "CSE",
          semester: 4,
          name: "Operating Systems",
          code: "CS401",
        });
      assert.equal(createRes.status, 201);

      const updateRes = await request(app)
        .patch(`/api/subjects/${seededSubject._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Data Structures & Algorithms" });
      assert.equal(updateRes.status, 200);

      const syncedResource = await Resource.findOne({ subjectId: seededSubject._id });
      assert.equal(syncedResource.subject, "Data Structures & Algorithms");

      const blockedDelete = await request(app)
        .delete(`/api/subjects/${seededSubject._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      assert.equal(blockedDelete.status, 400);

      const forceDelete = await request(app)
        .delete(`/api/subjects/${seededSubject._id}?force=true`)
        .set("Authorization", `Bearer ${adminToken}`);
      assert.equal(forceDelete.status, 200);
      assert.equal(forceDelete.body.deletedResourcesCount, 1);
    });

    it("allows admin to upload a PDF, reject non-PDFs, serve uploaded PDF, update, and delete", async () => {
      const fakePdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

      const badUpload = await request(app)
        .post("/api/resources")
        .set("Authorization", `Bearer ${adminToken}`)
        .field("branch", "CSE")
        .field("semester", "3")
        .field("subject", "Data Structures")
        .field("category", "Lab Manual")
        .field("title", "Bad File")
        .attach("file", Buffer.from("not a pdf"), {
          filename: "malware.txt",
          contentType: "text/plain",
        });
      assert.equal(badUpload.status, 400);

      const uploadRes = await request(app)
        .post("/api/resources")
        .set("Authorization", `Bearer ${adminToken}`)
        .field("branch", "CSE")
        .field("semester", "3")
        .field("subject", "Data Structures")
        .field("category", "Lab Manual")
        .field("title", "DS Lab Manual")
        .attach("file", fakePdfBuffer, {
          filename: "ds-lab-manual.pdf",
          contentType: "application/pdf",
        });

      assert.equal(uploadRes.status, 201);
      assert.equal(uploadRes.body.resource.storageType, "upload");
      assert.match(uploadRes.body.resource.url, /^\/uploads\/.*ds-lab-manual\.pdf$/);

      const uploadedFileName = uploadRes.body.resource.fileName;
      const diskPath = path.join(UPLOADS_DIR, uploadedFileName);
      assert.equal(fs.existsSync(diskPath), true);

      const staticRes = await request(app).get(uploadRes.body.resource.url);
      assert.equal(staticRes.status, 200);

      const patchRes = await request(app)
        .patch(`/api/resources/${uploadRes.body.resource._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "DS Lab Manual Updated",
          url: "https://drive.google.com/open?id=ds-lab-drive",
        });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.body.resource.storageType, "drive");
      assert.equal(fs.existsSync(diskPath), false);

      const delRes = await request(app)
        .delete(`/api/resources/${uploadRes.body.resource._id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      assert.equal(delRes.status, 200);
    });
  });
});
