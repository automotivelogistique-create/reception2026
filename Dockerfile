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

COPY nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
