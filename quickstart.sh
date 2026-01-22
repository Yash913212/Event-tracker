#!/bin/bash
# Quick Start Script for Event Tracker

echo "🚀 Event Tracker - Quick Start Guide"
echo "===================================="
echo ""

# Check Docker installation
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

echo "✅ Docker found"

# Check Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

echo "✅ Docker Compose found"

# Copy .env.example if .env doesn't exist
if [ ! -f .env ]; then
    echo ""
    echo "📝 Creating .env from .env.example..."
    cp .env.example .env
    echo "✅ .env created"
else
    echo "✅ .env already exists"
fi

echo ""
echo "🐳 Starting Docker containers..."
docker-compose up -d

echo ""
echo "⏳ Waiting for services to be healthy (this may take a minute)..."
sleep 10

# Check services
echo ""
echo "📊 Service Status:"
docker-compose ps

echo ""
echo "✨ Services are starting up..."
echo ""
echo "📍 Key URLs and Ports:"
echo "   - API Server:     http://localhost:3000"
echo "   - Health Check:   http://localhost:3000/health"
echo "   - RabbitMQ UI:    http://localhost:15672 (guest/guest)"
echo "   - MongoDB:        mongodb://user:password@localhost:27017"
echo ""

echo "🧪 Testing the API..."
sleep 5

# Test the API
RESPONSE=$(curl -s -X POST http://localhost:3000/api/v1/activities \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "test-user-123",
    "eventType": "quick_start_test",
    "timestamp": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'",
    "payload": {"test": true, "message": "Quick start test"}
  }')

echo "API Response:"
echo "$RESPONSE" | jq . 2>/dev/null || echo "$RESPONSE"

echo ""
echo "✅ Setup Complete!"
echo ""
echo "📚 Next Steps:"
echo "   1. Read README.md for detailed documentation"
echo "   2. Check API_DOCS.md for API endpoint details"
echo "   3. View logs: docker-compose logs -f"
echo "   4. Run tests: docker-compose exec api npm test"
echo "   5. Stop services: docker-compose down"
echo ""
echo "💡 Useful Commands:"
echo "   View logs:        docker-compose logs -f api"
echo "   Run API tests:    docker-compose exec api npm test"
echo "   Run consumer tests: docker-compose exec consumer npm test"
echo "   MongoDB shell:    docker-compose exec mongodb mongosh -u user -p password"
echo "   Stop services:    docker-compose down"
echo "   Stop & remove data: docker-compose down -v"
echo ""
