import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { changePasswordBody, loginBody } from '../validators/auth.js';

export function authRouter(limiters) {
  const router = Router();

  router.post('/login', limiters.login, validate({ body: loginBody }), authController.login);
  router.post('/logout', requireAuth, authController.logout);
  router.get('/me', requireAuth, authController.me);
  router.post('/change-password', requireAuth, limiters.sensitive, validate({ body: changePasswordBody }), authController.changePassword);

  return router;
}
