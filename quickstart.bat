@echo off
REM Quick Start Script for Event Tracker (Windows)

setlocal enabledelayedexpansion

echo.
echo 🚀 Event Tracker - Quick Start Guide (Windows)
echo =============================================
echo.

REM Check Docker installation
docker --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Docker is not installed. Please install Docker Desktop first.
    exit /b 1
)

echo ✅ Docker found

REM Check Docker Compose
docker-compose --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Docker Compose is not installed. Please install Docker Desktop first.
    exit /b 1
)

echo ✅ Docker Compose found

REM Copy .env.example if .env doesn't exist
if not exist .env (
    echo.
    echo 📝 Creating .env from .env.example...
    copy .env.example .env
    echo ✅ .env created
) else (
    echo ✅ .env already exists
)

echo.
echo 🐳 Starting Docker containers...
call docker-compose up -d

echo.
echo ⏳ Waiting for services to be healthy (this may take a minute)...
timeout /t 10 /nobreak

REM Check services
echo.
echo 📊 Service Status:
call docker-compose ps

echo.
echo ✨ Services are starting up...
echo.
echo 📍 Key URLs and Ports:
echo    - API Server:     http://localhost:3000
echo    - Health Check:   http://localhost:3000/health
echo    - RabbitMQ UI:    http://localhost:15672 (guest/guest)
echo    - MongoDB:        mongodb://user:password@localhost:27017
echo.

echo 🧪 Testing the API...
timeout /t 5 /nobreak

REM Test the API with curl
echo API Response:
for /f "tokens=*" %%A in ('powershell -Command "Get-Date -AsUTC -Format 'yyyy-MM-ddTHH:mm:ssZ'"') do set TIMESTAMP=%%A

powershell -Command ^
  "$response = Invoke-WebRequest -Uri 'http://localhost:3000/api/v1/activities' -Method POST " ^
  "-Headers @{'Content-Type'='application/json'} " ^
  "-Body '{\"userId\":\"test-user-123\",\"eventType\":\"quick_start_test\",\"timestamp\":\"'$env:TIMESTAMP'\",\"payload\":{\"test\":true,\"message\":\"Quick start test\"}}' " ^
  "-UseBasicParsing; Write-Host $response.Content"

echo.
echo.
echo ✅ Setup Complete!
echo.
echo 📚 Next Steps:
echo    1. Read README.md for detailed documentation
echo    2. Check API_DOCS.md for API endpoint details
echo    3. View logs: docker-compose logs -f
echo    4. Run tests: docker-compose exec api npm test
echo    5. Stop services: docker-compose down
echo.
echo 💡 Useful Commands:
echo    View logs:        docker-compose logs -f api
echo    Run API tests:    docker-compose exec api npm test
echo    Run consumer tests: docker-compose exec consumer npm test
echo    MongoDB shell:    docker-compose exec mongodb mongosh -u user -p password
echo    Stop services:    docker-compose down
echo    Stop and remove data: docker-compose down -v
echo.

pause
