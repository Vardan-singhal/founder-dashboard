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

  const client = globalForDb.founderCrmMongoClient ??= new MongoClient(uri, {
    serverSelectionTimeoutMS: 5_000,
  });
  return client.db(databaseName);
}
