const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    });
    console.log('✅ MongoDB Atlas Connected:', conn.connection.host);
  } catch (error) {
    console.error('❌ MongoDB Atlas Connection Failed:', error.message);
    console.log('⚠️ Falling back to local MongoDB...');
    try {
      await mongoose.connect('mongodb://127.0.0.1:27017/dds_database', {
        serverSelectionTimeoutMS: 3000
      });
      console.log('✅ Local MongoDB Connected');
    } catch (localErr) {
      console.log('⚠️ Local MongoDB not found, using Memory Server...');
      try {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        const mongod = await MongoMemoryServer.create();
        const uri = mongod.getUri();
        await mongoose.connect(uri);
        // Keep reference so it doesn't get GC'd
        global._mongod = mongod;
        console.log('✅ MongoDB Memory Server Connected');
        console.log('⚠️  WARNING: Data will reset on server restart!');
        console.log('   Fix: Resume your Atlas cluster at https://cloud.mongodb.com');
      } catch (err) {
        console.error('❌ All MongoDB connections failed:', err.message);
        process.exit(1);
      }
    }
  }
};

module.exports = connectDB;
