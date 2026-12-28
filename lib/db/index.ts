import mongoose from 'mongoose'

import { assertMongoDatabaseName } from '@/lib/mongo-uri'

const globalForMongoose = global as unknown as {
  mongoose?: { conn: unknown; promise: Promise<unknown> | null }
}
const cached =
  globalForMongoose.mongoose || { conn: null, promise: null }
if (!globalForMongoose.mongoose) globalForMongoose.mongoose = cached

export const connectToDatabase = async (
  MONGODB_URI = process.env.MONGODB_URI
) => {
  if (cached.conn) return cached.conn

  if (!MONGODB_URI) throw new Error('MONGODB_URI is missing')
  assertMongoDatabaseName(MONGODB_URI)

  cached.promise ??= mongoose.connect(MONGODB_URI).catch((error) => {
    cached.promise = null
    throw error
  })
  cached.conn = await cached.promise

  return cached.conn
}
