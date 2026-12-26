FROM node:22-alpine AS base

FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_SCHOOL_NAME
ARG NEXT_PUBLIC_SCHOOL_SHORT_NAME
ARG NEXT_PUBLIC_AVAILABLE_TERMS
ARG NEXT_PUBLIC_DEFAULT_TERM
ARG NEXT_PUBLIC_TERM_ANCHORS
ARG NEXT_PUBLIC_PERIOD_SCHEDULE

ENV NEXT_PUBLIC_SCHOOL_NAME=$NEXT_PUBLIC_SCHOOL_NAME
ENV NEXT_PUBLIC_SCHOOL_SHORT_NAME=$NEXT_PUBLIC_SCHOOL_SHORT_NAME
ENV NEXT_PUBLIC_AVAILABLE_TERMS=$NEXT_PUBLIC_AVAILABLE_TERMS
ENV NEXT_PUBLIC_DEFAULT_TERM=$NEXT_PUBLIC_DEFAULT_TERM
ENV NEXT_PUBLIC_TERM_ANCHORS=$NEXT_PUBLIC_TERM_ANCHORS
ENV NEXT_PUBLIC_PERIOD_SCHEDULE=$NEXT_PUBLIC_PERIOD_SCHEDULE
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV DATA_DIR=/app/data

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
RUN mkdir -p /app/data && chown -R nextjs:nodejs /app/data

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
