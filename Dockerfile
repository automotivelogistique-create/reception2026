# Stage 1: Build React frontend
FROM node:22-alpine AS build

WORKDIR /app

ARG VITE_PREP_API_URL=/prep/api
ENV VITE_PREP_API_URL=$VITE_PREP_API_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN rm -rf .vite dist && npm run build

# Stage 2: Serve with nginx
FROM nginx:alpine

# Template nginx avec variables d'env
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Entrypoint pour substitution variables
COPY frontend/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
ENTRYPOINT ["/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]