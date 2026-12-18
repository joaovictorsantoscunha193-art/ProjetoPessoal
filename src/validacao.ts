import { z } from "zod";

// ===== REGRAS DO CADASTRO =====
export const schemaCadastro = z.object({
  nome: z.string().min(2, "Nome muito curto"),
  cpf: z.string().regex(/^\d{11}$/, "CPF deve ter 11 números"),
  email: z.string().email("E-mail inválido"),
  telefone: z.string().regex(/^\d{10,11}$/, "Telefone inválido (só números, com DDD)"),
  senha: z.string().min(8, "A senha precisa de pelo menos 8 caracteres"),
  tipo: z.enum(["CLIENTE", "ARTISTA"]),
});

// ===== REGRAS DO LOGIN =====
// "login" pode ser o CPF ou o e-mail
export const schemaLogin = z.object({
  login: z.string().min(3, "Digite seu CPF ou e-mail"),
  senha: z.string().min(1, "Digite sua senha"),
});

// ===== REGRAS DA POSTAGEM (OBRA) =====
export const schemaObra = z.object({
  titulo: z.string().min(2, "Título muito curto"),
  descricao: z.string().optional(),
  preco: z.coerce.number().min(0, "Preço inválido").optional(),
  categoria: z.enum(["Tradicional", "Digital", "Anime", "Pixel Art"]),
});

// ===== REGRAS DO PERFIL =====
export const schemaPerfil = z.object({
  nome: z.string().min(2, "Nome muito curto"),
  apelido: z.string().max(30, "Apelido muito grande (máx. 30)"),
  bio: z.string().max(300, "Bio muito grande (máx. 300)"),
  tipo: z.enum(["CLIENTE", "ARTISTA"]),
});