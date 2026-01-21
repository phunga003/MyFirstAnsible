#!/bin/bash
# NexusCloud Teardown Script
# Clean up everything

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}Tearing down NexusCloud...${NC}"

# Delete namespace (this will delete everything in it)
kubectl delete namespace nexuscloud --ignore-not-found=true

echo -e "${GREEN}Teardown complete!${NC}"
