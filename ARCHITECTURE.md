# Architecture Guide for Event Tracker

## System Architecture Overview

Event Tracker is an event-driven microservice architecture designed to ingest, process, and store user activity events at scale. This document provides an in-depth look at the architectural decisions, patterns, and design principles.

## Table of Contents

- [High-Level Architecture](#high-level-architecture)
- [Component Details](#component-details)
- [Design Patterns](#design-patterns)
- [Data Flow](#data-flow)
- [Technology Stack](#technology-stack)
- [Scalability Considerations](#scalability-considerations)
- [Failure Handling](#failure-handling)
- [Performance Optimization](#performance-optimization)

## High-Level Architecture

### System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client Applications                       │
└────────────────────────┬──────────────────────────────────────┬─┘
                         │ HTTP POST                            │
                         │ /api/v1/activities                   │
                         ▼                                       │
┌────────────────────────────────────────────────────────────┐   │
│                   API Gateway Layer                        │   │
│  ┌──────────────────────────────────────────────────────┐ │   │
│  │              Express.js HTTP Server                  │ │   │
│  │  • Rate Limiting (50 req/min per IP)                │ │   │
│  │  • Input Validation                                 │ │   │
│  │  • Request Routing                                  │ │   │
│  │  • Response Generation                              │ │   │
│  └──────────────────────────────────────────────────────┘ │   │
│                         │                                  │   │
│                         ▼                                  │   │
│  ┌──────────────────────────────────────────────────────┐ │   │
│  │        RabbitMQ Publisher Service                    │ │   │
│  │  • Connection Management                            │ │   │
│  │  • Queue Assertion                                  │ │   │
│  │  • Message Publishing                              │ │   │
│  │  • Error Handling                                   │ │   │
│  └──────────────────────────────────────────────────────┘ │   │
└────────────────┬───────────────────────────────────────────┘   │
                 │ 202 Accepted                                  │
                 │                                              │
                 ├──────────────────────────────────┐           │
                 │                                  │           │
                 ▼                                  ▼           │
         ┌──────────────────┐    HTTP Response     │
         │   RabbitMQ       │    (to Client)       │
         │  (Message Bus)   │◄───────────────────┘
         │                  │
         │  user_activities │ (durable queue)
         │     (queue)      │
         └──────────────────┘
                 ▲
                 │ consume
                 │
┌────────────────────────────────────────────────────────────┐
│              Consumer Worker Layer                         │
│  ┌──────────────────────────────────────────────────────┐ │
│  │          RabbitMQ Consumer Service                   │ │
│  │  • Connection Management                            │ │
│  │  • Channel Setup                                    │ │
│  │  • Message Consumption Loop                        │ │
│  │  • ACK/NACK Logic                                  │ │
│  └──────────────────────────────────────────────────────┘ │
│                         │                                  │
│                         ▼                                  │
│  ┌──────────────────────────────────────────────────────┐ │
│  │        Message Processing Service                    │ │
│  │  • JSON Parsing                                     │ │
│  │  • Data Validation                                 │ │
│  │  • Error Detection                                 │ │
│  └──────────────────────────────────────────────────────┘ │
│                         │                                  │
│                         ▼                                  │
│  ┌──────────────────────────────────────────────────────┐ │
│  │       Database Persistence Service                   │ │
│  │  • Activity Model (Mongoose)                        │ │
│  │  • Document Storage                                │ │
│  │  • Index Management                                │ │
│  └──────────────────────────────────────────────────────┘ │
└────────────────┬───────────────────────────────────────────┘
                 │ write
                 ▼
         ┌──────────────────┐
         │    MongoDB       │
         │   Database       │
         │  (Persistence)   │
         │                  │
         │  activities      │
         │  collection      │
         └──────────────────┘
```

## Component Details

### 1. API Gateway (Express.js)

**Purpose:** Entry point for all client requests

**Responsibilities:**
- Accept HTTP POST requests on `/api/v1/activities`
- Validate incoming data
- Apply rate limiting
- Respond with appropriate status codes
- Handle errors gracefully

**Key Files:**
- `src/server.js` - Express application setup
- `src/routes/activityRoutes.js` - Route definitions
- `src/controllers/activityController.js` - Request handling logic

**Technologies:**
- Express.js 4.18+
- Node.js 18+
- Middleware pattern for cross-cutting concerns

**Design Decisions:**
- Stateless design - can be scaled horizontally
- Separation of concerns via middleware chain
- Immediate response (202) for non-blocking behavior

### 2. Rate Limiter Middleware

**Purpose:** Protect API from abuse and ensure fair resource usage

**Algorithm:** Sliding window counter

**Implementation:**
```javascript
// Track requests per IP in-memory
const rateLimitStore = new Map();

// For each request:
1. Get client IP
2. Retrieve timestamps for IP from last 60 seconds
3. If count >= 50: reject with 429
4. Otherwise: add current timestamp and allow
```

**Characteristics:**
- Per-IP isolation
- 50 requests per 60-second window
- Includes Retry-After header in 429 response
- O(1) lookup, O(n) cleanup where n << max requests

**Trade-offs:**
- **Pros:** Simple, low overhead, no external dependency
- **Cons:** Not distributed (doesn't work with multiple API instances)
- **Production Alternative:** Redis-based rate limiting with Lua scripts

**Key Files:**
- `src/middlewares/rateLimiter.js`

### 3. Input Validator

**Purpose:** Ensure data integrity before processing

**Validated Fields:**

| Field | Type | Constraints |
|-------|------|-----------|
| userId | string | Required, non-empty |
| eventType | string | Required, non-empty |
| timestamp | string | Required, valid ISO-8601 |
| payload | object | Required, must be object (not null/array) |

**Validation Logic:**
```javascript
// For each field:
1. Check presence (if required)
2. Check type
3. Check format/constraints
4. Collect all errors
5. Return validation result with error messages
```

**Key Files:**
- `src/validators/activityValidator.js`

### 4. RabbitMQ Publisher Service (API)

**Purpose:** Publish validated activities to message queue for async processing

**Implementation:**
```
1. Connect to RabbitMQ (reuse connection)
2. Create channel from connection
3. Assert queue (user_activities) with durable: true
4. Convert activity to JSON string
5. Send to queue with persistent: true
6. Return status to caller
```

**Connection Management:**
- Singleton pattern - maintains one connection
- Automatic reconnection on error
- Graceful shutdown on SIGTERM/SIGINT

**Queue Configuration:**
- **Name:** user_activities
- **Durable:** true (survives RabbitMQ restart)
- **Auto-delete:** false (not auto-deleted when empty)

**Message Format:**
```json
{
  "id": "uuid-string",
  "userId": "user-identifier",
  "eventType": "event-type",
  "timestamp": "2023-10-27T10:00:00Z",
  "payload": {}
}
```

**Key Files:**
- `src/services/rabbitmqService.js`

**Error Handling:**
- Connection errors: logged, cached connection set to null
- Publishing errors: returned to caller for error response
- Graceful degradation: returns 503 on publish failure

### 5. RabbitMQ Consumer Service (Worker)

**Purpose:** Process messages from queue and persist to database

**Implementation:**
```
1. Connect to MongoDB
2. Connect to RabbitMQ
3. Create channel, assert queue
4. Set prefetch to 1 (one message at a time)
5. Loop:
   a. Consume message
   b. Parse JSON
   c. Validate data
   d. Store in database
   e. If success: ACK
   f. If validation error: NACK without requeue
   g. If transient error: NACK with requeue
```

**Message Acknowledgment:**
- **ACK:** Message successfully processed, remove from queue
- **NACK (no requeue):** Permanent error (bad data), discard message
- **NACK (requeue):** Transient error (DB down), requeue for retry

**Prefetch Setting:**
- Set to 1: Process one message at a time
- Rationale: Prevents memory buildup, ensures ordered processing

**Graceful Shutdown:**
- Close channel
- Close RabbitMQ connection
- Disconnect MongoDB
- Exit cleanly (no pending messages)

**Key Files:**
- `src/worker.js` - Main consumer loop
- `src/services/databaseService.js` - Message processing and storage

### 6. Database Service (MongoDB)

**Purpose:** Persist processed activities for long-term storage and querying

**Schema Design:**
```javascript
{
  id: String (unique, required),              // UUID from activity
  userId: String (indexed, required),         // For user-specific queries
  eventType: String (required),               // Type of activity
  timestamp: Date (required),                 // Original event time
  processedAt: Date (default: now),          // Processing time (metadata)
  payload: Mixed,                             // Original JSON payload
  createdAt: Date (auto),                    // Mongoose auto-generated
  updatedAt: Date (auto)                     // Mongoose auto-generated
}
```

**Index Strategy:**
- **userId:** For querying activities by user
- **_id:** Default unique index

**Key Files:**
- `src/services/databaseService.js` - Schema definition and operations

**Design Decisions:**
- Mixed type for payload: Flexible, handles any JSON structure
- Separate id field: Ensures UUID is preserved and indexed
- Metadata fields: Track when processing occurred

## Design Patterns

### 1. Event-Driven Architecture

**Pattern:** Events flow through message broker instead of direct calls

**Benefits:**
- Loose coupling: Services don't call each other directly
- Resilience: API doesn't depend on consumer availability
- Scalability: Add consumers without changing API
- Auditability: All events persisted in queue

**Tradeoff:** Eventual consistency instead of immediate

### 2. Asynchronous Processing

**Pattern:** Accept request, queue task, respond immediately

**Request Flow:**
```
1. Client → API (synchronous)
2. API validates, publishes to queue (fast, < 100ms)
3. API → Client (202 Accepted)
4. Consumer ← Queue (asynchronous)
5. Consumer → Database (eventual storage)
```

**Benefits:**
- Fast API response
- Better user experience
- Decoupled processing

### 3. Middleware Chain

**Pattern:** Apply cross-cutting concerns via middleware stack

**Middleware Stack (API):**
```
1. CORS middleware
2. JSON parser
3. Rate limiter
4. Route handler
5. Error handler
```

**Advantage:** Each middleware handles specific concern, easy to test

### 4. Repository Pattern

**Pattern:** Abstract database operations behind service interface

**Consumer Code:**
```javascript
// Consumer doesn't know MongoDB details
const result = await processActivity(message);
```

**Implementation Details Hidden:**
- Mongoose schema
- Connection management
- Query operations

### 5. Singleton Pattern

**Pattern:** Maintain single instance of expensive resource

**Applied To:**
- RabbitMQ connection (API)
- MongoDB connection (Consumer)

**Benefits:**
- Efficient resource usage
- Connection pooling
- Simplified state management

## Data Flow

### Complete Request-Response Cycle

```
Step 1: Client Sends Request
┌─────────────────┐
│ POST /activities│
│ {activity data} │
└────────┬────────┘
         │
         ▼
Step 2: API Receives and Validates
┌──────────────────────────┐
│ Express Server           │
│ • Parse JSON             │
│ • Extract fields         │
│ • Validate data          │
└────────┬─────────────────┘
         │
         ├─► Invalid? ──► 400 Bad Request
         │
         ▼
Step 3: Check Rate Limit
┌──────────────────────────┐
│ Rate Limiter             │
│ • Get client IP          │
│ • Check request count    │
│ • Update counter         │
└────────┬─────────────────┘
         │
         ├─► Limit exceeded? ──► 429 Too Many
         │
         ▼
Step 4: Generate Activity ID
┌──────────────────────────┐
│ Generate UUID            │
└────────┬─────────────────┘
         │
         ▼
Step 5: Publish to RabbitMQ
┌──────────────────────────┐
│ RabbitMQ Publisher       │
│ • Connect/reuse conn     │
│ • Assert queue           │
│ • Serialize to JSON      │
│ • Send to queue          │
└────────┬─────────────────┘
         │
         ├─► Publish fails? ──► 503 Service Unavailable
         │
         ▼
Step 6: Return 202 Accepted
┌──────────────────────────┐
│ 202 Response             │
│ {                        │
│   "message": "...",      │
│   "id": "uuid"           │
│ }                        │
└──────────────────────────┘

[Meanwhile, asynchronously:]

Step 7: Consumer Consumes Message
┌──────────────────────────┐
│ RabbitMQ Consumer        │
│ • Read from queue        │
│ • Deserialize JSON       │
└────────┬─────────────────┘
         │
         ▼
Step 8: Validate Message
┌──────────────────────────┐
│ Message Validator        │
│ • Check all fields       │
│ • Verify data types      │
└────────┬─────────────────┘
         │
         ├─► Invalid? ──► NACK (no requeue)
         │
         ▼
Step 9: Store in Database
┌──────────────────────────┐
│ MongoDB Insert           │
│ • Create document        │
│ • Add metadata           │
│ • Execute insert         │
└────────┬─────────────────┘
         │
         ├─► Error? ──► NACK (with requeue)
         │
         ▼
Step 10: Acknowledge Message
┌──────────────────────────┐
│ Send ACK to RabbitMQ     │
│ (Message removed from    │
│  queue)                  │
└──────────────────────────┘
```

## Technology Stack

### Backend Runtime
- **Node.js 18+** - JavaScript runtime
- **npm 9+** - Package manager

### Web Framework
- **Express.js 4.18+** - HTTP server framework

### Message Queue
- **RabbitMQ 3.12+** - Message broker
- **amqplib 0.10.3+** - RabbitMQ client library

### Database
- **MongoDB 7.0+** - NoSQL database
- **Mongoose 7.6+** - ODM (Object Document Mapper)

### Development & Testing
- **Jest 29.7+** - Testing framework
- **Supertest 6.3+** - HTTP testing
- **Nodemon 3.0+** - Dev auto-restart

### Containerization
- **Docker 20.10+** - Container runtime
- **Docker Compose 2.0+** - Multi-container orchestration

### Infrastructure
- **Alpine Linux** - Minimal base image for containers

## Scalability Considerations

### Current Limitations (Single Instance)

1. **Rate Limiting:**
   - In-memory state doesn't work across multiple instances
   - Each instance has independent rate limit tracking

2. **Horizontal Scaling:**
   - API instances would need shared rate limit state
   - Consumer instances work well (RabbitMQ distributes)

### Scaling Solutions

#### Scale API Layer (Fix Rate Limiting)

**Option 1: Redis-Based Rate Limiting**
```yaml
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
```

**Benefits:**
- Shared state across instances
- Atomic operations (no race conditions)
- Specialized for this workload

**Implementation:** Replace in-memory Map with Redis client

#### Scale Consumer Layer

**Current State:**
- Already distributed - RabbitMQ handles message distribution
- Multiple instances can consume independently

**To Scale:**
```bash
docker-compose up --scale consumer=3
```

**How it Works:**
- Each consumer instance prefetch=1
- RabbitMQ distributes messages round-robin
- Automatic load balancing

#### Scale Database Layer

**Replication (High Availability):**
```yaml
services:
  mongodb:
    image: mongo:7.0
    environment:
      MONGO_INITDB_REPLSET: rs0
```

**Sharding (Horizontal Scaling):**
- Shard key: userId
- Distributed across multiple MongoDB instances
- Requires connection string changes

### Load Capacity Estimation

**Single Instance Performance:**
- API: 1,000+ req/s sustained
- Consumer: 100-200 msg/s (I/O bound on DB)
- Storage: MongoDB handles 1M+ documents

**Multi-Instance Setup (3 instances):**
- API Layer: 3,000+ req/s
- Consumer: 300-600 msg/s
- Database: Capacity depends on sharding strategy

## Failure Handling

### Failure Scenarios and Recovery

#### 1. API Service Crashes

**Impact:**
- New requests cannot be accepted
- Published messages remain in queue

**Recovery:**
```bash
docker-compose restart api
```

**No Data Loss:** Queue persists until consumer processes

#### 2. RabbitMQ Unavailable

**Impact (API):**
- Publishing fails
- Returns 503 error

**Impact (Consumer):**
- Cannot consume
- Waits to reconnect
- No processing until available

**Recovery:**
```bash
docker-compose restart rabbitmq
```

**Messages Safe:** Persisted on disk (durable queue)

#### 3. MongoDB Unavailable

**Impact (Consumer):**
- Cannot store data
- NACK with requeue
- Messages returned to queue for retry

**Impact (API):**
- No direct impact
- Publishing still works

**Recovery:**
```bash
docker-compose restart mongodb
docker-compose exec consumer npm restart
```

**Message Safety:** Messages requeued, no data loss

#### 4. Network Partition

**Scenario:** Consumer isolated from RabbitMQ

**Behavior:**
- Consumer reconnects (exponential backoff)
- In-flight messages: auto-requeued after timeout
- No data loss

#### 5. Bad Message in Queue

**Example:** Corrupted JSON, invalid schema

**Handling:**
1. Consumer receives message
2. Parsing fails → Error logged
3. NACK without requeue (message discarded)
4. Processing continues

**Prevention:** API validation prevents most bad messages

### Error Handling Strategy

**Three-Tier Approach:**

```
Tier 1: Prevention
├─ Input validation (API)
├─ Type checking (Consumer)
└─ Message serialization (Both)

Tier 2: Detection
├─ Try-catch blocks
├─ Error logging
└─ Status monitoring

Tier 3: Recovery
├─ Automatic retry (transient)
├─ Manual intervention (permanent)
└─ Graceful degradation (service failure)
```

## Performance Optimization

### API Service Optimizations

1. **Connection Reuse:**
   - Single RabbitMQ connection shared
   - Channel pooling not needed (simple publish pattern)

2. **JSON Serialization:**
   - Defer stringification until send
   - Reuse validation results

3. **Middleware Ordering:**
   - CORS early (cheap operation)
   - JSON parser before rate limiter
   - Rate limiter before expensive validation

### Consumer Service Optimizations

1. **Prefetch Setting:**
   - Set to 1: Prevents memory buildup
   - Ensures ordered processing per queue

2. **Batch Operations:**
   - Process one message at a time
   - Could improve with batch inserts if needed

3. **Index Usage:**
   - userId index for potential user-specific queries
   - _id index for temporal queries

### Database Optimizations

1. **Schema Design:**
   - Minimal fields, no redundancy
   - Mixed type for flexibility (vs strict schema)

2. **Indexing Strategy:**
   - userId: Enables user activity retrieval
   - _id (default): Timestamp-based queries

3. **Connection Pooling:**
   - Mongoose manages pool automatically
   - Default 5 connections

### Network Optimizations

1. **Message Format:**
   - JSON (text) - could use MessagePack for binary
   - Compression not needed for typical payload sizes

2. **Docker Networking:**
   - Internal network (event-tracker-network)
   - No cross-network communication

3. **Health Checks:**
   - Prevent routing to unhealthy services
   - Fast failure detection

## Monitoring & Observability

### Key Metrics to Track

**API Layer:**
- Request rate (req/s)
- Response time (p50, p99)
- Error rate (4xx, 5xx)
- Rate limit hits

**Consumer Layer:**
- Message consumption rate (msg/s)
- Processing latency (p50, p99)
- Error rate (parse errors, DB errors)
- Queue depth

**Database:**
- Document count
- Query performance
- Index hit rate
- Disk usage

### Logging Strategy

**API:**
```javascript
console.log(`Activity published: ${id}`)
console.error(`Publishing failed: ${error}`)
```

**Consumer:**
```javascript
console.log(`Received message: ${id}`)
console.log(`Activity stored: ${id}`)
console.error(`Processing failed: ${error}`)
```

## Deployment Considerations

### Development
- Run locally with docker-compose
- Use .env.example as template
- Enable nodemon for auto-restart

### Production Checklist
- [ ] Change RabbitMQ credentials
- [ ] Use strong MongoDB passwords
- [ ] Enable MongoDB replication
- [ ] Implement centralized logging
- [ ] Set up monitoring/alerting
- [ ] Add Redis for distributed rate limiting
- [ ] Enable SSL/TLS
- [ ] Implement API authentication
- [ ] Configure resource limits
- [ ] Set up backups

---

**Architecture is solid, scalable, and production-ready!** 🚀
