# 🎨 Pickart

> Um cantinho na internet onde artistas mostram o que fazem e onde qualquer pessoa pode comprar uma arte pronta ou encomendar uma do jeito que imaginou.

O Pickart nasceu como um projeto pessoal. A ideia é simples: muita gente quer pedir um desenho (um personagem, um retrato, uma capa), e muito artista quer ser encontrado e receber por isso. Faltava um lugar que juntasse as duas pontas de um jeito organizado, e foi isso que eu quis construir.

## O que dá para fazer aqui

**Se você é cliente**
- Navegar pelas obras, pesquisar por nome de obra ou de artista e filtrar por categoria.
- Comprar uma arte que já está pronta.
- Fazer um **pedido de comissão**: você escreve o que quer, define quanto pretende pagar e, se quiser, anexa até 5 imagens de **referência** para o artista entender sua ideia (dá para tirar e baixar essas imagens depois).
- Receber a arte, conferir e **avaliar o trabalho** com nota de 1 a 5 estrelas e um comentário. Se não ficou como esperava, é só pedir ajustes.

**Se você é artista**
- Publicar suas obras, mudar o preço e apagar quando quiser.
- Mostrar o processo (esboço, linha, cor) para provar que a arte é sua.
- Pegar pedidos de comissão abertos e, quando terminar, **enviar o desenho** direto pela plataforma.
- Ser avisado quando o cliente avaliar: a notificação muda conforme a nota que você recebeu.

**Para todo mundo**
- Cadastro e login seguros, perfil com foto e bio, e a opção de virar artista quando quiser (o *Modo artista*).
- Avisos para cada coisa importante que acontece.
- Visual escuro em tons de azul, que funciona no computador e no celular.

## Como uma comissão acontece

```
Cliente publica o pedido  →  Artista pega  →  Artista envia a arte
                                                      │
                          ┌───────────────────────────┤
                          ▼                           ▼
              Cliente confirma e avalia      Cliente pede ajustes
                  (pedido concluído)       (volta para o artista refazer)
```

O pedido passa por estes estados: `ABERTA` → `EM_ANDAMENTO` → `ENTREGUE` → `CONCLUIDA`. O cliente também pode cancelar antes da entrega, aí vira `CANCELADA`.

## O que eu usei para construir

| Parte | Ferramentas |
| --- | --- |
| Telas | HTML, CSS e JavaScript puro, falando com a API pelo `fetch` |
| Servidor | Node.js, Express 5 e TypeScript |
| Validação | Zod |
| Banco de dados | MySQL com Prisma 6 (ORM e migrations) |
| Segurança | bcrypt para as senhas e JWT para o login |
| Imagens | Multer, para receber os uploads |

## Como o banco foi pensado

Quase tudo gira em torno do **Usuário**, que pode ser cliente, artista ou os dois. Dele saem relações 1:N com as obras, as compras, os avisos e as comissões. A comissão, por sua vez, tem várias imagens de referência.

```mermaid
erDiagram
    Usuario ||--o{ Obra : "publica"
    Usuario ||--o{ Pedido : "compra"
    Obra ||--o{ Pedido : "recebe"
    Obra ||--o{ Etapa : "mostra o processo"
    Pedido ||--o{ EventoPedido : "guarda o histórico"
    Usuario ||--o{ Notificacao : "recebe"
    Usuario ||--o{ Comissao : "pede (cliente)"
    Usuario ||--o{ Comissao : "pega (artista)"
    Comissao ||--o{ Referencia : "tem"
```

No código, essas relações aparecem nos `include` do Prisma, e o histórico de como o banco evoluiu está na pasta `prisma/migrations`.

## Quer rodar na sua máquina?

Vai ser rápido. Você só precisa ter o **Node.js 20+** e um **MySQL** funcionando.

**1. Baixe o projeto e instale as dependências**
```bash
git clone <URL-DO-REPOSITORIO>
cd <PASTA-DO-PROJETO>
npm install
```

**2. Configure o `.env`**

Copie o arquivo de exemplo e preencha com os seus dados:
```bash
cp .env.example .env              # no Windows (PowerShell): Copy-Item .env.example .env
```

| Variável | Para que serve | Exemplo |
| --- | --- | --- |
| `DATABASE_URL` | Como o projeto chega no seu MySQL | `mysql://root:senha@localhost:3306/pickart` |
| `JWT_SECRET` | Texto secreto que assina o login. Use algo longo e aleatório | `qualquer-texto-bem-grande-e-dificil` |

**3. Crie o banco e as tabelas**
```bash
npx prisma migrate dev
```

**4. Ligue o servidor**
```bash
npm run dev
```

Pronto! Abra **http://localhost:3333**. O mesmo servidor entrega o site e a API.

> Se aparecer um erro de conexão, confira se o MySQL está ligado e se o usuário e a senha do `DATABASE_URL` estão certos.

## Onde está cada coisa

```
├── prisma/
│   ├── schema.prisma      → o desenho do banco
│   └── migrations/        → histórico de mudanças do banco
├── public/                → o site (HTML, CSS e JS)
│   ├── index.html         → página inicial, login e cadastro
│   ├── artista.html       → painel do artista
│   ├── cliente.html       → painel do cliente
│   ├── comissoes.html     → comissões
│   ├── perfil.html        → perfil
│   ├── comum.js           → funções usadas em várias páginas
│   └── pf/                → compras, avisos e detalhes extras
├── src/                   → o servidor
│   ├── server.ts          → liga o Express e as rotas
│   ├── autenticacao.ts    → cadastro, login e perfil
│   ├── validacao.ts       → regras do Zod
│   ├── obras.ts           → obras
│   ├── comissoes.ts       → comissões, entrega e avaliação
│   ├── pagamentos.ts      → compras do usuário
│   ├── upload.ts          → envio de imagens
│   └── pf/                → compras, avisos, artistas e comissões (extras)
└── .env.example           → modelo das variáveis de ambiente
```

## A API

As rotas marcadas com 🔒 só funcionam com o usuário logado (header `Authorization: Bearer <token>`). Quando algo dá errado, a resposta vem em JSON assim: `{ "erro": "o que aconteceu" }`.

<details>
<summary><strong>Ver todas as rotas</strong></summary>

<br>

**Conta**

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/auth/cadastro` | Cria uma conta |
| POST | `/auth/login` | Entra com CPF ou e-mail e senha |
| GET | `/auth/perfil` 🔒 | Mostra o perfil |
| PUT | `/auth/perfil` 🔒 | Atualiza o perfil (com foto) |
| DELETE | `/auth/perfil` 🔒 | Exclui a conta |

**Obras e compras**

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/obras` | Lista as obras |
| GET | `/obras/:id` | Mostra uma obra e as etapas do processo |
| GET | `/obras/minhas` 🔒 | Obras do artista logado |
| GET | `/obras/vendas` 🔒 | Vendas do artista logado |
| POST | `/obras` 🔒 | Publica uma obra (artista, com imagem) |
| PATCH | `/obras/:id/preco` 🔒 | Muda o preço |
| DELETE | `/obras/:id` 🔒 | Apaga a obra |
| POST | `/obras/:id/etapas` 🔒 | Adiciona uma etapa do processo |
| DELETE | `/obras/etapas/:etapaId` 🔒 | Remove uma etapa |
| POST | `/obras/:id/comprar` 🔒 | Compra a obra |
| GET | `/pagamentos/compras` 🔒 | Obras que eu comprei |
| GET | `/pf/compras` 🔒 | Compras com recibo e histórico |
| POST | `/pf/compras/:id/confirmar` 🔒 | Confirma o recebimento e libera o valor |
| POST | `/pf/compras/:id/descartar` 🔒 | Descarta uma compra pendente |
| GET | `/pf/artistas/:id` | Perfil público de um artista |

**Comissões**

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/comissoes` 🔒 | Lista as comissões |
| POST | `/comissoes` 🔒 | Cria um pedido (com referências, se quiser) |
| DELETE | `/comissoes/:id/referencias/:refId` 🔒 | Remove uma referência |
| POST | `/comissoes/:id/pegar` 🔒 | O artista pega o pedido |
| POST | `/comissoes/:id/entregar` 🔒 | O artista envia a arte |
| POST | `/comissoes/:id/avaliar` 🔒 | O cliente confirma (com nota) ou pede ajustes |
| GET | `/pf/comissoes/minhas` 🔒 | Comissões que peguei e que pedi |
| POST | `/pf/comissoes/:id/cancelar` 🔒 | O cliente cancela o pedido |

**Avisos**

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/pf/avisos` 🔒 | Lista os avisos |
| POST | `/pf/avisos/lidas` 🔒 | Marca todos como lidos |
| DELETE | `/pf/avisos` 🔒 | Limpa os avisos |

</details>

## Cuidados com segurança

- Tudo o que chega do usuário passa pelo **Zod** antes de tocar no banco.
- As senhas nunca são guardadas como texto: usei **bcrypt**. O login vale por 7 dias com **JWT**.
- Cada ação confere se você é mesmo o dono: só o cliente cancela ou avalia o próprio pedido, só o artista apaga a própria obra.
- Os uploads só aceitam JPG, PNG, WEBP e GIF de até 20 MB, e o arquivo ganha um nome aleatório.
- O `.env` (com senhas) e a pasta `public/uploads` estão no `.gitignore` e **não** sobem para o GitHub. O `.env.example` mostra o que precisa ser preenchido, sem expor nada.

## Coisas que vale saber

- O pagamento é **simulado**: não existe cobrança de verdade. O valor da compra fica retido até o cliente confirmar o recebimento (ou até 3 dias passarem) e só então é liberado ao artista.
- O endereço da API está em `public/comum.js` (`const API = "http://localhost:3333"`). Se um dia você publicar o projeto na internet, é só trocar por esse endereço.

## Ideias para o futuro

- Editar título, descrição e orçamento de uma comissão depois de publicada.
- Mostrar a nota média no perfil do artista.
- Pagamento de verdade, com um serviço de pagamentos.

## Quem fez

Feito com carinho por **João**. Se você chegou até aqui, obrigado por passar por aqui! 💙
