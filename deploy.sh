#!/bin/bash
set -e

echo " Starting deployment..."

# 1. Pull latest code
echo "📥 Pulling latest code..."
git pull origin main || echo "️  Git pull failed, continuing with local code..."

# 2. Build and start Docker containers (frontend build is now inside Docker)
echo "🐳 Building and starting Docker containers..."
docker compose -p logistique down || true
docker compose -p logistique up -d --build

# 3. Wait for services to be healthy
echo "⏳ Waiting for services to be healthy..."
sleep 10

# 4. Health check
echo "🏥 Running health checks..."
for i in {1..10}; do
    if curl -f http://localhost/api/health > /dev/null 2>&1; then
        echo "✅ Backend is healthy!"
        break
    fi
    echo "⏳ Waiting for backend... ($i/10)"
    sleep 5
done

# 5. Final status
echo " Deployment status:"
docker compose -p logistique ps

echo "✅ Deployment complete!"
echo " Application available at: http://localhost"
echo "🔧 API available at: http://localhost/api/health"
