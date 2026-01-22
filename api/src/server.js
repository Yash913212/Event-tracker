// Express server setup

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimiter = require('./middlewares/rateLimiter');
const activityRoutes = require('./routes/activityRoutes');
const { connectRabbitMQ, closeConnection } = require('./services/rabbitmqService');

const app = express();
const PORT = process.env.API_PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

// Apply rate limiter to API routes
app.use('/api/v1/', rateLimiter);

// Routes
app.use('/api/v1', activityRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        error: 'Internal Server Error',
        message: 'An unexpected error occurred'
    });
});

// Start server
const server = app.listen(PORT, () => {
    console.log(`API server running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', async() => {
    console.log('SIGTERM received, closing gracefully');
    server.close(async() => {
        await closeConnection();
        process.exit(0);
    });
});

process.on('SIGINT', async() => {
    console.log('SIGINT received, closing gracefully');
    server.close(async() => {
        await closeConnection();
        process.exit(0);
    });
});

module.exports = app;