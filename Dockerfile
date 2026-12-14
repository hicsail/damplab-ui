# Official images via AWS Public ECR mirror — avoids Docker Hub pull flakiness/rate limits in GitHub Actions.
FROM public.ecr.aws/docker/library/node:22 AS build

ARG VITE_BACKEND
ARG VITE_APP_ENV
ARG VITE_KEYCLOAK_URL
ARG VITE_KEYCLOAK_REALM
ARG VITE_KEYCLOAK_CLIENT_ID
ARG VITE_APP_VERSION

ENV VITE_BACKEND=${VITE_BACKEND}
ENV VITE_APP_ENV=${VITE_APP_ENV}
ENV VITE_KEYCLOAK_URL=${VITE_KEYCLOAK_URL}
ENV VITE_KEYCLOAK_REALM=${VITE_KEYCLOAK_REALM}
ENV VITE_KEYCLOAK_CLIENT_ID=${VITE_KEYCLOAK_CLIENT_ID}
ENV VITE_APP_VERSION=${VITE_APP_VERSION}

WORKDIR /app
COPY . .
RUN npm install
RUN npm run build


FROM public.ecr.aws/docker/library/nginx:1.28

COPY nginx-http-server.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/build/client /usr/share/nginx/html
RUN mkdir -p /var/cache/nginx/client_temp \
  && chown -R nginx:nginx /var/cache/nginx
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
