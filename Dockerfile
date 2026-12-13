FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY server/package.json ./server/package.json
RUN cd /app/server && npm install --omit=dev --no-audit --no-fund
COPY server ./server
COPY assets ./assets
COPY data ./data
COPY icons ./icons
COPY index.html ./index.html
COPY GRApro_FINAL.html ./GRApro_FINAL.html
COPY privacy.html ./privacy.html
COPY config.js ./config.js
COPY manifest.webmanifest ./manifest.webmanifest
COPY sw.js ./sw.js
EXPOSE 3000
USER node
CMD ["node", "server/index.js"]
