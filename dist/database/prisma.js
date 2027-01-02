import { PrismaClient } from '@prisma/client';
// Garantiza que .env ya esté cargado antes de leer DATABASE_URL
import '../config/env.js';
/**
 * Prisma abre por defecto (CPUs x 2 + 1) conexiones: solo 9 en un VPS de 4 núcleos, lo que
 * genera cola de consultas en la hora punta. Se amplía el pool salvo que DATABASE_URL ya lo defina.
 */
const withPoolDefaults = (url) => {
    if (!url)
        return url;
    const extra = [];
    if (!/[?&]connection_limit=/.test(url))
        extra.push('connection_limit=30');
    if (!/[?&]pool_timeout=/.test(url))
        extra.push('pool_timeout=30');
    if (!extra.length)
        return url;
    return `${url}${url.includes('?') ? '&' : '?'}${extra.join('&')}`;
};
export const prisma = new PrismaClient({
    datasourceUrl: withPoolDefaults(process.env.DATABASE_URL),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
});
//# sourceMappingURL=prisma.js.map