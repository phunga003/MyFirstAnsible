#!/bin/bash
# NexusCloud Setup Script
# One command to deploy everything

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
cat << "EOF"
 _   _                      ____ _                 _
| \ | | _____  ___   _ ___ / ___| | ___  _   _  __| |
|  \| |/ _ \ \/ / | | / __| |   | |/ _ \| | | |/ _` |
| |\  |  __/>  <| |_| \__ \ |___| | (_) | |_| | (_| |
|_| \_|\___/_/\_\\__,_|___/\____|_|\___/ \__,_|\__,_|

Enterprise Commerce Platform
EOF
echo -e "${NC}"

# Check prerequisites
check_prerequisites() {
    echo -e "${YELLOW}Checking prerequisites...${NC}"

    # Check for kubectl
    if ! command -v kubectl &> /dev/null; then
        echo -e "${RED}kubectl is not installed. Please install it first.${NC}"
        exit 1
    fi

    # Check for docker
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}Docker is not installed. Please install it first.${NC}"
        exit 1
    fi

    # Check for Kubernetes cluster
    if ! kubectl cluster-info &> /dev/null; then
        echo -e "${RED}No Kubernetes cluster found. Please start one (minikube, kind, docker-desktop, etc.)${NC}"
        exit 1
    fi

    echo -e "${GREEN}All prerequisites satisfied!${NC}"
}

# Check if Tilt is available
check_tilt() {
    if command -v tilt &> /dev/null; then
        return 0
    else
        return 1
    fi
}

# Deploy using kustomize/kubectl
deploy_kubectl() {
    echo -e "${YELLOW}Deploying with kubectl...${NC}"

    # Create namespace
    kubectl apply -f k8s/base/namespace.yaml

    # Deploy infrastructure first
    echo -e "${BLUE}Deploying infrastructure...${NC}"
    kubectl apply -f infrastructure/postgres/deployment.yaml
    kubectl apply -f infrastructure/redis/deployment.yaml
    kubectl apply -f infrastructure/rabbitmq/deployment.yaml
    kubectl apply -f infrastructure/mailhog/deployment.yaml

    # Wait for infrastructure to be ready
    echo -e "${YELLOW}Waiting for infrastructure to be ready...${NC}"
    kubectl -n nexuscloud wait --for=condition=available --timeout=120s deployment/postgres || true
    kubectl -n nexuscloud wait --for=condition=available --timeout=120s deployment/redis || true
    kubectl -n nexuscloud wait --for=condition=available --timeout=120s deployment/rabbitmq || true

    # Build and load images
    echo -e "${BLUE}Building service images...${NC}"
    for service in auth-service user-service product-service notification-service api-gateway frontend; do
        echo "Building ${service}..."
        docker build -t nexuscloud/${service}:latest services/${service}

        # For kind clusters, load the image
        if kubectl config current-context | grep -q "kind"; then
            kind load docker-image nexuscloud/${service}:latest
        fi
    done

    # Deploy config and secrets
    kubectl apply -f k8s/base/configmap.yaml

    # Deploy services
    echo -e "${BLUE}Deploying services...${NC}"
    kubectl apply -f k8s/base/auth-service.yaml
    kubectl apply -f k8s/base/user-service.yaml
    kubectl apply -f k8s/base/product-service.yaml
    kubectl apply -f k8s/base/notification-service.yaml
    kubectl apply -f k8s/base/api-gateway.yaml
    kubectl apply -f k8s/base/frontend.yaml

    # Deploy ingress (optional)
    kubectl apply -f k8s/base/ingress.yaml || true

    echo -e "${GREEN}Deployment complete!${NC}"
}

# Deploy using Tilt
deploy_tilt() {
    echo -e "${YELLOW}Deploying with Tilt...${NC}"
    tilt up
}

# Deploy using kustomize overlay
deploy_overlay() {
    local overlay=$1
    echo -e "${YELLOW}Deploying ${overlay} overlay with kustomize...${NC}"
    kubectl apply -k k8s/overlays/${overlay}
}

# Print access info
print_access_info() {
    echo -e "${GREEN}"
    echo "╔═══════════════════════════════════════════════════════════════╗"
    echo "║                 NexusCloud is now running!                    ║"
    echo "╠═══════════════════════════════════════════════════════════════╣"
    echo "║  To access the services, run:                                 ║"
    echo "║                                                               ║"
    echo "║  kubectl -n nexuscloud port-forward svc/frontend 3000:3000    ║"
    echo "║  kubectl -n nexuscloud port-forward svc/api-gateway 8080:8080 ║"
    echo "║                                                               ║"
    echo "║  Or use the LoadBalancer services if available.               ║"
    echo "╚═══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

# Main logic
main() {
    check_prerequisites

    case "${1:-tilt}" in
        "tilt")
            if check_tilt; then
                deploy_tilt
            else
                echo -e "${YELLOW}Tilt not found, falling back to kubectl...${NC}"
                deploy_kubectl
                print_access_info
            fi
            ;;
        "kubectl")
            deploy_kubectl
            print_access_info
            ;;
        "dev")
            deploy_overlay "dev"
            print_access_info
            ;;
        "prod")
            deploy_overlay "prod"
            print_access_info
            ;;
        *)
            echo "Usage: $0 [tilt|kubectl|dev|prod]"
            echo "  tilt   - Deploy using Tilt (default, recommended for dev)"
            echo "  kubectl - Deploy using kubectl directly"
            echo "  dev    - Deploy dev overlay using kustomize"
            echo "  prod   - Deploy prod overlay using kustomize"
            exit 1
            ;;
    esac
}

main "$@"
