import { setServers } from "node:dns/promises";
import { MongoClient } from "mongodb";

const globalForDb = globalThis as typeof globalThis & {
  founderCrmMongoClient?: MongoClient;
};

export function getDb() {
  const uri = process.env.MONGODB_URI?.trim();
  const databaseName = process.env.MONGODB_DB?.trim();
  if (!uri || !databaseName) {
    throw new Error("Set MONGODB_URI and MONGODB_DB");
  }

  if (!globalForDb.founderCrmMongoClient) {
    const dnsServers = process.env.MONGODB_DNS_SERVERS?.trim();
    if (dnsServers && uri.startsWith("mongodb+srv://")) {
      setServers(dnsServers.split(",").map((address) => address.trim()));
    }

    globalForDb.founderCrmMongoClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5_000,
    });
  }

  return globalForDb.founderCrmMongoClient.db(databaseName);
}
