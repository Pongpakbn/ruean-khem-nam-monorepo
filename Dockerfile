# image เดียวใช้ทั้งเว็บลูกค้า หลังบ้าน และ API ต่างกันแค่คำสั่งที่รันใน compose.yaml
FROM node:24-bookworm-slim

# rclone ใช้ส่งไฟล์สำรองไปเก็บนอกบ้าน
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates rclone \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@10.28.0

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
# ไม่รันด้วย root ช่องโหว่ในเว็บจะได้ไม่ได้สิทธิ์ทั้งเครื่อง
USER node
# โหลดแพ็กเกจแยกชั้น แก้แค่โค้ดแล้ว build ใหม่จะได้ไม่ต้องโหลดทั้งหมดอีก
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node vendor vendor
RUN pnpm fetch
COPY --chown=node:node . .
RUN pnpm install --frozen-lockfile --offline && pnpm build && rm -rf apps/*/.next/cache
ENV NODE_ENV=production
