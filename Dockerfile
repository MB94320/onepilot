FROM node:24.12.0-bookworm@sha256:929c026d5a4e4a59685b3c1dbc1a8c3eb090aa95373d3a4fd668daa2493c8331 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
# The committed graph uses React 19 with the react-simple-maps 3 peer range.
RUN npm ci --legacy-peer-deps --no-audit --no-fund

FROM dependencies AS build
COPY src ./src
COPY public ./public
COPY scripts/p6one-founder-artifact-read.cjs ./scripts/p6one-founder-artifact-read.cjs
COPY next.config.ts tsconfig.json postcss.config.mjs tailwind.config.ts ./
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_P6ONE_DEMO_ORIGIN
ENV NEXT_TELEMETRY_DISABLED=1 P6ONE_QA_CONTAINER=1 NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
RUN --network=none node -e 'const env=process.env; for(const name of ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_P6ONE_DEMO_ORIGIN"]){const url=new URL(env[name]); if(url.protocol!=="https:"||url.origin!==env[name])throw Error(name+" must be an HTTPS origin")} if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??""))throw Error("Expected a public Supabase publishable key")' \
 && npm run build

FROM node:24.12.0-bookworm@sha256:929c026d5a4e4a59685b3c1dbc1a8c3eb090aa95373d3a4fd668daa2493c8331 AS runtime
WORKDIR /app
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_P6ONE_DEMO_ORIGIN
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_P6ONE_DEMO_ORIGIN=${NEXT_PUBLIC_P6ONE_DEMO_ORIGIN}
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/login',{redirect:'manual',signal:AbortSignal.timeout(3500)}).then(r=>{if(r.status!==200||r.headers.get('x-robots-tag')!=='noindex, nofollow')process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]