/**
 * Debe importarse PRIMERO en server.ts.
 *
 * Node usa por defecto 4 hilos para bcrypt, lectura de archivos y DNS. En la hora punta
 * (decenas de inicios de sesión a la vez) bcrypt satura esos 4 hilos y hasta los archivos
 * estáticos de la web quedan en cola, por eso la app parece "congelada".
 */
if (!process.env.UV_THREADPOOL_SIZE) {
    process.env.UV_THREADPOOL_SIZE = '16';
}
export {};
//# sourceMappingURL=threadpool.js.map