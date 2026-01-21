# Internal User Test Machine
# Simulates an employee/internal user

FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy test code
COPY . .

# Run tests
CMD ["npm", "test"]
