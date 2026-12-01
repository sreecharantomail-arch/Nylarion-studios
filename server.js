import { createApp } from './server/app.js';
import { env } from './server/config/env.js';

const app = createApp();

app.listen(env.port, '0.0.0.0', () => {
  console.log(`Nylarion Studios server running on http://localhost:${env.port} (${env.nodeEnv})`);
});
