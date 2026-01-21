#!/bin/bash
# NexusCloud Test Runner
# Run all tests with a single command
#
# Usage:
#   ./scripts/run-tests.sh              # Run all tests
#   ./scripts/run-tests.sh internal     # Run internal user tests only
#   ./scripts/run-tests.sh public       # Run public user tests only
#   ./scripts/run-tests.sh --local      # Run tests locally with Docker

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
NAMESPACE="nexuscloud"
TIMEOUT=300  # 5 minutes

echo -e "${CYAN}"
cat << "EOF"
 _   _                      ____ _                 _
| \ | | _____  ___   _ ___ / ___| | ___  _   _  __| |
|  \| |/ _ \ \/ / | | / __| |   | |/ _ \| | | |/ _` |
| |\  |  __/>  <| |_| \__ \ |___| | (_) | |_| | (_| |
|_| \_|\___/_/\_\\__,_|___/\____|_|\___/ \__,_|\__,_|

                    TEST RUNNER
EOF
echo -e "${NC}"

# Parse arguments
TEST_TYPE="${1:-all}"
LOCAL_MODE=false

if [[ "$1" == "--local" ]] || [[ "$2" == "--local" ]]; then
    LOCAL_MODE=true
    TEST_TYPE="${1:-all}"
    [[ "$TEST_TYPE" == "--local" ]] && TEST_TYPE="all"
fi

# Build test images
build_images() {
    echo -e "${YELLOW}Building test images...${NC}"

    echo -e "${BLUE}Building internal-user-tests image...${NC}"
    docker build -t nexuscloud/internal-user-tests:latest test-machines/internal-user

    echo -e "${BLUE}Building public-user-tests image...${NC}"
    docker build -t nexuscloud/public-user-tests:latest test-machines/public-user

    echo -e "${GREEN}Test images built successfully!${NC}"
}

# Run tests locally using Docker
run_local() {
    echo -e "${YELLOW}Running tests locally with Docker...${NC}"

    # Create network if needed
    docker network create nexuscloud-test 2>/dev/null || true

    case "$TEST_TYPE" in
        "internal")
            echo -e "${BLUE}Running internal user tests...${NC}"
            docker run --rm --network nexuscloud-test \
                -e API_GATEWAY_URL=http://api-gateway:8080 \
                -e AUTH_SERVICE_URL=http://auth-service:3001 \
                -e USER_SERVICE_URL=http://user-service:3002 \
                -e PRODUCT_SERVICE_URL=http://product-service:3003 \
                -e NOTIFICATION_SERVICE_URL=http://notification-service:3004 \
                nexuscloud/internal-user-tests:latest
            ;;
        "public")
            echo -e "${MAGENTA}Running public user tests...${NC}"
            docker run --rm --network nexuscloud-test \
                -e API_GATEWAY_URL=http://api-gateway:8080 \
                -e AUTH_SERVICE_URL=http://auth-service:3001 \
                -e USER_SERVICE_URL=http://user-service:3002 \
                -e PRODUCT_SERVICE_URL=http://product-service:3003 \
                -e NOTIFICATION_SERVICE_URL=http://notification-service:3004 \
                nexuscloud/public-user-tests:latest
            ;;
        "all"|*)
            echo -e "${BLUE}Running internal user tests...${NC}"
            docker run --rm --network nexuscloud-test \
                -e API_GATEWAY_URL=http://api-gateway:8080 \
                -e AUTH_SERVICE_URL=http://auth-service:3001 \
                -e USER_SERVICE_URL=http://user-service:3002 \
                -e PRODUCT_SERVICE_URL=http://product-service:3003 \
                -e NOTIFICATION_SERVICE_URL=http://notification-service:3004 \
                nexuscloud/internal-user-tests:latest || true

            echo ""
            echo -e "${MAGENTA}Running public user tests...${NC}"
            docker run --rm --network nexuscloud-test \
                -e API_GATEWAY_URL=http://api-gateway:8080 \
                -e AUTH_SERVICE_URL=http://auth-service:3001 \
                -e USER_SERVICE_URL=http://user-service:3002 \
                -e PRODUCT_SERVICE_URL=http://product-service:3003 \
                -e NOTIFICATION_SERVICE_URL=http://notification-service:3004 \
                nexuscloud/public-user-tests:latest
            ;;
    esac
}

# Delete old test jobs
cleanup_old_jobs() {
    echo -e "${YELLOW}Cleaning up old test jobs...${NC}"
    kubectl delete job -n "$NAMESPACE" -l app=test-runner --ignore-not-found=true 2>/dev/null || true
}

# Load images to cluster (for kind)
load_images() {
    if kubectl config current-context 2>/dev/null | grep -q "kind"; then
        echo -e "${YELLOW}Loading images to kind cluster...${NC}"
        kind load docker-image nexuscloud/internal-user-tests:latest 2>/dev/null || true
        kind load docker-image nexuscloud/public-user-tests:latest 2>/dev/null || true
    fi
}

# Run tests on Kubernetes
run_k8s() {
    echo -e "${YELLOW}Running tests on Kubernetes...${NC}"

    # Verify cluster connection
    if ! kubectl cluster-info &>/dev/null; then
        echo -e "${RED}Error: Cannot connect to Kubernetes cluster${NC}"
        exit 1
    fi

    # Check if namespace exists
    if ! kubectl get namespace "$NAMESPACE" &>/dev/null; then
        echo -e "${RED}Error: Namespace '$NAMESPACE' not found. Deploy NexusCloud first.${NC}"
        exit 1
    fi

    # Clean up old jobs
    cleanup_old_jobs

    case "$TEST_TYPE" in
        "internal")
            echo -e "${BLUE}Running internal user tests...${NC}"
            kubectl apply -f k8s/test-jobs/internal-user-job.yaml
            wait_for_job "internal-user-tests"
            ;;
        "public")
            echo -e "${MAGENTA}Running public user tests...${NC}"
            kubectl apply -f k8s/test-jobs/public-user-job.yaml
            wait_for_job "public-user-tests"
            ;;
        "all"|*)
            echo -e "${CYAN}Running full test suite...${NC}"
            kubectl apply -f k8s/test-jobs/all-tests-job.yaml
            wait_for_job "nexuscloud-full-tests"
            ;;
    esac
}

# Wait for job and stream logs
wait_for_job() {
    local job_name=$1
    echo -e "${YELLOW}Waiting for job '$job_name' to complete...${NC}"

    # Wait for pods to be created
    echo "Waiting for pods to start..."
    for i in $(seq 1 30); do
        POD=$(kubectl get pods -n "$NAMESPACE" -l job-name="$job_name" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
        if [[ -n "$POD" ]]; then
            break
        fi
        sleep 2
    done

    if [[ -z "$POD" ]]; then
        echo -e "${RED}Error: No pod found for job '$job_name'${NC}"
        return 1
    fi

    echo -e "${BLUE}Streaming logs from pod: $POD${NC}"
    echo ""

    # Stream logs from all containers
    kubectl logs -n "$NAMESPACE" "$POD" --all-containers=true -f 2>/dev/null || true

    # Wait for job completion
    echo ""
    echo -e "${YELLOW}Waiting for job completion...${NC}"
    kubectl wait --for=condition=complete --timeout="${TIMEOUT}s" "job/$job_name" -n "$NAMESPACE" 2>/dev/null || {
        # Check if job failed
        if kubectl wait --for=condition=failed --timeout=5s "job/$job_name" -n "$NAMESPACE" 2>/dev/null; then
            echo -e "${RED}Job '$job_name' failed!${NC}"
            return 1
        fi
    }

    # Get job status
    local status=$(kubectl get job "$job_name" -n "$NAMESPACE" -o jsonpath='{.status.succeeded}' 2>/dev/null)
    if [[ "$status" == "1" ]]; then
        echo -e "${GREEN}Job '$job_name' completed successfully!${NC}"
        return 0
    else
        echo -e "${RED}Job '$job_name' did not complete successfully${NC}"
        return 1
    fi
}

# Print test results summary
print_summary() {
    echo ""
    echo -e "${CYAN}============================================${NC}"
    echo -e "${CYAN}           TEST RUN COMPLETE${NC}"
    echo -e "${CYAN}============================================${NC}"
    echo ""
    echo "To view logs again:"
    echo "  kubectl logs -n $NAMESPACE -l app=test-runner --all-containers"
    echo ""
    echo "To clean up test jobs:"
    echo "  kubectl delete jobs -n $NAMESPACE -l app=test-runner"
    echo ""
}

# Main
main() {
    echo -e "${YELLOW}Test type: ${TEST_TYPE}${NC}"
    echo -e "${YELLOW}Mode: $([ "$LOCAL_MODE" = true ] && echo "Local Docker" || echo "Kubernetes")${NC}"
    echo ""

    # Build images
    build_images

    if [ "$LOCAL_MODE" = true ]; then
        run_local
    else
        load_images
        run_k8s
        print_summary
    fi
}

main
