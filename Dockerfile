FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm test && NEXT_TELEMETRY_DISABLED=1 npm run build
ENV NODE_ENV=production RADAR_DB=/app/data/radar.sqlite
EXPOSE 3000
CMD ["npm","start"]
