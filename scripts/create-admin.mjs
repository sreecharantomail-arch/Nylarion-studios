import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { hashPassword } from '../server/middleware/auth.js';

async function main() {
  const cliArg = process.argv[2];
  let password = cliArg;
  if (!password) {
    const rl = readline.createInterface({ input, output });
    password = await rl.question('Enter new Studio Admin password (min 10 chars): ');
    rl.close();
  }
  if (!password || password.length < 10) {
    console.error('Error: Password must be at least 10 characters long.');
    process.exit(1);
  }
  const hashed = hashPassword(password);
  console.log('\nAdd the following line to your .env or Render Environment Variables:\n');
  console.log(`ADMIN_PASSWORD_HASH=${hashed}`);
  console.log('');
}

main();

