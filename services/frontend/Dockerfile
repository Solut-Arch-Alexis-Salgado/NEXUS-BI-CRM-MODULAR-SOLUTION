# syntax=docker/dockerfile:1.6

# Stage 1: install dependencies
FROM node:20-alpine AS base
WORKDIR /app

# Copy dependency manifests first to leverage Docker layer caching
COPY package*.json ./
RUN npm ci

# Stage 2: build the production bundle
FROM base AS build
ENV VITE_USE_MOCK=true
COPY . .
RUN npm run build

# Stage 3: runtime image serving the prebuilt bundle via Vite preview
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV VITE_USE_MOCK=true

# Copy required application files
COPY package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

EXPOSE 5173
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "5173"]
