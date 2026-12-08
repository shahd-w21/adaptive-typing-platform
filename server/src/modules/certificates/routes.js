/**
 * Express routes for public certificate verification, authenticated owner
 * listing and PDF download, and protected Admin revocation (BE-20).
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { idSchema, revokeCertificateSchema } from '@typeflow/shared';
import { createAuthMiddleware, csrf, requireRole } from '../../middleware/auth.js';
import { parse } from '../../middleware/validate.js';
import { createCertificateService } from './service.js';

export function certificateRoutes(deps) {
  const router = Router();
  const service = createCertificateService(deps);
  const authenticate = createAuthMiddleware(deps);
  const requireCsrf = csrf(deps.config);

  // Rate-limit public verification lookups to deter code brute-forcing.
  const verifyLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED' } },
  });

  // Public verification endpoint: returns allowlisted public fields/status only (SYS-38).
  router.get('/verify/:code', verifyLimit, async (req, res) => {
    res.json(await service.verify(req.params.code));
  });

  // Owner certificate list (Student or Admin viewing their own issued records).
  router.get('/', authenticate, async (req, res) => {
    res.json(await service.listForOwner(req.user.id));
  });

  // Owner retryable PDF download rendered outside database transactions.
  router.get('/:id/pdf', authenticate, async (req, res) => {
    const certificateId = parse(idSchema, req.params.id);
    const { filename, buffer } = await service.downloadPdf(
      req.user.id,
      certificateId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  });

  // Protected Admin certificate revocation with CSRF and audit logging (SYS-38, SYS-45).
  router.post(
    '/:id/revoke',
    authenticate,
    requireRole('ADMIN'),
    requireCsrf,
    async (req, res) => {
      const certificateId = parse(idSchema, req.params.id);
      const body = parse(revokeCertificateSchema, req.body ?? {});
      res.json(await service.revoke(req.user.id, certificateId, body));
    },
  );

  return router;
}
