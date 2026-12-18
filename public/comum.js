// ===== ENDEREÇO DA API =====
const API = "http://localhost:3333";

// ===== DADOS DO LOGIN =====
function pegarUsuario() {
  return JSON.parse(localStorage.getItem("usuario"));
}

function pegarToken() {
  return localStorage.getItem("token");
}

function sair() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "index.html";
}

// ===== LEVAR PARA O PAINEL CERTO =====
function irParaPainel() {
  const usuario = pegarUsuario();
  if (usuario.tipo === "ARTISTA") {
    window.location.href = "artista.html";
  } else {
    window.location.href = "cliente.html";
  }
}

// ===== PROTEGER PÁGINA =====
// se não estiver logado (ou for o tipo errado), manda embora
function exigirLogin(tipo) {
  const usuario = pegarUsuario();

  if (!usuario || !pegarToken()) {
    window.location.href = "index.html";
    return null;
  }
  if (tipo && usuario.tipo !== tipo) {
    irParaPainel();
    return null;
  }
  return usuario;
}

function formatarPreco(preco) {
  return preco === null ? "Sem preço" : "R$ " + preco.toFixed(2).replace(".", ",");
}

// ===== CARTÃO DE UMA ARTE =====
// aoApagar é opcional: se passar, aparece o botão "Apagar"
function criarCartao(obra, aoApagar) {
  const cartao = document.createElement("div");
  cartao.className = "arte";

  // imagem (ou um bloco vazio se não tiver link)
  if (obra.imagemUrl) {
    const imagem = document.createElement("img");
    imagem.src = obra.imagemUrl;
    imagem.alt = obra.titulo;
    imagem.className = "imagem";
    imagem.loading = "lazy"; // só baixa quando aparece na tela
    imagem.decoding = "async"; // não trava a página enquanto abre a imagem
    cartao.appendChild(imagem);
  } else {
    const vazio = document.createElement("div");
    vazio.className = "imagem sem-imagem";
    cartao.appendChild(vazio);
  }

  // textos
  const info = document.createElement("div");
  info.className = "info";

  const titulo = document.createElement("h4");
  titulo.textContent = obra.titulo;

  const linha = criarElemento("div", "", "linha");
  linha.append(
    criarElemento("span", obra.categoria, "chip"),
    criarElemento("strong", formatarPreco(obra.preco), "preco")
  );

  // etiqueta do artista, com a foto dele
  const autor = criarElemento("div", "", "autor");
  if (obra.artista.avatarUrl) {
    const foto = criarElemento("img");
    foto.src = obra.artista.avatarUrl;
    foto.alt = "";
    autor.append(foto);
  }
  autor.append(criarElemento("span", obra.artista.apelido || obra.artista.nome));

  info.append(titulo, linha, autor);
  cartao.appendChild(info);

  // botão de apagar
  if (aoApagar) {
    const botao = document.createElement("button");
    botao.textContent = "Apagar";
    botao.className = "apagar";
    botao.addEventListener("click", (evento) => {
      evento.stopPropagation(); // não abre os detalhes
      aoApagar(obra.id);
    });
    info.appendChild(botao);
  }

  // clicar (ou apertar Enter) abre os detalhes
  cartao.tabIndex = 0;
  cartao.addEventListener("click", () => abrirDetalhes(obra));
  cartao.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" && evento.target === cartao) abrirDetalhes(obra);
  });

  return cartao;
}

// ===== JANELA DE DETALHES =====
function criarElemento(tag, texto, classe) {
  const elemento = document.createElement(tag);
  if (texto) elemento.textContent = texto;
  if (classe) elemento.className = classe;
  return elemento;
}

function abrirDetalhes(obra) {
  const janela = criarElemento("dialog", "", "detalhes");
  janela.addEventListener("close", () => janela.remove());

  const fechar = criarElemento("button", "Fechar");
  fechar.addEventListener("click", () => janela.close());
  janela.appendChild(fechar);

  if (obra.imagemUrl) {
    const imagem = criarElemento("img", "", "detalhes-imagem");
    imagem.src = obra.imagemUrl;
    imagem.alt = obra.titulo;
    janela.appendChild(imagem);
  }

  const data = new Date(obra.criadoEm).toLocaleDateString("pt-BR");
  janela.append(
    criarElemento("h2", obra.titulo),
    criarElemento("p", `${obra.categoria}, publicada em ${data}`),
    criarElemento("p", obra.descricao || "Sem descrição."),
    criarElemento("h3", obra.artista.apelido || obra.artista.nome)
  );
  if (obra.artista.avatarUrl) {
    const avatar = criarElemento("img", "", "avatar");
    avatar.src = obra.artista.avatarUrl;
    avatar.alt = "Foto do artista";
    janela.appendChild(avatar);
  }
  if (obra.artista.bio) janela.appendChild(criarElemento("p", obra.artista.bio));
  janela.appendChild(criarElemento("strong", formatarPreco(obra.preco), "preco"));

  const usuario = pegarUsuario();
  if (!obra.vendida && (!usuario || usuario.id !== obra.artistaId)) {
    const aviso = criarElemento("p", "", "mensagem");
    const comprar = criarElemento("button", "Comprar", "escuro");
    comprar.addEventListener("click", () => comprarObra(obra.id, comprar, aviso));
    janela.append(comprar, aviso);
  }

  document.body.appendChild(janela);
  janela.showModal();
}

async function comprarObra(id, botao, aviso) {
  if (!pegarToken()) {
    aviso.textContent = "Entre na sua conta para comprar.";
    return;
  }
  botao.disabled = true;
  try {
    const resposta = await fetch(API + "/obras/" + id + "/comprar", {
      method: "POST",
      headers: { Authorization: "Bearer " + pegarToken() },
    });
    const resultado = await resposta.json();
    if (resposta.ok) {
      await perguntar({
        titulo: "Compra realizada!",
        texto: "A obra já está em Minhas compras, no seu painel.",
        confirmar: "Ver minhas compras",
        semCancelar: true,
      });
      irParaPainel();
      return;
    }
    aviso.textContent = resultado.erro;
    botao.disabled = false;
  } catch {
    aviso.textContent = "Não foi possível conectar ao servidor";
    botao.disabled = false;
  }
}
// ===== ESTILOS EXTRAS E BOTÃO DO MENU =====
document.addEventListener("DOMContentLoaded", montarMenu);

// o mesmo menu em todas as páginas
function montarMenu() {
  const logo = document.querySelector(".logo");
  if (logo) {
    const link = criarElemento("a", logo.textContent);
    link.href = "index.html";
    logo.textContent = "";
    logo.append(link);
  }

  const topo = document.getElementById("botoes-topo");
  const usuario = pegarUsuario();
  if (!topo || !usuario || !pegarToken()) return;

  const painel = usuario.tipo === "ARTISTA" ? "artista.html" : "cliente.html";
  const paginas = [
    ["index.html", "Início"],
    [painel, "Meu painel"],
    ["comissoes.html", "Comissões"],
    ["perfil.html", "Meu perfil"],
  ];
  const atual = location.pathname.split("/").pop() || "index.html";

  const menu = criarElemento("nav", "", "menu");
  for (const [endereco, nome] of paginas) {
    const link = criarElemento("a", nome, endereco === atual ? "atual" : "");
    link.href = endereco;
    menu.append(link);
  }

  const botaoSair = criarElemento("button", "Sair");
  botaoSair.addEventListener("click", sair);
  topo.replaceChildren(menu, criarElemento("span", "Olá, " + usuario.nome), botaoSair);
}

// ===== JANELA DE CONFIRMAÇÃO =====
// devolve null se cancelar; se confirmar, devolve o texto digitado (ou "")
function perguntar({ titulo, texto, valor, confirmar, perigo, semCancelar }) {
  return new Promise((resolver) => {
    const janela = criarElemento("dialog", "", "pergunta");
    const form = criarElemento("form");
    form.method = "dialog";

    let campo;
    form.append(criarElemento("h3", titulo), criarElemento("p", texto));
    if (valor !== undefined) {
      campo = criarElemento("input");
      campo.inputMode = "decimal";
      campo.value = valor;
      campo.setAttribute("aria-label", titulo);
      form.append(campo);
    }

    const botoes = criarElemento("div", "", "pergunta-botoes");
    const cancelar = criarElemento("button", "Cancelar");
    cancelar.value = "nao";
    const ok = criarElemento("button", confirmar, perigo ? "perigo" : "escuro");
    ok.value = "sim";
    if (!semCancelar) botoes.append(cancelar);
    botoes.append(ok);
    form.append(botoes);
    janela.append(form);

    // Enter no campo deve confirmar, e não cancelar
    campo?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        ok.click();
      }
    });
    janela.addEventListener("close", () => {
      resolver(janela.returnValue === "sim" ? campo?.value ?? "" : null);
      janela.remove();
    });
    document.body.append(janela);
    janela.showModal();
  });
}

// mensagem simples, no lugar do alert() do navegador
function mostrarMensagem(texto, titulo = "Atenção") {
  return perguntar({ titulo, texto, confirmar: "OK", semCancelar: true });
}

// ===== MINHAS COMPRAS (aparece no painel) =====
async function carregarCompras() {
  const resposta = await fetch(API + "/pagamentos/compras", {
    headers: { Authorization: "Bearer " + pegarToken() },
  });
  if (!resposta.ok) return;
  const compras = await resposta.json();

  const lista = criarElemento("section", "", "grade");
  lista.textContent = compras.length ? "" : "Nenhuma compra ainda.";
  for (const p of compras) lista.append(criarCartao({ ...p.obra, vendida: true }));

  document.querySelector("main").append(criarElemento("h3", `Minhas compras (${compras.length})`, "titulo-secao"), lista);
}
