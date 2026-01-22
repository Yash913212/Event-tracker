// Tests for validators

const { validateActivity } = require('../src/validators/activityValidator');

describe('Activity Validator', () => {
    it('should validate a correct activity', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: { device: 'desktop' }
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
    });

    it('should reject missing userId', () => {
        const activity = {
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('userId is required');
    });

    it('should reject empty userId', () => {
        const activity = {
            userId: '',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('userId must be a non-empty string');
    });

    it('should reject non-string userId', () => {
        const activity = {
            userId: 123,
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('userId must be a non-empty string');
    });

    it('should reject missing eventType', () => {
        const activity = {
            userId: 'user-123',
            timestamp: '2023-10-27T10:00:00Z',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('eventType is required');
    });

    it('should reject empty eventType', () => {
        const activity = {
            userId: 'user-123',
            eventType: '',
            timestamp: '2023-10-27T10:00:00Z',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('eventType must be a non-empty string');
    });

    it('should reject invalid timestamp', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: 'not-a-date',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('timestamp must be a valid ISO-8601 string');
    });

    it('should reject missing timestamp', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            payload: {}
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('timestamp is required');
    });

    it('should reject non-object payload', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: 'not-an-object'
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('payload must be a JSON object');
    });

    it('should reject array payload', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: [1, 2, 3]
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('payload must be a JSON object');
    });

    it('should reject null payload', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z',
            payload: null
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('payload must be a JSON object');
    });

    it('should reject missing payload', () => {
        const activity = {
            userId: 'user-123',
            eventType: 'user_login',
            timestamp: '2023-10-27T10:00:00Z'
        };

        const result = validateActivity(activity);
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('payload is required');
    });
});