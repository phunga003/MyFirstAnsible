# NexusCloud Tiltfile
# One command to rule them all: tilt up

# ignore unused containers 
update_settings(suppress_unused_image_warnings=[
    "nexuscloud/internal-user-tests",
    "[redacted secret nexuscloud-secrets:DB_USER]cloud/public-user-tests",
    "[redacted secret nexuscloud-secrets:RABBITMQ_DEFAULT_USER]cloud/public-user-tests"
])


# Configuration
config.define_string_list("services", args=True)
cfg = config.parse()
enabled_services = cfg.get("services", ["all"])

# Allow Kubernetes context
allow_k8s_contexts(['docker-desktop', 'minikube', 'kind-kind', 'colima'])

# Load extensions
load('ext://namespace', 'namespace_create')
load('ext://restart_process', 'docker_build_with_restart')

# Create namespace
k8s_yaml('k8s/base/namespace.yaml')

# Infrastructure services (always deploy)
# ========================================

# PostgreSQL
k8s_yaml('infrastructure/postgres/deployment.yaml')
k8s_resource(
    'postgres',
    labels=['infrastructure'],
    port_forwards=['5432:5432']
)

# Redis
k8s_yaml('infrastructure/redis/deployment.yaml')
k8s_resource(
    'redis',
    labels=['infrastructure'],
    port_forwards=['6379:6379']
)

# RabbitMQ
k8s_yaml('infrastructure/rabbitmq/deployment.yaml')
k8s_resource(
    'rabbitmq',
    labels=['infrastructure'],
    port_forwards=['5672:5672', '15672:15672']
)

# MailHog (for email testing)
k8s_yaml('infrastructure/mailhog/deployment.yaml')
k8s_resource(
    'mailhog',
    labels=['infrastructure'],
    port_forwards=['8025:8025', '1025:1025']
)

# Config and secrets
k8s_yaml('k8s/base/configmap.yaml')

# Application services
# ========================================

# Auth Service
docker_build(
    'nexuscloud/auth-service',
    'services/auth-service',
    dockerfile='services/auth-service/Dockerfile',
    live_update=[
        sync('services/auth-service/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/auth-service/package.json']),
    ]
)
k8s_yaml('k8s/base/auth-service.yaml')
k8s_resource(
    'auth-service',
    labels=['backend'],
    resource_deps=['postgres', 'redis'],
    port_forwards=['3001:3001']
)

# User Service
docker_build(
    'nexuscloud/user-service',
    'services/user-service',
    dockerfile='services/user-service/Dockerfile',
    live_update=[
        sync('services/user-service/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/user-service/package.json']),
    ]
)
k8s_yaml('k8s/base/user-service.yaml')
k8s_resource(
    'user-service',
    labels=['backend'],
    resource_deps=['postgres', 'redis', 'rabbitmq'],
    port_forwards=['3002:3002']
)

# Product Service
docker_build(
    'nexuscloud/product-service',
    'services/product-service',
    dockerfile='services/product-service/Dockerfile',
    live_update=[
        sync('services/product-service/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/product-service/package.json']),
    ]
)
k8s_yaml('k8s/base/product-service.yaml')
k8s_resource(
    'product-service',
    labels=['backend'],
    resource_deps=['postgres', 'redis', 'rabbitmq'],
    port_forwards=['3003:3003']
)

# Notification Service
docker_build(
    'nexuscloud/notification-service',
    'services/notification-service',
    dockerfile='services/notification-service/Dockerfile',
    live_update=[
        sync('services/notification-service/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/notification-service/package.json']),
    ]
)
k8s_yaml('k8s/base/notification-service.yaml')
k8s_resource(
    'notification-service',
    labels=['backend'],
    resource_deps=['postgres', 'redis', 'rabbitmq', 'mailhog'],
    port_forwards=['3004:3004', '3005:3005']
)

# API Gateway
docker_build(
    'nexuscloud/api-gateway',
    'services/api-gateway',
    dockerfile='services/api-gateway/Dockerfile',
    live_update=[
        sync('services/api-gateway/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/api-gateway/package.json']),
    ]
)
k8s_yaml('k8s/base/api-gateway.yaml')
k8s_resource(
    'api-gateway',
    labels=['gateway'],
    resource_deps=['auth-service', 'user-service', 'product-service', 'notification-service'],
    port_forwards=['8080:8080']
)

# Frontend
docker_build(
    'nexuscloud/frontend',
    'services/frontend',
    dockerfile='services/frontend/Dockerfile',
    live_update=[
        sync('services/frontend/src', '/app/src'),
        run('cd /app && npm install', trigger=['services/frontend/package.json']),
    ]
)
k8s_yaml('k8s/base/frontend.yaml')
k8s_resource(
    'frontend',
    labels=['frontend'],
    resource_deps=['api-gateway'],
    port_forwards=['3000:3000']
)

# Network policies (optional - can cause issues in dev)
# k8s_yaml('k8s/base/network-policy.yaml')

# Ingress (optional - use port-forwards in dev)
# k8s_yaml('k8s/base/ingress.yaml')

# ========================================
# Test Machines
# ========================================

# Internal User Tests
docker_build(
    'nexuscloud/internal-user-tests',
    'test-machines/internal-user',
    dockerfile='test-machines/internal-user/Dockerfile'
)

# Public User Tests
docker_build(
    'nexuscloud/public-user-tests',
    'test-machines/public-user',
    dockerfile='test-machines/public-user/Dockerfile'
)

# Local resource to run tests
local_resource(
    'run-tests',
    cmd='source ./scripts/run-tests.sh',
    auto_init=False,
    trigger_mode=TRIGGER_MODE_MANUAL,
    resource_deps=['api-gateway'],
    labels=['testing']
)

local_resource(
    'run-internal-tests',
    cmd='source ./scripts/run-tests.sh internal',
    auto_init=False,
    trigger_mode=TRIGGER_MODE_MANUAL,
    resource_deps=['api-gateway'],
    labels=['testing']
)

local_resource(
    'run-public-tests',
    cmd='source ./scripts/run-tests.sh public',
    auto_init=False,
    trigger_mode=TRIGGER_MODE_MANUAL,
    resource_deps=['api-gateway'],
    labels=['testing']
)

# Print helpful info
print("""
╔═══════════════════════════════════════════════════════════════════╗
║                    Welcome to NexusCloud!                         ║
╠═══════════════════════════════════════════════════════════════════╣
║  Services:                                                        ║
║    Frontend:           http://localhost:3000                      ║
║    API Gateway:        http://localhost:8080                      ║
║    Auth Service:       http://localhost:3001                      ║
║    User Service:       http://localhost:3002                      ║
║    Product Service:    http://localhost:3003                      ║
║    Notification Svc:   http://localhost:3004                      ║
║                                                                   ║
║  Infrastructure:                                                  ║
║    PostgreSQL:         localhost:5432                             ║
║    Redis:              localhost:6379                             ║
║    RabbitMQ:           localhost:5672 (mgmt: 15672)              ║
║    MailHog:            http://localhost:8025                      ║
║                                                                   ║
║  Testing:                                                         ║
║    Run all tests:      ./scripts/run-tests.sh                     ║
║    Internal user:      ./scripts/run-tests.sh internal            ║
║    Public user:        ./scripts/run-tests.sh public              ║
║    Or click 'run-tests' in Tilt UI                                ║
╚═══════════════════════════════════════════════════════════════════╝
""")

