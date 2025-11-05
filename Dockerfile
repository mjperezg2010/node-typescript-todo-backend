FROM node:20-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

ENV PORT=5001
EXPOSE $PORT
CMD ["node", "dist/index.js"]