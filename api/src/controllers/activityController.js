// Activity Controller for handling POST /api/v1/activities

const { v4: uuidv4 } = require('uuid');
const { validateActivity } = require('../validators/activityValidator');
const { publishActivity } = require('../services/rabbitmqService');

const createActivity = async(req, res) => {
    try {
        const activityData = req.body;

        // Validate input
        const validation = validateActivity(activityData);
        if (!validation.isValid) {
            return res.status(400).json({
                error: 'Invalid Input',
                messages: validation.errors
            });
        }

        // Generate unique ID for the activity
        const activity = {
            id: uuidv4(),
            userId: activityData.userId.trim(),
            eventType: activityData.eventType.trim(),
            timestamp: activityData.timestamp,
            payload: activityData.payload
        };

        // Publish to RabbitMQ
        try {
            await publishActivity(activity);
        } catch (error) {
            console.error('Failed to publish activity:', error);
            return res.status(503).json({
                error: 'Service Unavailable',
                message: 'Failed to queue activity. Please try again later.'
            });
        }

        // Return 202 Accepted
        return res.status(202).json({
            message: 'Activity accepted for processing',
            id: activity.id
        });
    } catch (error) {
        console.error('Error in createActivity:', error);
        return res.status(500).json({
            error: 'Internal Server Error',
            message: 'An unexpected error occurred'
        });
    }
};

module.exports = {
    createActivity
};