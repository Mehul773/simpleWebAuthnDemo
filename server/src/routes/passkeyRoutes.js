import { Router } from 'express';
import {
  getRegistrationOptions,
  verifyRegistration,
  listPasskeys,
  deletePasskey,
} from '../controllers/passkeyController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import {
  registerVerifySchema,
  passkeyIdParamSchema,
} from '../validators/passkeySchemas.js';

const router = Router();

// All Phase 3 routes require an authenticated session
router.use(requireAuth);

router.post('/register/options', getRegistrationOptions);
router.post('/register/verify', validate(registerVerifySchema), verifyRegistration);
router.get('/', listPasskeys);
router.delete('/:id', validate(passkeyIdParamSchema, 'params'), deletePasskey);

export default router;
