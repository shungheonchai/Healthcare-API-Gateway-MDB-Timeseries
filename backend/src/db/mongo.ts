import { MongoClient, Db } from 'mongodb';

// MongoDB connection URI
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/hpns';

// Database name
const DB_NAME = process.env.MONGO_DB_NAME || 'hpns';

// MongoDB client instance
let client: MongoClient | null = null;
let database: Db | null = null;

// Log environment variables for debugging (remove in production)
console.log('MongoDB Environment Variables:', {
  MONGODB_URI: process.env.MONGODB_URI ? '[SET]' : '[NOT SET]',
  MONGO_DB_NAME: process.env.MONGO_DB_NAME ? '[SET]' : '[NOT SET]'
});

/**
 * Establishes a connection to the MongoDB database
 * @returns Promise<MongoClient> - MongoDB client instance
 */
export const connectToDatabase = async (): Promise<MongoClient> => {
  if (client) {
    return client;
  }

  try {
    // Log the connection string (with sensitive parts masked)
    console.log(`Connecting to MongoDB with URI: ${MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')}`);
    
    client = new MongoClient(MONGODB_URI);
    await client.connect();
    database = client.db(DB_NAME);
    
    console.log(`Connected to MongoDB database: ${DB_NAME}`);
    return client;
  } catch (error) {
    console.error('Failed to connect to MongoDB', error);
    throw error;
  }
};

/**
 * Returns the MongoDB database instance
 * @returns Db - MongoDB database instance
 */
export const getDatabase = (): Db => {
  if (!database) {
    throw new Error('Database not connected. Call connectToDatabase() first.');
  }
  return database;
};

/**
 * Closes the MongoDB connection
 */
export const closeConnection = async (): Promise<void> => {
  if (client) {
    await client.close();
    client = null;
    database = null;
    console.log('MongoDB connection closed');
  }
};
