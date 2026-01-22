// Tests for activity controller

const request = require('supertest');
const app = require('../src/server');

// Mock RabbitMQ service
jest.mock('../src/services/rabbitmqService', () => ({
    connectRabbitMQ: jest.fn().mockResolvedValue({}),
    publishActivity: jest.fn().mockResolvedValue(true),
    closeConnection: jest.fn()
}));

const { publishActivity } = require('../src/services/rabbitmqService');

describe('Activity Controller', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('POST /api/v1/activities', () => {
        it('should accept valid activity and return 202', async() => {
            const validActivity = {
                userId: 'user-123',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: { device: 'desktop' }
            };

            const response = await request(app)
                .post('/api/v1/activities')
                .send(validActivity);

            expect(response.status).toBe(202);
            expect(response.body.message).toBe('Activity accepted for processing');
            expect(response.body.id).toBeDefined();
            expect(publishActivity).toHaveBeenCalled();
        });

        it('should return 400 for missing userId', async() => {
            const invalidActivity = {
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: {}
            };

            const response = await request(app)
                .post('/api/v1/activities')
                .send(invalidActivity);

            expect(response.status).toBe(400);
            expect(response.body.error).toBe('Invalid Input');
            expect(response.body.messages).toContain('userId is required');
        });

        it('should return 400 for invalid timestamp', async() => {
            const invalidActivity = {
                userId: 'user-123',
                eventType: 'user_login',
                timestamp: 'not-a-date',
                payload: {}
            };

            const response = await request(app)
                .post('/api/v1/activities')
                .send(invalidActivity);

            expect(response.status).toBe(400);
            expect(response.body.error).toBe('Invalid Input');
            expect(response.body.messages).toContain('timestamp must be a valid ISO-8601 string');
        });

        it('should return 400 for non-object payload', async() => {
            const invalidActivity = {
                userId: 'user-123',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: 'not-an-object'
            };

            const response = await request(app)
                .post('/api/v1/activities')
                .send(invalidActivity);

            expect(response.status).toBe(400);
            expect(response.body.error).toBe('Invalid Input');
        });

        it('should handle RabbitMQ publishing failure', async() => {
            publishActivity.mockRejectedValueOnce(new Error('RabbitMQ error'));

            const validActivity = {
                userId: 'user-123',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: {}
            };

            const response = await request(app)
                .post('/api/v1/activities')
                .send(validActivity);

            expect(response.status).toBe(503);
            expect(response.body.error).toBe('Service Unavailable');
        });
    });

    describe('GET /health', () => {
        it('should return ok status', async() => {
            const response = await request(app).get('/health');

            expect(response.status).toBe(200);
            expect(response.body.status).toBe('ok');
        });
    });
});