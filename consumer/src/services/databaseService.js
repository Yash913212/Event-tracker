// Activity Processor - Handles message parsing and database storage

const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');

// Activity schema for MongoDB
const activitySchema = new mongoose.Schema({
    id: { type: String, unique: true, required: true },
    userId: { type: String, required: true, index: true },
    eventType: { type: String, required: true },
    timestamp: { type: Date, required: true },
    processedAt: { type: Date, default: Date.now },
    payload: { type: mongoose.Schema.Types.Mixed, required: true }
}, { timestamps: true });

const Activity = mongoose.model('Activity', activitySchema);

const parseActivityMessage = (messageContent) => {
    try {
        const activity = JSON.parse(messageContent.toString());
        return { success: true, data: activity };
    } catch (error) {
        return { success: false, error: `Failed to parse message: ${error.message}` };
    }
};

const validateParsedActivity = (activity) => {
    const errors = [];

    if (!activity.id) errors.push('Missing id field');
    if (!activity.userId) errors.push('Missing userId field');
    if (!activity.eventType) errors.push('Missing eventType field');
    if (!activity.timestamp) errors.push('Missing timestamp field');
    if (activity.payload === undefined) errors.push('Missing payload field');

    return { isValid: errors.length === 0, errors };
};

const storeActivity = async(activity) => {
    try {
        const newActivity = new Activity({
            id: activity.id,
            userId: activity.userId,
            eventType: activity.eventType,
            timestamp: new Date(activity.timestamp),
            payload: activity.payload,
            processedAt: new Date()
        });

        await newActivity.save();
        console.log(`Activity stored successfully: ${activity.id}`);
        return { success: true, id: activity.id };
    } catch (error) {
        console.error(`Failed to store activity: ${error.message}`);
        return { success: false, error: error.message };
    }
};

const processActivity = async(messageContent) => {
    try {
        // Parse message
        const parseResult = parseActivityMessage(messageContent);
        if (!parseResult.success) {
            throw new Error(parseResult.error);
        }

        const activity = parseResult.data;

        // Validate parsed data
        const validation = validateParsedActivity(activity);
        if (!validation.isValid) {
            throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
        }

        // Store in database
        const storeResult = await storeActivity(activity);
        if (!storeResult.success) {
            throw new Error(`Storage failed: ${storeResult.error}`);
        }

        return { success: true };
    } catch (error) {
        console.error(`Error processing activity: ${error.message}`);
        return { success: false, error: error.message };
    }
};

module.exports = {
    Activity,
    parseActivityMessage,
    validateParsedActivity,
    storeActivity,
    processActivity
};