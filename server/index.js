import { resolve } from 'node:path';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const server = createApp({ file: process.env.ISGO_DATABASE ?? 'isgo.db', dist: resolve(import.meta.dirname, '../dist') });
server.listen(port, () => console.log(`ISGO is open at http://localhost:${port}`));
