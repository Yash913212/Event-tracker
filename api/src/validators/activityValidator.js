// Input validation for activity events

const { v4: uuidv4 } = require('uuid');

const validateActivity = (data) => {
    const errors = [];

    // Validate userId
    if (!data.userId) {
        errors.push('userId is required');
    } else if (typeof data.userId !== 'string' || data.userId.trim() === '') {
        errors.push('userId must be a non-empty string');
    }

    // Validate eventType
    if (!data.eventType) {
        errors.push('eventType is required');
    } else if (typeof data.eventType !== 'string' || data.eventType.trim() === '') {
        errors.push('eventType must be a non-empty string');
    }

    // Validate timestamp
    if (!data.timestamp) {
        errors.push('timestamp is required');
    } else {
        const date = new Date(data.timestamp);
        if (isNaN(date.getTime())) {
            errors.push('timestamp must be a valid ISO-8601 string');
        }
    }

    // Validate payload
    if (data.payload === undefined) {
        errors.push('payload is required');
    } else if (typeof data.payload !== 'object' || data.payload === null || Array.isArray(data.payload)) {
        errors.push('payload must be a JSON object');
    }

    return {
        isValid: errors.length === 0,
        errors
    };
};

module.exports = {
    validateActivity
};