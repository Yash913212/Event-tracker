// RabbitMQ Consumer Worker

require('dotenv').config();
const amqp = require('amqplib');
const mongoose = require('mongoose');
const { processActivity } = require('./services/databaseService');

const QUEUE_NAME = 'user_activities';
let channel = null;
let connection = null;

const connectDatabase = async() => {
    try {
        const databaseURL = process.env.DATABASE_URL || 'mongodb://user:password@localhost:27017/activity_db?authSource=admin';

        await mongoose.connect(databaseURL, {
            useNewUrlParser: true,
            useUnifiedTopology: true
        });

        console.log('Connected to MongoDB');
    } catch (error) {
        console.error('Failed to connect to MongoDB:', error);
        throw error;
    }
};

const connectRabbitMQ = async() => {
    try {
        const rabbitMQURL = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
        connection = await amqp.connect(rabbitMQURL);
        channel = await connection.createChannel();

        // Assert queue with durability
        await channel.assertQueue(QUEUE_NAME, { durable: true });

        // Set prefetch to 1 to process one message at a time
        await channel.prefetch(1);

        // Handle connection errors
        connection.on('error', (err) => {
            console.error('RabbitMQ Connection Error:', err);
        });

        console.log('Connected to RabbitMQ');
    } catch (error) {
        console.error('Failed to connect to RabbitMQ:', error);
        throw error;
    }
};

const startConsuming = async() => {
    try {
        console.log('Starting to consume messages from queue...');

        channel.consume(QUEUE_NAME, async(message) => {
            if (message) {
                try {
                    console.log('Received message:', message.content.toString());

                    // Process the activity
                    const result = await processActivity(message.content);

                    if (result.success) {
                        // Acknowledge successful processing
                        channel.ack(message);
                        console.log('Message acknowledged');
                    } else {
                        // Negative acknowledgment without requeue (discard the message after processing error)
                        console.error('Processing failed:', result.error);
                        channel.nack(message, false, false);
                    }
                } catch (error) {
                    console.error('Error processing message:', error);
                    // Negative acknowledgment, requeue the message for retry
                    channel.nack(message, false, true);
                }
            }
        });
    } catch (error) {
        console.error('Error starting consumer:', error);
        throw error;
    }
};

const start = async() => {
    try {
        console.log('Consumer service starting...');

        await connectDatabase();
        await connectRabbitMQ();
        await startConsuming();

        console.log('Consumer service started successfully');
    } catch (error) {
        console.error('Failed to start consumer service:', error);
        process.exit(1);
    }
};

// Graceful shutdown
process.on('SIGTERM', async() => {
    console.log('SIGTERM received, shutting down gracefully');
    try {
        if (channel) {
            await channel.close();
        }
        if (connection) {
            await connection.close();
        }
        if (mongoose.connection.readyState === 1) {
            await mongoose.connection.close();
        }
        process.exit(0);
    } catch (error) {
        console.error('Error during shutdown:', error);
        process.exit(1);
    }
});

process.on('SIGINT', async() => {
    console.log('SIGINT received, shutting down gracefully');
    try {
        if (channel) {
            await channel.close();
        }
        if (connection) {
            await connection.close();
        }
        if (mongoose.connection.readyState === 1) {
            await mongoose.connection.close();
        }
        process.exit(0);
    } catch (error) {
        console.error('Error during shutdown:', error);
        process.exit(1);
    }
});

// Start the consumer
start();