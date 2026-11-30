# Thunai has zero npm dependencies, so there is no install step, no build
# step, and nothing to go wrong on a judge's machine. Single stage on purpose.
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Copy the whole project. .dockerignore keeps .git, node_modules and any
# real .env out of the image.
COPY . .

EXPOSE 3000

# Prove the server is actually serving, not just that the process is alive.
HEALTHCHECK --interval=10s --timeout=3s --start-period=3s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# node:22-alpine ships a non-root `node` user; use it.
USER node

CMD ["node", "server.js"]
