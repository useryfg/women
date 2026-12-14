FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=5180 \
    HOST=0.0.0.0 \
    WOMEN_DATA=/data

COPY package.json server.js ./
COPY public ./public

RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 5180

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:5180/api/health > /dev/null || exit 1

CMD ["node", "server.js"]
