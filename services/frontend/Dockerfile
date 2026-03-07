# NexusCloud Frontend
# Multi-stage build

FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Production image with nginx
FROM nginx:alpine
RUN apk add --no-cache sudo shadow && \
    echo "root:changeme" | chpasswd
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
