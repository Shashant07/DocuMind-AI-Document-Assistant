
import mongoose from "mongoose";

const connectDB = async () => {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
        throw new Error("MONGODB_URI is missing in environment variables");
    }

    try {
        await mongoose.connect(mongoURI, {
            dbName: process.env.MONGODB_DB_NAME || "documind",
            serverSelectionTimeoutMS: 10000,
            maxPoolSize: 10,
            autoIndex: process.env.NODE_ENV !== "production",
        });

        console.log("MongoDB connected successfully");
        console.log(`Database: ${mongoose.connection.name}`);
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
};

mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
});

mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error.message);
});

export default connectDB;
