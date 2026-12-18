import { Router } from "express";
import { prisma } from "../prisma";
import { verificarToken } from "../autenticacao";
import { avisar, registrar } from "./avisos";

export const rotasCompras = Router();
export const DIAS_PARA_LIBERAR = 3;

// ===== LIBERAR O VALOR AO ARTISTA =====
async function liberar(pedidoId: number, motivo: string) {
  // updateMany garante que só libera uma vez
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, status: "PAGO", liberadoEm: null },
    data: { liberadoEm: new Date() },
  });
  if (!r.count) return false;

  const pedido = await prisma.pedido.findUnique({ where: { id: pedidoId }, include: { obra: true } });
  if (!pedido) return false;

  await registrar(pedidoId, `${motivo}. Valor liberado ao artista e recibo emitido`);
  await avisar(pedido.obra.artistaId, `O valor de "${pedido.obra.titulo}" foi liberado para você.`);
  await avisar(pedido.compradorId, `Compra de "${pedido.obra.titulo}" concluída. Recibo em Minhas compras.`);
  return true;
}

// libera sozinho os pagamentos que passaram do prazo
export async function liberarVencidos() {
  const vencidos = await prisma.pedido.findMany({
    where: {
      status: "PAGO",
      liberadoEm: null,
      OR: [{ liberarEm: null }, { liberarEm: { lte: new Date() } }],
    },
    select: { id: true },
  });
  for (const p of vencidos) await liberar(p.id, "Prazo de confirmação terminou");
}

// ===== MINHAS COMPRAS: GET /pf/compras =====
rotasCompras.get("/", verificarToken, async (req, res) => {
  await liberarVencidos();
  const pedidos = await prisma.pedido.findMany({
    where: { compradorId: res.locals.usuario.id, status: "PAGO" },
    orderBy: { criadoEm: "desc" },
    include: {
      eventos: { orderBy: { criadoEm: "asc" } },
      obra: {
        include: {
          artista: { select: { nome: true, apelido: true, bio: true, avatarUrl: true } },
          _count: { select: { etapas: true } },
        },
      },
    },
  });
  res.json(pedidos);
});

// ===== CONFIRMAR RECEBIMENTO (só o comprador): POST /pf/compras/:id/confirmar =====
rotasCompras.post("/:id/confirmar", verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  const pedido = Number.isInteger(id)
    ? await prisma.pedido.findFirst({ where: { id, compradorId: res.locals.usuario.id } })
    : null;
  if (!pedido) return res.status(404).json({ erro: "Compra não encontrada" });

  if (!(await liberar(id, "Comprador confirmou o recebimento"))) {
    return res.status(409).json({ erro: "Essa compra já foi concluída" });
  }
  res.json({ ok: true });
});

// ===== DESCARTAR (só o comprador): POST /pf/compras/:id/descartar =====
// a obra volta para o artista; se o valor ainda estava retido, é devolvido (simulado)
rotasCompras.post("/:id/descartar", verificarToken, async (req, res) => {
  const id = Number(req.params.id) || 0;
  const compradorId: number = res.locals.usuario.id;

  // updateMany garante que só descarta uma vez, e só a própria compra
  const r = await prisma.pedido.updateMany({
    where: { id, compradorId, status: "PAGO" },
    data: { status: "DESCARTADO" },
  });
  const pedido = r.count ? await prisma.pedido.findUnique({ where: { id }, include: { obra: true } }) : null;
  if (!pedido) return res.status(404).json({ erro: "Compra não encontrada" });

  const valor = pedido.liberadoEm ? "O valor já liberado continua com o artista" : "O valor retido foi devolvido ao comprador";
  await registrar(id, `Comprador descartou a obra. ${valor}`);
  await avisar(pedido.obra.artistaId, `"${pedido.obra.titulo}" foi descartada e voltou para você. ${valor}.`);
  res.json({ ok: true });
});
