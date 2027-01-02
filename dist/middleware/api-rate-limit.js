import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
/**
 * Limitador general de la API.
 *
 * Las solicitudes autenticadas se cuentan POR USUARIO (no por IP): en la oficina todos los
 * colaboradores salen con la misma IP pública, y con un límite por IP el sistema se bloqueaba
 * para todos en la hora punta (8:00 a. m.). Las solicitudes anónimas siguen limitadas por IP.
 */
const resolveKey = (request) => {
    const token = request.header('authorization')?.replace(/^Bearer\s+/i, '');
    if (token) {
        try {
            const payload = jwt.verify(token, env.JWT_SECRET);
            if (payload.sub)
                return `user:${payload.sub}`;
        }
        catch {
            // Token inválido: se limita por IP como cualquier solicitud anónima
        }
    }
    return `ip:${request.ip ?? 'desconocida'}`;
};
export const apiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: (request) => (resolveKey(request).startsWith('user:') ? 1500 : 600),
    keyGenerator: resolveKey,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Demasiadas solicitudes en este momento. Intente nuevamente en unos segundos.'
    }
});
//# sourceMappingURL=api-rate-limit.js.map