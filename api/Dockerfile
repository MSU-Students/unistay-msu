
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY api/package*.json ./api/
COPY client/package*.json ./client/

RUN npm ci --include=dev

COPY . .
RUN npm run build:api

FROM node:22-alpine AS runner

WORKDIR /app

COPY package*.json ./
COPY api/package*.json ./api/
COPY client/package*.json ./client/

RUN npm ci --omit=dev

COPY --from=builder /app/api/dist ./api/dist

EXPOSE 3000
CMD ["node", "api/dist/main"]

