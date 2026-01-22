// RabbitMQ service for publishing activity events

const amqp = require('amqplib');

let connection = null;
let channel = null;

const QUEUE_NAME = 'user_activities';

const connectRabbitMQ = async() => {
    try {
        if (connection) {
            return channel;
        }

        const rabbitMQURL = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
        connection = await amqp.connect(rabbitMQURL);
        channel = await connection.createChannel();

        // Assert the queue with durability
        await channel.assertQueue(QUEUE_NAME, { durable: true });

        // Handle connection errors
        connection.on('error', (err) => {
            console.error('RabbitMQ Connection Error:', err);
            connection = null;
            channel = null;
        });

        console.log('Connected to RabbitMQ');
        return channel;
    } catch (error) {
        console.error('Failed to connect to RabbitMQ:', error);
        throw error;
    }
};

const publishActivity = async(activityData) => {
    try {
        const ch = await connectRabbitMQ();
        const message = JSON.stringify(activityData);

        const sent = ch.sendToQueue(QUEUE_NAME, Buffer.from(message), { persistent: true });

        if (!sent) {
            throw new Error('Failed to send message to RabbitMQ queue');
        }

        console.log('Activity published to RabbitMQ:', activityData);
        return true;
    } catch (error) {
        console.error('Error publishing activity:', error);
        throw error;
    }
};

const closeConnection = async() => {
    try {
        if (channel) {
            await channel.close();
        }
        if (connection) {
            await connection.close();
        }
        connection = null;
        channel = null;
        console.log('RabbitMQ connection closed');
    } catch (error) {
        console.error('Error closing RabbitMQ connection:', error);
    }
};

module.exports = {
    connectRabbitMQ,
    publishActivity,
    closeConnection
};