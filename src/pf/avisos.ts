import { Router } from "express";
import { prisma } from "../prisma";
import { verificarToken } from "../autenticacao";

// ===== FUNÇÕES USADAS PELOS OUTROS ARQUIVOS DA PASTA =====
export async function avisar(usuarioId: number, texto: string) {
  await prisma.notificacao.create({ data: { usuarioId, texto } });
}

export async function registrar(pedidoId: number, texto: string) {
  await prisma.eventoPedido.create({ data: { pedidoId, texto } });
}

// ===== ROTAS: /pf/avisos =====
export const rotasAvisos = Router();
rotasAvisos.use(verificarToken);

rotasAvisos.get("/", async (req, res) => {
  const lista = await prisma.notificacao.findMany({
    where: { usuarioId: res.locals.usuario.id },
    orderBy: { criadoEm: "desc" },
    take: 30,
  });
  res.json({ lista, naoLidas: lista.filter((a) => !a.lida).length });
});

// ===== LIMPAR: DELETE /pf/avisos (apaga só os meus) =====
rotasAvisos.delete("/", async (req, res) => {
  await prisma.notificacao.deleteMany({ where: { usuarioId: res.locals.usuario.id } });
  res.json({ ok: true });
});

rotasAvisos.post("/lidas", async (req, res) => {
  await prisma.notificacao.updateMany({
    where: { usuarioId: res.locals.usuario.id, lida: false },
    data: { lida: true },
  });
  res.json({ ok: true });
});
