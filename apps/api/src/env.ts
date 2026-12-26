// Imported first in main.ts so .env is loaded before other modules read process.env.
try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the real environment
}
