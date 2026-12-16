/* MongoDB connection helper */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

async function connectDB() {
  const isProd = process.env.NODE_ENV === 'production';
  const mongoUri = process.env.MONGO_URI || (isProd ? '' : 'mongodb://127.0.0.1:27017/zepcart');

  if (!mongoUri) {
    console.error('MONGO_URI environment variable is required in production.');
    process.exit(1);
  }

  const isLocalDefault = mongoUri.includes('127.0.0.1') || mongoUri.includes('localhost');

  if (isProd && isLocalDefault) {
    console.error('MONGO_URI cannot point to localhost in production. Set your MongoDB Atlas URI.');
    process.exit(1);
  }

  try {
    // Try connecting to configured MongoDB (Atlas or already-running local mongod)
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: isLocalDefault ? 2000 : 10000,
    });
    console.log('Connected to MongoDB database:', mongoose.connection.name);
  } catch (err) {
    if (!isLocalDefault || isProd) {
      console.error('MongoDB connection failed:', err.message);
      process.exit(1);
    }

    // If no external local MongoDB is running, start a persistent local MongoDB instance
    console.log('No external MongoDB found on port 27017. Starting local MongoDB...');
    const { MongoMemoryServer } = require('mongodb-memory-server');

    const dbFolder = path.join(__dirname, '..', 'mongodb-data');
    fs.mkdirSync(dbFolder, { recursive: true });

    const mongod = await MongoMemoryServer.create({
      instance: {
        port: 27017,
        dbName: 'zepcart',
        dbPath: dbFolder,
        storageEngine: 'wiredTiger',
      },
    });

    const localUri = mongod.getUri('zepcart');
    await mongoose.connect(localUri);
    console.log('Local MongoDB started and connected:', localUri);
  }
}

module.exports = connectDB;
