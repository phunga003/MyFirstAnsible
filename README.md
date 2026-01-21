# NexusCloud

> **Revolutionizing B2B Commerce with AI-Powered, Cloud-Native Infrastructure**

[![Built with Love](https://img.shields.io/badge/Built%20with-%E2%9D%A4%EF%B8%8F-red)](https://nexuscloud.io)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Ready-326CE5?logo=kubernetes)](https://kubernetes.io)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![YC](https://img.shields.io/badge/Y%20Combinator-S25-orange)](https://ycombinator.com)

---

## The Vision

At NexusCloud, we're not just building software - we're **reimagining the future of enterprise commerce**. Our platform leverages cutting-edge microservices architecture, real-time event-driven systems, and next-gen observability to deliver an unparalleled B2B experience.

*"We're like Shopify meets Stripe meets Datadog, but for the enterprise."* - Founder, probably

---

## Why NexusCloud?

- **Cloud-Native First** - Built from the ground up on Kubernetes. Not retrofitted. Not "containerized legacy." Pure cloud-native DNA.
- **Event-Driven Architecture** - Async message queuing with RabbitMQ for infinite scalability
- **Zero-Trust Security** - JWT-based authentication, service mesh ready, network policies baked in
- **Developer Experience** - One command deployment with Tilt. `tilt up` and you're live.
- **AI-Ready** - Architecture designed for ML model integration (coming in Q3)

---

## Architecture Overview

```
                                    ┌─────────────────┐
                                    │    Frontend     │
                                    │   (React/Vite)  │
                                    └────────┬────────┘
                                             │
                                    ┌────────▼────────┐
                                    │   API Gateway   │
                                    │   (Express.js)  │
                                    └────────┬────────┘
                                             │
              ┌──────────────────────────────┼──────────────────────────────┐
              │                              │                              │
     ┌────────▼────────┐          ┌─────────▼─────────┐         ┌─────────▼─────────┐
     │  Auth Service   │          │  Product Service  │         │ Notification Svc  │
     │    (Node.js)    │          │     (Node.js)     │         │    (Node.js)      │
     └────────┬────────┘          └─────────┬─────────┘         └─────────┬─────────┘
              │                              │                              │
              │                    ┌─────────▼─────────┐                    │
              │                    │   User Service    │                    │
              │                    │     (Node.js)     │                    │
              │                    └─────────┬─────────┘                    │
              │                              │                              │
     ┌────────▼────────────────────┬────────▼────────────────────┬────────▼────────┐
     │                             │                              │                 │
┌────▼─────┐                 ┌─────▼─────┐                 ┌──────▼──────┐         │
│ PostgreSQL│                 │   Redis   │                 │  RabbitMQ   │◄────────┘
│  (Data)   │                 │  (Cache)  │                 │  (Events)   │
└───────────┘                 └───────────┘                 └─────────────┘
```

---

## Tech Stack

| Layer | Technology | Why |
|-------|------------|-----|
| **Frontend** | React 18 + Vite + TailwindCSS | Blazing fast, modern DX |
| **API Gateway** | Express.js + http-proxy-middleware | Flexible, extensible |
| **Services** | Node.js 20 + Express | Unified stack, easy hiring |
| **Database** | PostgreSQL 15 | Battle-tested, ACID compliant |
| **Cache** | Redis 7 | Sub-millisecond latency |
| **Message Queue** | RabbitMQ 3.12 | Enterprise-grade messaging |
| **Container Runtime** | Docker + containerd | Industry standard |
| **Orchestration** | Kubernetes 1.28+ | The only choice for serious companies |
| **Local Dev** | Tilt | Hot reload for K8s |

---

## Quick Start

### Prerequisites

- Docker Desktop with Kubernetes enabled
- [Tilt](https://tilt.dev/) installed
- kubectl configured
- 8GB+ RAM recommended

### One-Command Deploy

```bash
# Clone the repo
git clone https://github.com/nexuscloud/nexuscloud-platform.git
cd nexuscloud-platform

# Launch everything
./scripts/setup.sh

# Or if you're a power user
tilt up
```

That's it. Open http://localhost:3000 and experience the future.

---

## Service Endpoints

| Service | Internal Port | External Port | Description |
|---------|--------------|---------------|-------------|
| Frontend | 3000 | 3000 | React Dashboard |
| API Gateway | 8080 | 8080 | Unified API Entry |
| Auth Service | 3001 | - | Authentication & JWT |
| User Service | 3002 | - | User Management |
| Product Service | 3003 | - | Product Catalog |
| Notification Service | 3004 | - | Email & Messaging |

---

## Project Structure

```
nexuscloud/
├── services/
│   ├── api-gateway/          # API routing & rate limiting
│   ├── auth-service/         # JWT auth, login, registration
│   ├── user-service/         # User profiles & management
│   ├── product-service/      # Product catalog & inventory
│   ├── notification-service/ # Emails, webhooks, alerts
│   └── frontend/             # React SPA
├── k8s/
│   ├── base/                 # Base Kubernetes manifests
│   └── overlays/             # Kustomize overlays (dev/prod)
├── infrastructure/
│   ├── postgres/             # Database configs
│   ├── redis/                # Cache configs
│   └── rabbitmq/             # Message queue configs
├── scripts/                  # Setup & utility scripts
├── Tiltfile                  # Tilt configuration
└── skaffold.yaml            # Alternative: Skaffold config
```

---

## Security

NexusCloud implements industry-standard security practices:

- JWT-based stateless authentication
- Password hashing with bcrypt
- Kubernetes Network Policies
- Non-root container execution
- Secrets management via K8s Secrets
- CORS configuration
- Rate limiting on API Gateway

*Note: This is a development/demo environment. Additional hardening recommended for production.*

---

## Roadmap

- [x] Core microservices architecture
- [x] Kubernetes deployment
- [x] Local development with Tilt
- [ ] GraphQL Federation
- [ ] OpenTelemetry integration
- [ ] AI-powered product recommendations
- [ ] Multi-tenant support
- [ ] SOC2 compliance

---

## Contributing

We're building in public. PRs welcome.

```bash
# Run tests
./scripts/test.sh

# Lint
./scripts/lint.sh

# Build all services
./scripts/build.sh
```

---

## The Team

Built by a passionate team of engineers who believe enterprise software doesn't have to suck.

*Backed by Y Combinator, a]16z Scout, and angels who believe in the vision.*

---

## License

MIT License - Build something amazing.

---

<p align="center">
  <strong>NexusCloud</strong> - Enterprise Commerce, Reimagined
  <br>
  <a href="https://nexuscloud.io">Website</a> •
  <a href="https://docs.nexuscloud.io">Docs</a> •
  <a href="https://twitter.com/nexuscloud">Twitter</a>
</p>
