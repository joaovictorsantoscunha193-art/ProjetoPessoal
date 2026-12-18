import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma } from "./prisma";
import { upload, apagarArquivo } from "./upload";
import { schemaCadastro, schemaLogin, schemaPerfil } from "./validacao";


export const rotasAuth = Router();

// função que cria o token (JWT) do usuário
function criarToken(id: number, tipo: string) {
  return jwt.sign({ id, tipo }, process.env.JWT_SECRET as string, {
    expiresIn: "7d",
  });
}

// ===== CADASTRO =====
rotasAuth.post("/cadastro", async (req, res) => {
  // 1. validar os dados com o Zod
  const resultado = schemaCadastro.safeParse(req.body);
  if (!resultado.success) {
    return res.status(400).json({ erro: resultado.error.issues[0].message });
  }
  const dados = resultado.data;

  // 2. ver se o CPF ou e-mail já existem
  const jaExiste = await prisma.usuario.findFirst({
    where: { OR: [{ email: dados.email }, { cpf: dados.cpf }] },
  });
  if (jaExiste) {
    return res.status(409).json({ erro: "CPF ou e-mail já cadastrado" });
  }

  // 3. criptografar a senha com o bcrypt
  const senhaCriptografada = await bcrypt.hash(dados.senha, 10);

  // 4. salvar no banco com o Prisma
  const usuario = await prisma.usuario.create({
    data: {
      nome: dados.nome,
      cpf: dados.cpf,
      email: dados.email,
      telefone: dados.telefone,
      senha: senhaCriptografada,
      tipo: dados.tipo,
    },
  });

  // 5. criar o token e responder (sem mandar a senha!)
  const token = criarToken(usuario.id, usuario.tipo);
  res.status(201).json({
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
  });
});

// ===== LOGIN =====
rotasAuth.post("/login", async (req, res) => {
  // 1. validar os dados
  const resultado = schemaLogin.safeParse(req.body);
  if (!resultado.success) {
    return res.status(400).json({ erro: resultado.error.issues[0].message });
  }
  const { login, senha } = resultado.data;

  // 2. procurar o usuário pelo e-mail ou CPF
  const usuario = await prisma.usuario.findFirst({
    where: { OR: [{ email: login }, { cpf: login }] },
  });
  if (!usuario) {
    return res.status(401).json({ erro: "Login ou senha incorretos" });
  }

  // 3. comparar a senha digitada com a senha criptografada
  const senhaCorreta = await bcrypt.compare(senha, usuario.senha);
  if (!senhaCorreta) {
    return res.status(401).json({ erro: "Login ou senha incorretos" });
  }

  // 4. criar o token e responder
  const token = criarToken(usuario.id, usuario.tipo);
  res.json({
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
  });
});

// ===== VERIFICAR TOKEN =====
// usado nas rotas que só quem está logado pode acessar
export function verificarToken(req: Request, res: Response, next: NextFunction) {
  // o token vem no header: "Authorization: Bearer <token>"
  const cabecalho = req.headers.authorization;
  if (!cabecalho) {
    return res.status(401).json({ erro: "Você precisa estar logado" });
  }

  const token = cabecalho.split(" ")[1];
  try {
    const dados = jwt.verify(token, process.env.JWT_SECRET as string);
    res.locals.usuario = dados; // guarda quem é o usuário
    next();
  } catch {
    res.status(401).json({ erro: "Token inválido ou expirado" });
  }
}

// ===== VER MEU PERFIL (protegida) =====
rotasAuth.get("/perfil", verificarToken, async (req, res) => {
  const usuario = await prisma.usuario.findUnique({
    where: { id: res.locals.usuario.id },
  });
  if (!usuario) {
    return res.status(404).json({ erro: "Usuário não encontrado" });
  }

  const id = usuario.id;
  const [postagens, vendas, concluidas, compras] = await Promise.all([
    prisma.obra.count({ where: { artistaId: id } }),
    prisma.pedido.count({ where: { status: "PAGO", obra: { artistaId: id } } }),
    prisma.comissao.count({ where: { artistaId: id, status: "CONCLUIDA" } }),
    prisma.pedido.count({ where: { status: "PAGO", compradorId: id } }),
  ]);

  res.json({
    contadores: { postagens, vendas, concluidas, compras },
    nome: usuario.nome,
    email: usuario.email,
    apelido: usuario.apelido,
    bio: usuario.bio,
    avatarUrl: usuario.avatarUrl,
    tipo: usuario.tipo,
  });
});

// ===== EDITAR MEU PERFIL (protegida) =====
rotasAuth.put("/perfil", verificarToken, upload.single("avatar"), async (req, res) => {
  // 1. validar com o Zod
  const resultado = schemaPerfil.safeParse(req.body);
  if (!resultado.success) {
    apagarArquivo(req.file && "/uploads/" + req.file.filename);
    return res.status(400).json({ erro: resultado.error.issues[0].message });
  }
  const dados = resultado.data;
  const antes = await prisma.usuario.findUnique({ where: { id: res.locals.usuario.id } });

  // 2. atualizar no banco (campo vazio vira null)
  const usuario = await prisma.usuario.update({
    where: { id: res.locals.usuario.id },
    data: {
      nome: dados.nome,
      apelido: dados.apelido || null,
      bio: dados.bio || null,
      // sem arquivo novo, mantém a foto atual
      avatarUrl: req.file ? "/uploads/" + req.file.filename : undefined,
      tipo: dados.tipo,
    },
  });

  if (req.file) apagarArquivo(antes?.avatarUrl);

  // 3. token novo, porque o tipo (artista/cliente) pode ter mudado
  const token = criarToken(usuario.id, usuario.tipo);
  res.json({
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, tipo: usuario.tipo },
  });
});
// ===== EXCLUIR MINHA CONTA (pede a senha) =====
rotasAuth.delete("/perfil", verificarToken, async (req, res) => {
  const id: number = res.locals.usuario.id;
  const usuario = await prisma.usuario.findUnique({ where: { id }, include: { obras: true } });
  if (!usuario) return res.status(404).json({ erro: "Usuário não encontrado" });
  if (!(await bcrypt.compare(String(req.body?.senha ?? ""), usuario.senha))) {
    return res.status(403).json({ erro: "Senha incorreta" });
  }

  // tudo ou nada: se um passo falhar, nada é apagado
  await prisma.$transaction([
    prisma.pedido.deleteMany({ where: { OR: [{ compradorId: id }, { obra: { artistaId: id } }] } }),
    prisma.comissao.deleteMany({ where: { clienteId: id } }),
    // comissões que essa pessoa pegou voltam a ficar abertas
    prisma.comissao.updateMany({
      where: { artistaId: id, status: { in: ["EM_ANDAMENTO", "ENTREGUE"] } },
      data: { status: "ABERTA", artistaId: null, entregaUrl: null, entregaMensagem: null, entregueEm: null, motivoRecusa: null },
    }),
    prisma.comissao.updateMany({ where: { artistaId: id }, data: { artistaId: null } }),
    prisma.obra.deleteMany({ where: { artistaId: id } }),
    prisma.usuario.delete({ where: { id } }),
  ]);

  apagarArquivo(usuario.avatarUrl);
  usuario.obras.forEach((obra: { imagemUrl: string | null }) => apagarArquivo(obra.imagemUrl));
  res.json({ ok: true });
});
