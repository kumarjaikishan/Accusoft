const mongoose = require('mongoose');

mongoose.set('strictQuery', false);

const connectDB = async () => {
    const uri = process.env.db || process.env.MONGO_URI;
    if (!uri) {
        console.error('MongoDB connection failed: Missing db / MONGO_URI environment variable');
        process.exit(1);
    }

    try {
        await mongoose.connect(uri, {
            maxPoolSize: 10,              // Max concurrent connections per Node process
            minPoolSize: 2,               // Keep 2 warm connections ready
            maxIdleTimeMS: 60000,         // Recycle idle connections beyond minPoolSize after 60s
            serverSelectionTimeoutMS: 10000, // Fail fast if MongoDB server is unreachable
            connectTimeoutMS: 10000,      // Initial TCP/TLS connection timeout
            socketTimeoutMS: 45000,       // Abort stalled socket operations after 45s
        });

        console.log('connection to Mongodb successful');
    } catch (error) {
        console.error('MongoDB connection failed:', error.message);
        process.exit(1);
    }
};

module.exports = connectDB;
