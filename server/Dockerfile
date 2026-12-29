FROM node:22

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN DIRECT_URL="postgresql://neondb_owner:npg_MGEjR46nThlu@ep-summer-band-bex4kzpz.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require" npm run build


EXPOSE 5000

CMD ["npm", "start"]