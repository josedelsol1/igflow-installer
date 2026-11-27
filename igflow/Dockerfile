FROM node:24.13.1-bookworm-slim
WORKDIR /app
RUN npm install --global pnpm@10.33.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json tsconfig.node.json ./
COPY src ./src
USER node
CMD ["node", "--env-file=/run/igflow/config.env", "--import", "tsx", "src/server/main.ts"]
