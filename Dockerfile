FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && NEXT_TELEMETRY_DISABLED=1 npm run build

# The standalone server traces web dependencies; discovery also needs Cheerio.
# Resolve its production dependencies from the same committed lockfile.
FROM node:24-bookworm-slim AS discovery-deps
WORKDIR /deps
COPY package*.json ./
RUN npm pkg delete dependencies.next dependencies.react dependencies.react-dom dependencies.gsap devDependencies \
 && npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 RADAR_DB=/app/data/radar.sqlite HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=discovery-deps /deps/node_modules ./node_modules
COPY --from=build /app/lib ./lib
COPY --from=build /app/scripts ./scripts
EXPOSE 3000
CMD ["node","server.js"]
