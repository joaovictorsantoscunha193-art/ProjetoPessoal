import { PrismaClient } from "@prisma/client";

// conexão com o banco (usada em todo o projeto)
export const prisma = new PrismaClient();