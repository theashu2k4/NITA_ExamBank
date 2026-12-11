const mongoose = require("mongoose");
const User = require("../models/User");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const Paper = require("../models/Paper");

function matchesFilter(doc, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true;

  if (Array.isArray(filter.$and)) {
    return filter.$and.every((sub) => matchesFilter(doc, sub));
  }
  if (Array.isArray(filter.$or)) {
    return filter.$or.some((sub) => matchesFilter(doc, sub));
  }

  for (const [key, expected] of Object.entries(filter)) {
    const actual = doc[key];
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId)) {
      if (expected.$regex !== undefined) {
        const flags = expected.$options || "";
        const rx = new RegExp(expected.$regex, flags);
        if (!rx.test(String(actual ?? ""))) return false;
        continue;
      }
      if (expected.$ne !== undefined) {
        if (actual === expected.$ne) return false;
        continue;
      }
    }
    if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

function makeQuery(rowsPromise) {
  let sortSpec = null;
  let skipCount = 0;
  let limitCount = null;
  let selectStr = null;

  const query = {
    sort(spec) {
      sortSpec = spec;
      return query;
    },
    skip(n) {
      skipCount = n;
      return query;
    },
    limit(n) {
      limitCount = n;
      return query;
    },
    select(spec) {
      selectStr = spec;
      return query;
    },
    lean() {
      return query;
    },
    then(resolve, reject) {
      return rowsPromise
        .then((rows) => {
          let result = [...rows];
          if (sortSpec) {
            const entries = Object.entries(sortSpec);
            result.sort((a, b) => {
              for (const [field, dir] of entries) {
                const av = a[field] ?? "";
                const bv = b[field] ?? "";
                if (av < bv) return dir < 0 ? 1 : -1;
                if (av > bv) return dir < 0 ? -1 : 1;
              }
              return 0;
            });
          }
          if (skipCount) result = result.slice(skipCount);
          if (limitCount !== null) result = result.slice(0, limitCount);
          if (selectStr === "+passwordHash") {
            return result;
          }
          return result;
        })
        .then(resolve, reject);
    },
  };

  return query;
}

function attachModelMock(Model, store, uniqueChecker) {
  const originals = {
    find: Model.find,
    findOne: Model.findOne,
    findById: Model.findById,
    create: Model.create,
    countDocuments: Model.countDocuments,
    updateMany: Model.updateMany,
    deleteMany: Model.deleteMany,
    distinct: Model.distinct,
  };

  function wrapDoc(doc) {
    doc.save = async () => {
      await doc.validate();
      const idx = store.findIndex((d) => d._id.toString() === doc._id.toString());
      if (uniqueChecker) uniqueChecker(doc, idx);
      if (idx === -1) store.push(doc);
      else store[idx] = doc;
      return doc;
    };
    doc.deleteOne = async () => {
      const idx = store.findIndex((d) => d._id.toString() === doc._id.toString());
      if (idx !== -1) store.splice(idx, 1);
      return { deletedCount: idx === -1 ? 0 : 1 };
    };
    return doc;
  }

  Model.find = (filter = {}) => makeQuery(Promise.resolve(store.filter((d) => matchesFilter(d, filter))));

  Model.findOne = (filter = {}) => {
    const found = store.find((d) => matchesFilter(d, filter)) || null;
    const q = {
      select() {
        return q;
      },
      lean() {
        return q;
      },
      then(resolve, reject) {
        return Promise.resolve(found ? wrapDoc(found) : null).then(resolve, reject);
      },
    };
    return q;
  };

  Model.findById = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const err = new Error(`Cast to ObjectId failed for value "${id}"`);
      err.name = "CastError";
      err.path = "_id";
      return Promise.reject(err);
    }
    const found = store.find((d) => d._id.toString() === String(id)) || null;
    return Promise.resolve(found ? wrapDoc(found) : null);
  };

  Model.create = async (input) => {
    if (Array.isArray(input)) {
      const created = [];
      for (const item of input) {
        created.push(await Model.create(item));
      }
      return created;
    }
    const doc = wrapDoc(new Model(input));
    await doc.validate();
    if (uniqueChecker) uniqueChecker(doc, -1);
    store.push(doc);
    return doc;
  };

  Model.countDocuments = async (filter = {}) =>
    store.filter((d) => matchesFilter(d, filter)).length;

  Model.updateMany = async (filter = {}, update = {}) => {
    let modifiedCount = 0;
    const setFields = update.$set || {};
    for (const doc of store) {
      if (matchesFilter(doc, filter)) {
        Object.assign(doc, setFields);
        modifiedCount++;
      }
    }
    return { modifiedCount };
  };

  Model.deleteMany = async (filter = {}) => {
    const before = store.length;
    for (let i = store.length - 1; i >= 0; i--) {
      if (matchesFilter(store[i], filter)) {
        store.splice(i, 1);
      }
    }
    return { deletedCount: before - store.length };
  };

  Model.distinct = async (field, filter = {}) => {
    const set = new Set();
    for (const doc of store) {
      if (matchesFilter(doc, filter)) set.add(doc[field]);
    }
    return Array.from(set);
  };

  return () => {
    Object.assign(Model, originals);
  };
}

function installInMemoryMongoose() {
  const stores = {
    users: [],
    subjects: [],
    resources: [],
    papers: [],
  };

  const originalReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1,
  });

  const duplicateErr = () => {
    const err = new Error("Duplicate key");
    err.code = 11000;
    return err;
  };

  const restores = [
    attachModelMock(User, stores.users, (doc, idx) => {
      if (stores.users.some((u, i) => i !== idx && u.email === doc.email)) {
        throw duplicateErr();
      }
    }),
    attachModelMock(Subject, stores.subjects, (doc, idx) => {
      if (
        stores.subjects.some(
          (s, i) =>
            i !== idx &&
            s.branch === doc.branch &&
            s.semester === doc.semester &&
            s.name === doc.name
        )
      ) {
        throw duplicateErr();
      }
    }),
    attachModelMock(Resource, stores.resources, (doc, idx) => {
      if (
        doc.category === "PYQ" &&
        typeof doc.year === "number" &&
        stores.resources.some(
          (r, i) =>
            i !== idx &&
            r.branch === doc.branch &&
            r.semester === doc.semester &&
            r.subject === doc.subject &&
            r.category === doc.category &&
            r.year === doc.year &&
            r.examType === doc.examType
        )
      ) {
        throw duplicateErr();
      }
    }),
    attachModelMock(Paper, stores.papers),
  ];

  return () => {
    restores.forEach((fn) => fn());
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  };
}

module.exports = { installInMemoryMongoose };
