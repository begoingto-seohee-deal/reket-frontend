# 1단계: 의존성 설치 후 정적 파일 빌드
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# 2단계: 빌드 결과만 Nginx로 서빙
FROM nginx:1.27-alpine

# /api 요청을 넘길 백엔드 주소. 기본값은 백엔드 운영 compose의 서비스 이름(app)이다.
ENV BACKEND_URL=http://app:8080
# 백엔드 이름을 찾을 DNS. 기본값은 Docker 사용자 정의 네트워크의 내부 DNS다.
ENV NGINX_RESOLVER=127.0.0.11

# nginx 이미지는 시작할 때 templates의 환경변수를 채워 conf.d에 설정 파일을 만든다.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
