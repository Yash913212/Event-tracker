// Tests for rate limiter middleware

const rateLimiter = require('../src/middlewares/rateLimiter');

describe('Rate Limiter', () => {
    let mockReq, mockRes, mockNext;

    beforeEach(() => {
        // Reset environment variables
        process.env.RATE_LIMIT_WINDOW_MS = '60000';
        process.env.RATE_LIMIT_MAX_REQUESTS = '50';

        mockReq = {
            ip: '192.168.1.1'
        };

        mockRes = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            set: jest.fn()
        };

        mockNext = jest.fn();
    });

    it('should allow requests within limit', () => {
        for (let i = 0; i < 50; i++) {
            rateLimiter(mockReq, mockRes, mockNext);
        }

        expect(mockNext).toHaveBeenCalledTimes(50);
        expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should block request when limit is exceeded', () => {
        // Make 50 allowed requests
        for (let i = 0; i < 50; i++) {
            rateLimiter(mockReq, mockRes, mockNext);
        }

        // 51st request should be blocked
        mockRes.status.mockClear();
        mockRes.json.mockClear();
        mockNext.mockClear();

        rateLimiter(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(429);
        expect(mockRes.json).toHaveBeenCalled();
        expect(mockNext).not.toHaveBeenCalled();
    });

    it('should set Retry-After header when limit exceeded', () => {
        process.env.RATE_LIMIT_MAX_REQUESTS = '2';

        // Make 2 requests
        rateLimiter(mockReq, mockRes, mockNext);
        rateLimiter(mockReq, mockRes, mockNext);

        // 3rd request should have Retry-After header
        mockRes.set.mockClear();
        rateLimiter(mockReq, mockRes, mockNext);

        expect(mockRes.set).toHaveBeenCalledWith('Retry-After', expect.any(String));
    });

    it('should track different IPs separately', () => {
        const req2 = { ip: '192.168.1.2' };
        process.env.RATE_LIMIT_MAX_REQUESTS = '2';

        // First IP: 2 requests (allowed)
        rateLimiter(mockReq, mockRes, mockNext);
        rateLimiter(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(2);

        // Second IP: should also be allowed for first 2 requests
        mockNext.mockClear();
        rateLimiter(req2, mockRes, mockNext);
        rateLimiter(req2, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(2);
    });
});