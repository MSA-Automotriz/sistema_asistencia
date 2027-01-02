import { PrismaClient } from '@prisma/client';
import '../config/env.js';
export declare const prisma: PrismaClient<{
    datasourceUrl: string | undefined;
    log: ("warn" | "error")[];
}, "warn" | "error", import("@prisma/client/runtime/library").DefaultArgs>;
