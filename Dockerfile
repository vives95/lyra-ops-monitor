FROM node:22-slim

WORKDIR /app

# Install system dependencies (for WoL, sensors, etc if needed)
RUN apt-get update && apt-get install -y \
    iputils-ping wakeonlan lm-sensors sqlite3 \
    vnstat iptables curl jq smartmontools sysstat rsync tar cron bsdmainutils bc \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install

COPY . .

# Build the frontend
RUN npm run build

EXPOSE 3000

# Start as production
ENV NODE_ENV=production
CMD ["npm", "start"]
