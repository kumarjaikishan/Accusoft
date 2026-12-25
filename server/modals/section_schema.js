const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },
        category: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Category",
            required: true
        },
        name: {
            type: String,
            required: true
        },
        type: {
            type: String,
            required: true,
            enum: ["dsa", "theory"]
        },
    },
    {
        timestamps: true
    }
);

sectionSchema.index({ category: 1, createdAt: 1 });

module.exports = mongoose.model("Section", sectionSchema);