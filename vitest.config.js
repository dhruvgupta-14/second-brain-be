import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 20_000,
    include: ['tests/**/*.test.js'],
    // Tests never touch MongoDB or Cloudinary: auth storage is faked and only pure logic
    // and request validation are exercised. These values just satisfy config validation.
    env: {
      NODE_ENV: 'test',
      MONGODB_URL: 'mongodb://127.0.0.1:27017/second-brain-test',
      SESSION_SECRET: 'test-secret-test-secret-test-secret-1234',
      FRONTEND_URL: 'http://localhost:5173',
      CLOUDINARY_API_CLOUD_NAME: 'test',
      CLOUDINARY_API_KEY: 'test',
      CLOUDINARY_API_SECRET: 'test',
    },
  },
});
