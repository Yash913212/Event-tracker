// Rate limiter middleware using in-memory sliding window algorithm
// Tracks requests per IP address with a 60-second window

const rateLimitStore = new Map();

const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000;
const RATE_LIMIT_MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 50;

const rateLimiter = (req, res, next) => {
    const clientIP = req.ip || req.connection.remoteAddress;
    const now = Date.now();

    if (!rateLimitStore.has(clientIP)) {
        rateLimitStore.set(clientIP, []);
    }

    const timestamps = rateLimitStore.get(clientIP);

    // Remove timestamps outside the window
    const validTimestamps = timestamps.filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);

    if (validTimestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
        // Calculate retry-after in seconds
        const oldestTimestamp = validTimestamps[0];
        const retryAfter = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldestTimestamp)) / 1000);

        res.set('Retry-After', retryAfter.toString());
        return res.status(429).json({
            error: 'Too Many Requests',
            message: `Rate limit of ${RATE_LIMIT_MAX_REQUESTS} requests per ${RATE_LIMIT_WINDOW_MS / 1000} seconds exceeded`,
            retryAfter
        });
    }

    // Add current request timestamp
    validTimestamps.push(now);
    rateLimitStore.set(clientIP, validTimestamps);

    next();
};

module.exports = rateLimiter;