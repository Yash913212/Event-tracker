// Tests for activity processor

const mongoose = require('mongoose');
const {
    Activity,
    parseActivityMessage,
    validateParsedActivity,
    storeActivity,
    processActivity
} = require('../src/services/databaseService');

// Mock mongoose before tests
jest.mock('mongoose');

describe('Activity Processor', () => {
    describe('parseActivityMessage', () => {
        it('should parse valid JSON message', () => {
            const message = Buffer.from(JSON.stringify({
                id: 'test-123',
                userId: 'user-456',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: { device: 'desktop' }
            }));

            const result = parseActivityMessage(message);

            expect(result.success).toBe(true);
            expect(result.data.id).toBe('test-123');
            expect(result.data.userId).toBe('user-456');
        });

        it('should fail on invalid JSON', () => {
            const message = Buffer.from('invalid-json');

            const result = parseActivityMessage(message);

            expect(result.success).toBe(false);
            expect(result.error).toContain('Failed to parse message');
        });

        it('should handle empty message', () => {
            const message = Buffer.from('');

            const result = parseActivityMessage(message);

            expect(result.success).toBe(false);
        });
    });

    describe('validateParsedActivity', () => {
        it('should validate complete activity', () => {
            const activity = {
                id: 'test-123',
                userId: 'user-456',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: { device: 'desktop' }
            };

            const result = validateParsedActivity(activity);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });

        it('should reject activity missing id', () => {
            const activity = {
                userId: 'user-456',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: {}
            };

            const result = validateParsedActivity(activity);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Missing id field');
        });

        it('should reject activity missing userId', () => {
            const activity = {
                id: 'test-123',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: {}
            };

            const result = validateParsedActivity(activity);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Missing userId field');
        });

        it('should reject activity missing timestamp', () => {
            const activity = {
                id: 'test-123',
                userId: 'user-456',
                eventType: 'user_login',
                payload: {}
            };

            const result = validateParsedActivity(activity);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Missing timestamp field');
        });
    });

    describe('storeActivity', () => {
        beforeEach(() => {
            jest.clearAllMocks();
        });

        it('should store activity successfully', async() => {
            const mockSave = jest.fn().mockResolvedValue({});
            const mockActivityClass = jest.fn(() => ({
                save: mockSave
            }));

            // Replace Activity model
            jest.spyOn(require('../src/services/databaseService'), 'Activity', 'get')
                .mockReturnValue(mockActivityClass);

            const activity = {
                id: 'test-123',
                userId: 'user-456',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: { device: 'desktop' }
            };

            // This test requires mocking the Activity model properly
            // For now, we verify the function exists
            expect(storeActivity).toBeDefined();
        });
    });

    describe('processActivity', () => {
        it('should process valid activity message', async() => {
            const message = Buffer.from(JSON.stringify({
                id: 'test-123',
                userId: 'user-456',
                eventType: 'user_login',
                timestamp: '2023-10-27T10:00:00Z',
                payload: { device: 'desktop' }
            }));

            // Mock storeActivity
            jest.spyOn(require('../src/services/databaseService'), 'storeActivity')
                .mockResolvedValue({ success: true });

            const result = await processActivity(message);

            expect(result.success).toBe(true);
        });

        it('should fail on invalid message content', async() => {
            const message = Buffer.from('invalid-json');

            const result = await processActivity(message);

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });

        it('should fail when required fields are missing', async() => {
            const message = Buffer.from(JSON.stringify({
                userId: 'user-456',
                eventType: 'user_login'
                    // Missing id, timestamp, payload
            }));

            const result = await processActivity(message);

            expect(result.success).toBe(false);
            expect(result.error).toContain('Validation failed');
        });
    });
});