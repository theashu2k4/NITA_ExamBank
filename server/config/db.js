const dns = require("dns");
const mongoose = require("mongoose");

/**
 * Configures public DNS fallback for mongodb+srv:// URIs on Windows networks
 * whose local router DNS refuses SRV record lookups (querySrv ECONNREFUSED).
 */
function configureSrvDns(mongoUri) {
  if (!mongoUri || !mongoUri.startsWith("mongodb+srv://")) return;

  const servers = process.env.MONGO_DNS_SERVERS
    ? process.env.MONGO_DNS_SERVERS.split(",").map((s) => s.trim()).filter(Boolean)
    : ["8.8.8.8", "1.1.1.1"];

  if (servers.length > 0) {
    dns.setServers(servers);
  }
}

async function connectMongo(mongoUri, options = {}) {
  configureSrvDns(mongoUri);
  return mongoose.connect(mongoUri, options);
}

module.exports = {
  configureSrvDns,
  connectMongo,
};
